from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.db import get_db
from app.models import AssessmentAttemptModel, UserPublic
from app.routes.questions import sanitize_question_for_role
from app.services.ai_engine import (
    compute_ai_collab_score,
    copilot_chat,
    evaluate_subjective_answer,
    evaluate_surprise_answer,
    generate_surprise_question,
)
from app.services.code_runner import run_coding_tests, run_sql_query
from app.services.github_auditor import recompute_composite_proof_score
from app.services.scoring import (
    SLA_HOURS,
    compute_attempt_scores,
    get_weekly_pitch_quota,
    recalculate_company_responsiveness,
)

router = APIRouter(prefix="/api/attempts", tags=["attempts"])


class StartAttemptRequest(BaseModel):
    assessment_id: str
    pitch_note: str = ""


class RunQuestionRequest(BaseModel):
    question_id: str
    language: str = "python"
    code: str
    custom_input: Optional[str] = None


class SubmitQuestionRequest(BaseModel):
    question_id: str
    language: str = "python"
    code_or_text: str = ""
    selected_options: List[str] = Field(default_factory=list)
    flagged: bool = False


class AICopilotRequest(BaseModel):
    question_id: str
    language: str = "python"
    current_code: str = ""
    prompt: str


class ProctorEventRequest(BaseModel):
    event_type: Literal[
        "fullscreen_exit",
        "tab_switch",
        "window_blur",
        "paste_blocked",
        "paste_logged",
        "copy_blocked",
        "webcam_snapshot",
        "id_verified",
    ]
    severity: Literal["info", "warn", "critical"] = "info"
    detail: str = ""
    paste_chars: int = 0
    snapshot_data_url: Optional[str] = None


class FinishAttemptRequest(BaseModel):
    time_spent_sec: int = 0
    force_finalize: bool = False


class SurpriseAnswerRequest(BaseModel):
    answer: str
    time_spent_sec: int = 0


def _serialize_attempt(doc: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(doc)
    out["id"] = str(out.pop("_id"))
    return out


async def _load_attempt_context(attempt_id: str, user: UserPublic):
    db = get_db()
    attempt = await db.assessment_attempts.find_one({"_id": attempt_id})
    if not attempt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attempt not found")
    if user.role == "candidate" and attempt["candidate_id"] != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    assess = await db.assessments.find_one({"_id": attempt["assessment_id"]})
    if not assess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found")
    q_docs = await db.questions.find({"_id": {"$in": assess.get("question_ids", [])}}).to_list(length=100)
    q_map = {q["_id"]: q for q in q_docs}
    return db, attempt, assess, q_map


async def _finalize_attempt(
    db,
    attempt: Dict[str, Any],
    assess: Dict[str, Any],
    q_map: Dict[str, Dict[str, Any]],
    time_spent_sec: int = 0,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    sla_deadline = now + timedelta(hours=SLA_HOURS)
    if time_spent_sec > 0:
        attempt.setdefault("telemetry", {})["time_spent_sec"] = time_spent_sec

    scores = compute_attempt_scores(attempt, assess, q_map)
    feedback = (
        f"Score {scores['total']}% (Correctness {scores['correctness']}%, "
        f"Code Quality {scores['code_quality']}%, Integrity {scores['integrity']}%)."
    )

    await db.assessment_attempts.update_one(
        {"_id": attempt["_id"]},
        {
            "$set": {
                "telemetry": attempt.get("telemetry", {}),
                "scores": scores,
                "rubric_feedback": feedback,
                "status": "evaluated",
                "submitted_at": now,
                "sla_deadline": sla_deadline,
            }
        },
    )

    # Update candidate composite proof score
    prof = await db.candidate_profiles.find_one({"user_id": attempt["candidate_id"]})
    if prof:
        gh_score = prof.get("github_audit", {}).get("github_proof_score", 75.0)
        comp = recompute_composite_proof_score(gh_score, scores["total"], scores["ai_collab"])
        await db.candidate_profiles.update_one(
            {"_id": prof["_id"]},
            {"$set": {"composite_proof_score": comp, "updated_at": now}},
        )

    await recalculate_company_responsiveness(db, assess["company_name"])
    updated = await db.assessment_attempts.find_one({"_id": attempt["_id"]})
    return _serialize_attempt(updated)


@router.get("/my")
async def get_my_attempts(user: UserPublic = Depends(get_current_user)):
    db = get_db()
    attempts = (
        await db.assessment_attempts.find({"candidate_id": user.id})
        .sort("started_at", -1)
        .to_list(length=50)
    )
    prof = await db.candidate_profiles.find_one({"user_id": user.id})
    quota = get_weekly_pitch_quota(prof)

    assess_ids = list({a["assessment_id"] for a in attempts})
    assesses = await db.assessments.find({"_id": {"$in": assess_ids}}).to_list(length=50)
    assess_map = {a["_id"]: a for a in assesses}

    enriched = []
    for a in attempts:
        item = _serialize_attempt(a)
        ass = assess_map.get(a["assessment_id"], {})
        item["assessment_title"] = ass.get("title", "Assessment")
        item["company_name"] = ass.get("company_name", "Partner")
        item["assessment_mode"] = ass.get("mode", "classic_oa")
        enriched.append(item)

    return {"attempts": enriched, "pitch_quota": quota}


@router.post("/start")
async def start_attempt(
    body: StartAttemptRequest,
    user: UserPublic = Depends(get_current_user),
):
    db = get_db()
    assess = await db.assessments.find_one({"_id": body.assessment_id})
    if not assess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found")

    # Resume existing in-progress attempt without consuming another pitch
    existing = await db.assessment_attempts.find_one(
        {
            "assessment_id": body.assessment_id,
            "candidate_id": user.id,
            "status": "in_progress",
        }
    )
    if existing:
        return {"attempt": _serialize_attempt(existing), "resumed": True}

    # Enforce 5-pitch rolling 7-day cap for candidates
    if user.role == "candidate":
        prof = await db.candidate_profiles.find_one({"user_id": user.id})
        quota = get_weekly_pitch_quota(prof)
        if quota["remaining"] <= 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Anti-spam weekly pitch cap reached ({quota['used']}/{quota['limit']} active pitches in 7 days). "
                    f"Next slot opens in ~{quota['next_reset_hours']}h."
                ),
            )
        now = datetime.now(timezone.utc)
        if prof:
            await db.candidate_profiles.update_one(
                {"_id": prof["_id"]},
                {"$push": {"weekly_pitch_timestamps": now}},
            )

    aid = f"att_{ObjectId()}"
    attempt_doc = AssessmentAttemptModel(
        id=aid,
        assessment_id=body.assessment_id,
        candidate_id=user.id,
        pitch_note=body.pitch_note.strip(),
        status="in_progress",
        started_at=datetime.now(timezone.utc),
    ).model_dump(by_alias=True)

    await db.assessment_attempts.insert_one(attempt_doc)
    return {"attempt": _serialize_attempt(attempt_doc), "resumed": False}


@router.get("/{attempt_id}")
async def get_attempt(attempt_id: str, user: UserPublic = Depends(get_current_user)):
    db, attempt, assess, q_map = await _load_attempt_context(attempt_id, user)
    ordered_questions = [
        sanitize_question_for_role(q_map[qid], user.role)
        for qid in assess.get("question_ids", [])
        if qid in q_map
    ]
    assess_out = dict(assess)
    assess_out["id"] = str(assess_out.pop("_id"))
    return {
        "attempt": _serialize_attempt(attempt),
        "assessment": assess_out,
        "questions": ordered_questions,
    }


@router.post("/{attempt_id}/run")
async def run_question(
    attempt_id: str,
    body: RunQuestionRequest,
    user: UserPublic = Depends(get_current_user),
):
    db, attempt, assess, q_map = await _load_attempt_context(attempt_id, user)
    question = q_map.get(body.question_id)
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not in assessment")

    q_type = question.get("type")
    if q_type == "coding":
        result = run_coding_tests(
            language=body.language,
            code=body.code,
            tests=question.get("visible_tests", []),
            custom_input=body.custom_input,
            time_limit_ms=int(question.get("time_limit_ms", 2000)),
        )
    elif q_type == "sql":
        result = run_sql_query(
            sql_seed=question.get("sql_seed", ""),
            query=body.code,
            expected_rows=question.get("correct_answer"),
            expected_columns=question.get("sql_expected_columns"),
        )
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Run only supported for coding/SQL")

    # Track AI-assisted test verification discipline
    logs = attempt.get("ai_chat_logs", [])
    has_prior_ai = any(log.get("role") == "copilot" for log in logs)
    if assess.get("mode") == "ai_sandbox" and has_prior_ai:
        telemetry = attempt.get("telemetry", {})
        telemetry["test_runs_after_ai"] = int(telemetry.get("test_runs_after_ai", 0)) + 1
        for log in reversed(logs):
            if log.get("role") == "copilot" and not log.get("verified_with_test"):
                log["verified_with_test"] = True
                break
        new_ai_score = compute_ai_collab_score(telemetry)
        await db.assessment_attempts.update_one(
            {"_id": attempt_id},
            {
                "$set": {
                    "telemetry": telemetry,
                    "ai_chat_logs": logs,
                    "scores.ai_collab": new_ai_score,
                }
            },
        )

    return result


@router.post("/{attempt_id}/submit-question")
async def submit_question(
    attempt_id: str,
    body: SubmitQuestionRequest,
    user: UserPublic = Depends(get_current_user),
):
    db, attempt, assess, q_map = await _load_attempt_context(attempt_id, user)
    question = q_map.get(body.question_id)
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not in assessment")

    q_type = question.get("type")
    max_score = float(question.get("max_score", 100))
    now = datetime.now(timezone.utc)

    passed_visible = total_visible = passed_hidden = total_hidden = 0
    exec_ms = 1
    earned_score = 0.0
    eval_detail: Dict[str, Any] = {}

    if q_type == "coding":
        vis_tests = question.get("visible_tests", [])
        hid_tests = question.get("hidden_tests", [])
        vis_res = run_coding_tests(
            language=body.language,
            code=body.code_or_text,
            tests=vis_tests,
            time_limit_ms=int(question.get("time_limit_ms", 2000)),
        )
        hid_res = run_coding_tests(
            language=body.language,
            code=body.code_or_text,
            tests=hid_tests,
            time_limit_ms=int(question.get("time_limit_ms", 2000)),
        )
        passed_visible, total_visible = vis_res["passed"], vis_res["total"]
        passed_hidden, total_hidden = hid_res["passed"], hid_res["total"]
        total_cases = max(1, total_visible + total_hidden)
        earned_score = round(max_score * ((passed_visible + passed_hidden) / total_cases), 1)
        exec_ms = vis_res["total_execution_ms"] + hid_res["total_execution_ms"]
        eval_detail = {
            "visible": vis_res["results"],
            "hidden_summary": {"passed": passed_hidden, "total": total_hidden},
        }
    elif q_type == "sql":
        sql_res = run_sql_query(
            sql_seed=question.get("sql_seed", ""),
            query=body.code_or_text,
            expected_rows=question.get("correct_answer"),
            expected_columns=question.get("sql_expected_columns"),
        )
        total_visible = 1
        passed_visible = 1 if sql_res["passed"] else 0
        earned_score = max_score if sql_res["passed"] else 0.0
        exec_ms = sql_res["execution_ms"]
        eval_detail = sql_res
    elif q_type == "mcq":
        correct = set(question.get("correct_answer") or [])
        chosen = set(body.selected_options or [])
        total_visible = 1
        if correct and chosen == correct:
            passed_visible = 1
            earned_score = max_score
        elif correct and question.get("mcq_multi") and chosen and chosen.issubset(correct):
            earned_score = round(max_score * (len(chosen) / len(correct)) * 0.7, 1)
        eval_detail = {"selected": list(chosen), "correct": chosen == correct}
    else:
        subj = await evaluate_subjective_answer(question, body.code_or_text)
        total_visible = 1
        earned_score = subj["score"]
        passed_visible = 1 if earned_score >= max_score * 0.5 else 0
        eval_detail = subj

    answer_entry = {
        "question_id": body.question_id,
        "question_type": q_type,
        "language": body.language,
        "code_or_text": body.code_or_text,
        "selected_options": body.selected_options,
        "passed_visible": passed_visible,
        "total_visible": total_visible,
        "passed_hidden": passed_hidden,
        "total_hidden": total_hidden,
        "execution_ms": exec_ms,
        "score": earned_score,
        "flagged": body.flagged,
        "submitted_at": now,
    }

    answers = [a for a in attempt.get("answers", []) if a["question_id"] != body.question_id]
    answers.append(answer_entry)
    attempt["answers"] = answers
    scores = compute_attempt_scores(attempt, assess, q_map)

    await db.assessment_attempts.update_one(
        {"_id": attempt_id},
        {"$set": {"answers": answers, "scores": scores}},
    )

    return {
        "answer": answer_entry,
        "scores": scores,
        "evaluation": eval_detail,
    }


@router.post("/{attempt_id}/ai-copilot")
async def ask_ai_copilot(
    attempt_id: str,
    body: AICopilotRequest,
    user: UserPublic = Depends(get_current_user),
):
    db, attempt, assess, q_map = await _load_attempt_context(attempt_id, user)
    if assess.get("mode") != "ai_sandbox":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="AI Copilot is disabled in Classic Proctored OA mode.",
        )

    question = q_map.get(body.question_id)
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")

    logs = attempt.get("ai_chat_logs", [])
    ai_res = await copilot_chat(
        question=question,
        current_code=body.current_code,
        language=body.language,
        prompt=body.prompt,
        history=logs[-6:],
    )

    now = datetime.now(timezone.utc)
    logs.append(
        {
            "role": "candidate",
            "content": body.prompt,
            "question_id": body.question_id,
            "code_diff_lines": 0,
            "verified_with_test": False,
            "timestamp": now,
        }
    )
    logs.append(
        {
            "role": "copilot",
            "content": ai_res["reply"],
            "question_id": body.question_id,
            "code_diff_lines": ai_res["suggested_diff_lines"],
            "verified_with_test": False,
            "timestamp": now,
        }
    )

    telemetry = attempt.get("telemetry", {})
    telemetry["prompts_count"] = int(telemetry.get("prompts_count", 0)) + 1
    telemetry["ai_code_diffs"] = int(telemetry.get("ai_code_diffs", 0)) + int(ai_res["suggested_diff_lines"])
    new_ai_score = compute_ai_collab_score(telemetry)

    await db.assessment_attempts.update_one(
        {"_id": attempt_id},
        {
            "$set": {
                "ai_chat_logs": logs,
                "telemetry": telemetry,
                "scores.ai_collab": new_ai_score,
            }
        },
    )

    return {
        "reply": ai_res["reply"],
        "provider": ai_res["provider"],
        "verification_tip": ai_res["verification_tip"],
        "ai_collab_score": new_ai_score,
        "telemetry": telemetry,
    }


@router.post("/{attempt_id}/proctor-event")
async def record_proctor_event(
    attempt_id: str,
    body: ProctorEventRequest,
    user: UserPublic = Depends(get_current_user),
):
    db, attempt, assess, q_map = await _load_attempt_context(attempt_id, user)
    if attempt.get("status") in ("submitted", "evaluated"):
        return {"auto_submitted": False, "integrity_score": attempt.get("scores", {}).get("integrity", 100.0)}

    now = datetime.now(timezone.utc)
    events = attempt.get("proctoring_events", [])
    events.append(
        {
            "event_type": body.event_type,
            "severity": body.severity,
            "detail": body.detail,
            "timestamp": now,
        }
    )

    telemetry = attempt.get("telemetry", {})
    if body.event_type in ("tab_switch", "window_blur"):
        telemetry["tab_switches"] = int(telemetry.get("tab_switches", 0)) + 1
    elif body.event_type == "fullscreen_exit":
        telemetry["fullscreen_exits"] = int(telemetry.get("fullscreen_exits", 0)) + 1
    elif body.event_type == "paste_logged":
        telemetry["copy_paste_chars"] = int(telemetry.get("copy_paste_chars", 0)) + max(0, body.paste_chars)
        if body.paste_chars >= 120:
            telemetry["blind_pastes"] = int(telemetry.get("blind_pastes", 0)) + 1

    snapshots = attempt.get("webcam_snapshots", [])
    if body.event_type == "webcam_snapshot" and body.snapshot_data_url:
        snapshots.append(body.snapshot_data_url[:65000])
        snapshots = snapshots[-12:]

    attempt["proctoring_events"] = events
    attempt["telemetry"] = telemetry
    scores = compute_attempt_scores(attempt, assess, q_map)

    await db.assessment_attempts.update_one(
        {"_id": attempt_id},
        {
            "$set": {
                "proctoring_events": events,
                "telemetry": telemetry,
                "webcam_snapshots": snapshots,
                "scores": scores,
            }
        },
    )

    limit = int(assess.get("proctoring_config", {}).get("tab_switch_limit", 5))
    auto_submitted = False
    if assess.get("mode") == "classic_oa" and int(telemetry.get("tab_switches", 0)) >= limit:
        await _finalize_attempt(db, attempt, assess, q_map)
        auto_submitted = True

    return {
        "auto_submitted": auto_submitted,
        "tab_switches": int(telemetry.get("tab_switches", 0)),
        "tab_switch_limit": limit,
        "integrity_score": scores["integrity"],
        "scores": scores,
    }


@router.post("/{attempt_id}/finish")
async def finish_attempt(
    attempt_id: str,
    body: FinishAttemptRequest,
    user: UserPublic = Depends(get_current_user),
):
    db, attempt, assess, q_map = await _load_attempt_context(attempt_id, user)
    surprise_enabled = assess.get("proctoring_config", {}).get("surprise_question_enabled", True)

    if surprise_enabled and not body.force_finalize and not attempt.get("surprise_answer"):
        prompt = attempt.get("surprise_prompt")
        if not prompt:
            prompt = await generate_surprise_question(attempt.get("answers", []), q_map)
            await db.assessment_attempts.update_one(
                {"_id": attempt_id},
                {"$set": {"surprise_prompt": prompt}},
            )
        return {
            "requires_surprise_question": True,
            "surprise_prompt": prompt,
        }

    finalized = await _finalize_attempt(db, attempt, assess, q_map, time_spent_sec=body.time_spent_sec)
    return {
        "requires_surprise_question": False,
        "attempt": finalized,
    }


@router.post("/{attempt_id}/surprise-answer")
async def submit_surprise_answer(
    attempt_id: str,
    body: SurpriseAnswerRequest,
    user: UserPublic = Depends(get_current_user),
):
    db, attempt, assess, q_map = await _load_attempt_context(attempt_id, user)
    prompt = attempt.get("surprise_prompt") or "Explain the complexity and edge cases of your solution."
    primary_code = ""
    for ans in attempt.get("answers", []):
        if ans.get("question_type") in ("coding", "sql") and ans.get("code_or_text"):
            primary_code = ans["code_or_text"]
            break

    evaluation = await evaluate_surprise_answer(prompt, body.answer, primary_code)
    attempt["surprise_answer"] = body.answer.strip()
    attempt["surprise_evaluation"] = evaluation

    await db.assessment_attempts.update_one(
        {"_id": attempt_id},
        {
            "$set": {
                "surprise_answer": attempt["surprise_answer"],
                "surprise_evaluation": evaluation,
            }
        },
    )

    finalized = await _finalize_attempt(db, attempt, assess, q_map, time_spent_sec=body.time_spent_sec)
    return {
        "evaluation": evaluation,
        "attempt": finalized,
    }
