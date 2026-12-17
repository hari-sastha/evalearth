from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.services.ai_engine import compute_ai_collab_score


WEEKLY_PITCH_LIMIT = 5
SLA_HOURS = 120


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Ensure datetimes read from MongoDB are timezone-aware UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_weekly_pitch_quota(profile_doc: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Compute remaining active pitches inside the rolling 7-day window."""
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=7)
    raw_ts = (profile_doc or {}).get("weekly_pitch_timestamps", [])
    active_ts = sorted(
        [t for t in (ensure_utc(x) for x in raw_ts) if t is not None and t >= cutoff]
    )
    used = len(active_ts)
    remaining = max(0, WEEKLY_PITCH_LIMIT - used)
    next_reset_hours = 0
    if active_ts and remaining == 0:
        oldest = active_ts[0]
        delta_sec = max(0, int(((oldest + timedelta(days=7)) - now).total_seconds()))
        next_reset_hours = max(1, (delta_sec + 3599) // 3600)
    return {
        "limit": WEEKLY_PITCH_LIMIT,
        "used": used,
        "remaining": remaining,
        "next_reset_hours": next_reset_hours,
        "active_timestamps": [t.isoformat() for t in active_ts],
    }


def compute_attempt_scores(
    attempt_doc: Dict[str, Any],
    assessment_doc: Dict[str, Any],
    questions_by_id: Dict[str, Dict[str, Any]],
) -> Dict[str, float]:
    """Compute correctness, code_quality, ai_collab, integrity, and total scores (0-100)."""
    answers_by_qid = {a["question_id"]: a for a in attempt_doc.get("answers", [])}
    total_max = 0.0
    earned = 0.0
    coding_answers = []

    for qid in assessment_doc.get("question_ids", []):
        q = questions_by_id.get(qid)
        if not q:
            continue
        q_max = float(q.get("max_score", 100))
        total_max += q_max
        ans = answers_by_qid.get(qid)
        if ans:
            earned += float(ans.get("score", 0.0))
            if q.get("type") == "coding":
                coding_answers.append(ans)

    correctness = round((earned / total_max) * 100.0, 1) if total_max > 0 else 0.0

    # Code quality heuristic based on modularity, comments/functions, and test pass rate
    if coding_answers:
        quality_pts = []
        for ans in coding_answers:
            code = ans.get("code_or_text", "")
            lines = [ln for ln in code.splitlines() if ln.strip()]
            has_fn = "def " in code or "function " in code or "=>" in code
            has_guard = "if " in code
            pass_ratio = (
                (ans.get("passed_visible", 0) + ans.get("passed_hidden", 0))
                / max(1, ans.get("total_visible", 0) + ans.get("total_hidden", 0))
            )
            q_score = 45.0 + pass_ratio * 35.0 + (10.0 if has_fn else 0.0) + (5.0 if has_guard else 0.0) + min(5.0, len(lines) / 5.0)
            quality_pts.append(min(100.0, q_score))
        code_quality = round(sum(quality_pts) / len(quality_pts), 1)
    else:
        code_quality = round(max(65.0, correctness), 1)

    telemetry = attempt_doc.get("telemetry", {})
    mode = assessment_doc.get("mode", "classic_oa")
    ai_collab = compute_ai_collab_score(telemetry) if mode == "ai_sandbox" else 0.0

    # Integrity score starts at 100, deducts for tab switches, fullscreen exits, paste blocks, and low surprise score
    tab_switches = int(telemetry.get("tab_switches", 0))
    fs_exits = int(telemetry.get("fullscreen_exits", 0))
    blind_pastes = int(telemetry.get("blind_pastes", 0))
    paste_blocks = sum(
        1 for ev in attempt_doc.get("proctoring_events", []) if ev.get("event_type") == "paste_blocked"
    )
    integrity = 100.0 - (tab_switches * 6.0) - (fs_exits * 8.0) - (paste_blocks * 5.0) - (blind_pastes * 6.0)

    surprise_eval = attempt_doc.get("surprise_evaluation") or {}
    if surprise_eval and "score" in surprise_eval:
        s_score = float(surprise_eval["score"])
        if s_score < 50:
            integrity -= 15.0

    integrity = round(max(0.0, min(100.0, integrity)), 1)

    if mode == "ai_sandbox":
        total = round(correctness * 0.50 + code_quality * 0.20 + ai_collab * 0.20 + integrity * 0.10, 1)
    else:
        total = round(correctness * 0.65 + code_quality * 0.20 + integrity * 0.15, 1)

    return {
        "correctness": correctness,
        "code_quality": code_quality,
        "ai_collab": ai_collab,
        "integrity": integrity,
        "total": total,
    }


async def recalculate_company_responsiveness(
    db: AsyncIOMotorDatabase, company_name: str
) -> float:
    """
    Recalculate public Responsiveness Score (%) for a company based on 120h SLA adherence
    across all submitted/evaluated attempts for that company's assessments.
    """
    assessments = await db.assessments.find({"company_name": company_name}).to_list(length=100)
    assess_ids = [a["_id"] for a in assessments]
    if not assess_ids:
        return 100.0

    attempts = await db.assessment_attempts.find(
        {"assessment_id": {"$in": assess_ids}, "status": {"$in": ["submitted", "evaluated"]}}
    ).to_list(length=500)

    if not attempts:
        return 100.0

    now = datetime.now(timezone.utc)
    on_time = 0
    evaluated_count = 0

    for att in attempts:
        deadline = ensure_utc(att.get("sla_deadline"))
        if not deadline:
            continue
        evaluated_count += 1
        decision = att.get("recruiter_decision", "pending")
        decision_at = ensure_utc(att.get("decision_at"))

        if decision != "pending":
            if decision_at is None or decision_at <= deadline:
                on_time += 1
        else:
            # Pending and not yet overdue counts as healthy until deadline passes
            if now <= deadline:
                on_time += 1

    score = round((on_time / evaluated_count) * 100.0, 1) if evaluated_count > 0 else 100.0
    await db.assessments.update_many(
        {"company_name": company_name},
        {"$set": {"company_responsiveness_score": score}},
    )
    return score
