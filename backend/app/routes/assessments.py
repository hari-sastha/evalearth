from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.auth import get_current_user, require_roles
from app.db import get_db
from app.models import AssessmentMode, AssessmentModel, ProctoringConfig, UserPublic
from app.routes.questions import sanitize_question_for_role
from app.services.scoring import ensure_utc

router = APIRouter(prefix="/api/assessments", tags=["assessments"])


class CreateAssessmentRequest(BaseModel):
    title: str
    description: str = ""
    mode: AssessmentMode = "classic_oa"
    duration_min: int = 60
    salary_min: int = Field(..., gt=0)
    salary_max: int = Field(..., gt=0)
    currency: str = "USD"
    problem_statement_90d: str = Field(..., min_length=15)
    question_ids: List[str] = Field(default_factory=list)
    section_weights: Dict[str, float] = Field(
        default_factory=lambda: {"coding": 0.6, "sql": 0.2, "mcq": 0.1, "subjective": 0.1}
    )
    shuffle_questions: bool = False
    proctoring_config: ProctoringConfig = Field(default_factory=ProctoringConfig)
    cutoff_score: float = 70.0
    required_skills: List[str] = Field(default_factory=list)


class UpdateAssessmentRequest(BaseModel):
    title: Optional[str] = None
    mode: Optional[AssessmentMode] = None
    duration_min: Optional[int] = None
    question_ids: Optional[List[str]] = None
    proctoring_config: Optional[ProctoringConfig] = None
    cutoff_score: Optional[float] = None
    status: Optional[str] = None


def _serialize_assessment(doc: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(doc)
    out["id"] = str(out.pop("_id"))
    return out


@router.get("")
async def list_assessments(user: UserPublic = Depends(get_current_user)):
    db = get_db()
    query: Dict[str, Any] = {}
    if user.role == "candidate":
        query["status"] = "published"
    docs = await db.assessments.find(query).sort("created_at", -1).to_list(length=100)

    results = []
    for d in docs:
        item = _serialize_assessment(d)
        item["question_count"] = len(item.get("question_ids", []))
        item["attempt_count"] = await db.assessment_attempts.count_documents({"assessment_id": item["id"]})
        results.append(item)
    return {"assessments": results}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_assessment(
    body: CreateAssessmentRequest,
    user: UserPublic = Depends(require_roles("recruiter")),
):
    if body.salary_max < body.salary_min:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="salary_max must be >= salary_min (transparent compensation is required).",
        )
    if not body.question_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Assessment must include at least one question.",
        )

    db = get_db()
    found_q = await db.questions.count_documents({"_id": {"$in": body.question_ids}})
    if found_q != len(set(body.question_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more question_ids do not exist in the Question Library.",
        )

    aid = f"assess_{ObjectId()}"
    company = user.company_name or "EvalEarth Partner"

    # Compute current company responsiveness if prior assessments exist
    existing_comp = await db.assessments.find_one({"company_name": company})
    resp_score = existing_comp.get("company_responsiveness_score", 100.0) if existing_comp else 100.0

    doc = AssessmentModel(
        id=aid,
        recruiter_id=user.id,
        company_name=company,
        title=body.title.strip(),
        description=body.description.strip(),
        mode=body.mode,
        duration_min=body.duration_min,
        salary_min=body.salary_min,
        salary_max=body.salary_max,
        currency=body.currency,
        problem_statement_90d=body.problem_statement_90d.strip(),
        question_ids=body.question_ids,
        section_weights=body.section_weights,
        shuffle_questions=body.shuffle_questions,
        proctoring_config=body.proctoring_config,
        cutoff_score=body.cutoff_score,
        company_responsiveness_score=resp_score,
        required_skills=body.required_skills,
        status="published",
        created_at=datetime.now(timezone.utc),
    ).model_dump(by_alias=True)

    await db.assessments.insert_one(doc)
    out = _serialize_assessment(doc)
    out["question_count"] = len(body.question_ids)
    out["attempt_count"] = 0
    return out


@router.get("/{assessment_id}")
async def get_assessment(assessment_id: str, user: UserPublic = Depends(get_current_user)):
    db = get_db()
    doc = await db.assessments.find_one({"_id": assessment_id})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found")

    q_ids = doc.get("question_ids", [])
    q_docs = await db.questions.find({"_id": {"$in": q_ids}}).to_list(length=100)
    q_map = {d["_id"]: sanitize_question_for_role(d, user.role) for d in q_docs}
    ordered_questions = [q_map[qid] for qid in q_ids if qid in q_map]

    out = _serialize_assessment(doc)
    out["questions"] = ordered_questions
    return out


@router.patch("/{assessment_id}")
async def update_assessment(
    assessment_id: str,
    body: UpdateAssessmentRequest,
    user: UserPublic = Depends(require_roles("recruiter")),
):
    db = get_db()
    doc = await db.assessments.find_one({"_id": assessment_id})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found")

    updates = body.model_dump(exclude_none=True)
    if "proctoring_config" in updates and body.proctoring_config is not None:
        updates["proctoring_config"] = body.proctoring_config.model_dump()

    if updates:
        await db.assessments.update_one({"_id": assessment_id}, {"$set": updates})
    updated = await db.assessments.find_one({"_id": assessment_id})
    return _serialize_assessment(updated)


@router.get("/{assessment_id}/attempts")
async def get_assessment_attempts(
    assessment_id: str,
    user: UserPublic = Depends(require_roles("recruiter", "interviewer")),
):
    db = get_db()
    assess = await db.assessments.find_one({"_id": assessment_id})
    if not assess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assessment not found")

    attempts = (
        await db.assessment_attempts.find({"assessment_id": assessment_id})
        .sort("scores.total", -1)
        .to_list(length=200)
    )

    cand_ids = list({a["candidate_id"] for a in attempts})
    users = await db.users.find({"_id": {"$in": cand_ids}}).to_list(length=200)
    profiles = await db.candidate_profiles.find({"user_id": {"$in": cand_ids}}).to_list(length=200)
    user_map = {u["_id"]: u for u in users}
    prof_map = {p["user_id"]: p for p in profiles}

    now = datetime.now(timezone.utc)
    enriched = []
    for att in attempts:
        u = user_map.get(att["candidate_id"], {})
        p = prof_map.get(att["candidate_id"], {})
        deadline = ensure_utc(att.get("sla_deadline"))
        sla_hours_left = None
        sla_status = "healthy"
        if deadline:
            hrs = round((deadline - now).total_seconds() / 3600.0, 1)
            sla_hours_left = hrs
            if att.get("recruiter_decision", "pending") != "pending":
                sla_status = "resolved"
            elif hrs < 0:
                sla_status = "overdue"
            elif hrs <= 24:
                sla_status = "approaching"

        item = dict(att)
        item["id"] = str(item.pop("_id"))
        item["candidate_name"] = u.get("name", "Candidate")
        item["candidate_username"] = u.get("username", "")
        item["candidate_email"] = u.get("email", "")
        item["github_username"] = p.get("github_username", "")
        item["github_proof_score"] = p.get("github_audit", {}).get("github_proof_score", 0.0)
        item["composite_proof_score"] = p.get("composite_proof_score", 0.0)
        item["sla_hours_left"] = sla_hours_left
        item["sla_status"] = sla_status
        enriched.append(item)

    return {"assessment": _serialize_assessment(assess), "attempts": enriched}
