from datetime import datetime, timezone
from typing import Any, Dict, Literal, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from app.auth import get_current_user, require_roles
from app.db import get_db
from app.models import UserPublic
from app.services.github_auditor import audit_github_profile, recompute_composite_proof_score
from app.services.scoring import ensure_utc, get_weekly_pitch_quota, recalculate_company_responsiveness

router = APIRouter(prefix="/api/talent", tags=["talent"])


class GitHubAuditRequest(BaseModel):
    github_username: str
    headline: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None


class RecruiterDecisionRequest(BaseModel):
    decision: Literal["interview_scheduled", "feedback_sent", "offer", "rejected"]
    feedback_note: str = ""


@router.get("/shortlist")
async def get_verified_shortlist(
    skill: Optional[str] = Query(default=None),
    limit: int = Query(default=10, ge=1, le=50),
    user: UserPublic = Depends(require_roles("recruiter", "interviewer")),
):
    """Reciprocal Shortlisting: Top-N pre-verified candidates ranked by Composite Proof Score."""
    db = get_db()
    profiles = (
        await db.candidate_profiles.find({})
        .sort("composite_proof_score", -1)
        .to_list(length=100)
    )
    user_ids = [p["user_id"] for p in profiles]
    users = await db.users.find({"_id": {"$in": user_ids}}).to_list(length=100)
    user_map = {u["_id"]: u for u in users}

    attempts = await db.assessment_attempts.find(
        {"candidate_id": {"$in": user_ids}, "status": "evaluated"}
    ).to_list(length=300)
    att_by_cand: Dict[str, list] = {}
    for a in attempts:
        att_by_cand.setdefault(a["candidate_id"], []).append(a)

    shortlist = []
    for p in profiles:
        u = user_map.get(p["user_id"])
        if not u:
            continue
        skills = p.get("verified_skills", [])
        if skill and not any(skill.lower() in s.get("skill", "").lower() for s in skills):
            continue

        cand_atts = att_by_cand.get(p["user_id"], [])
        best_oa = max((a.get("scores", {}).get("total", 0.0) for a in cand_atts), default=0.0)
        best_ai = max((a.get("scores", {}).get("ai_collab", 0.0) for a in cand_atts), default=0.0)
        best_integrity = min((a.get("scores", {}).get("integrity", 100.0) for a in cand_atts), default=100.0)

        shortlist.append(
            {
                "candidate_id": p["user_id"],
                "name": u["name"],
                "username": u["username"],
                "email": u["email"],
                "avatar_initials": u.get("avatar_initials", "EE"),
                "headline": p.get("headline", "Software Engineer"),
                "location": p.get("location", "Remote"),
                "experience_years": p.get("experience_years", 2),
                "github_username": p.get("github_username", ""),
                "github_proof_score": p.get("github_audit", {}).get("github_proof_score", 0.0),
                "composite_proof_score": p.get("composite_proof_score", 0.0),
                "best_oa_score": best_oa,
                "best_ai_collab_score": best_ai,
                "integrity_score": best_integrity,
                "verified_skills": skills,
                "top_repos": p.get("github_audit", {}).get("top_repos", [])[:2],
                "latest_attempt_id": cand_atts[0]["_id"] if cand_atts else None,
            }
        )

    shortlist.sort(key=lambda x: x["composite_proof_score"], reverse=True)
    return {"shortlist": shortlist[:limit], "total_verified": len(shortlist)}


@router.post("/github-audit")
async def run_github_audit(
    body: GitHubAuditRequest,
    user: UserPublic = Depends(get_current_user),
):
    """Run GitHub Proof-of-Work audit and save to the current candidate's profile."""
    try:
        audit = await audit_github_profile(body.github_username)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    db = get_db()
    prof = await db.candidate_profiles.find_one({"user_id": user.id})
    now = datetime.now(timezone.utc)

    # Best OA / AI-Collab scores for composite calculation
    atts = await db.assessment_attempts.find({"candidate_id": user.id, "status": "evaluated"}).to_list(length=50)
    best_oa = max((a.get("scores", {}).get("total", 0.0) for a in atts), default=80.0)
    best_ai = max((a.get("scores", {}).get("ai_collab", 0.0) for a in atts), default=0.0)
    comp_score = recompute_composite_proof_score(audit["github_proof_score"], best_oa, best_ai)

    # Synthesize verified skill badges from language depth
    lang_skills = [
        {"skill": lang, "score": min(98, int(68 + pct * 0.45)), "verified_via": "GitHub Audit"}
        for lang, pct in list(audit.get("language_depth", {}).items())[:3]
    ]

    if not prof:
        prof_doc = {
            "_id": f"prof_{ObjectId()}",
            "user_id": user.id,
            "github_username": body.github_username.strip().lstrip("@"),
            "github_audit": audit,
            "verified_skills": lang_skills,
            "composite_proof_score": comp_score,
            "weekly_pitch_timestamps": [],
            "headline": body.headline or "Software Engineer",
            "location": body.location or "Remote",
            "experience_years": 3,
            "bio": body.bio or "",
            "updated_at": now,
        }
        await db.candidate_profiles.insert_one(prof_doc)
    else:
        existing_skills = {s["skill"]: s for s in prof.get("verified_skills", [])}
        for ls in lang_skills:
            if ls["skill"] not in existing_skills:
                existing_skills[ls["skill"]] = ls
        updates: Dict[str, Any] = {
            "github_username": body.github_username.strip().lstrip("@"),
            "github_audit": audit,
            "verified_skills": list(existing_skills.values()),
            "composite_proof_score": comp_score,
            "updated_at": now,
        }
        if body.headline is not None:
            updates["headline"] = body.headline
        if body.bio is not None:
            updates["bio"] = body.bio
        if body.location is not None:
            updates["location"] = body.location
        await db.candidate_profiles.update_one({"_id": prof["_id"]}, {"$set": updates})

    return {
        "github_username": body.github_username.strip().lstrip("@"),
        "github_audit": audit,
        "composite_proof_score": comp_score,
    }


@router.get("/my-profile")
async def get_my_profile(user: UserPublic = Depends(get_current_user)):
    db = get_db()
    prof = await db.candidate_profiles.find_one({"user_id": user.id})
    quota = get_weekly_pitch_quota(prof)
    if not prof:
        return {"profile": None, "pitch_quota": quota}
    out = dict(prof)
    out["id"] = str(out.pop("_id"))
    return {"profile": out, "pitch_quota": quota}


@router.get("/profile/{username}")
async def get_public_profile(username: str):
    """Public shareable Verified Portfolio endpoint (/u/[username])."""
    db = get_db()
    user_doc = await db.users.find_one({"username": username})
    if not user_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Developer profile not found")

    prof = await db.candidate_profiles.find_one({"user_id": user_doc["_id"]})
    atts = (
        await db.assessment_attempts.find({"candidate_id": user_doc["_id"], "status": "evaluated"})
        .sort("scores.total", -1)
        .to_list(length=20)
    )
    assess_ids = [a["assessment_id"] for a in atts]
    assesses = await db.assessments.find({"_id": {"$in": assess_ids}}).to_list(length=20)
    assess_map = {a["_id"]: a for a in assesses}

    badges = []
    for a in atts:
        ass = assess_map.get(a["assessment_id"], {})
        scores = a.get("scores", {})
        badges.append(
            {
                "assessment_title": ass.get("title", "Assessment"),
                "company_name": ass.get("company_name", "Partner"),
                "mode": ass.get("mode", "classic_oa"),
                "total_score": scores.get("total", 0.0),
                "ai_collab_score": scores.get("ai_collab", 0.0),
                "integrity_score": scores.get("integrity", 100.0),
                "surprise_verdict": (a.get("surprise_evaluation") or {}).get("verdict", "Verified"),
                "submitted_at": a.get("submitted_at"),
            }
        )

    return {
        "user": {
            "name": user_doc["name"],
            "username": user_doc["username"],
            "avatar_initials": user_doc.get("avatar_initials", "EE"),
        },
        "profile": {
            "headline": (prof or {}).get("headline", "Software Engineer"),
            "location": (prof or {}).get("location", "Remote"),
            "experience_years": (prof or {}).get("experience_years", 2),
            "bio": (prof or {}).get("bio", ""),
            "github_username": (prof or {}).get("github_username", ""),
            "composite_proof_score": (prof or {}).get("composite_proof_score", 0.0),
            "verified_skills": (prof or {}).get("verified_skills", []),
            "github_audit": (prof or {}).get("github_audit", {}),
        },
        "verified_assessments": badges,
    }


@router.get("/sla-dashboard")
async def get_sla_dashboard(user: UserPublic = Depends(require_roles("recruiter", "interviewer"))):
    """Zero-Ghosting 120-hour SLA monitor and company responsiveness analytics."""
    db = get_db()
    company = user.company_name or "NexaScale AI"
    assesses = await db.assessments.find({"company_name": company}).to_list(length=50)
    if not assesses:
        assesses = await db.assessments.find({}).to_list(length=50)

    assess_map = {a["_id"]: a for a in assesses}
    attempts = (
        await db.assessment_attempts.find(
            {"assessment_id": {"$in": list(assess_map.keys())}, "status": {"$in": ["submitted", "evaluated"]}}
        )
        .sort("sla_deadline", 1)
        .to_list(length=200)
    )

    cand_ids = list({a["candidate_id"] for a in attempts})
    users = await db.users.find({"_id": {"$in": cand_ids}}).to_list(length=200)
    user_map = {u["_id"]: u for u in users}

    now = datetime.now(timezone.utc)
    items = []
    healthy = approaching = overdue = resolved = 0
    decision_hours = []

    for a in attempts:
        deadline = ensure_utc(a.get("sla_deadline"))
        submitted = ensure_utc(a.get("submitted_at"))
        decision_at = ensure_utc(a.get("decision_at"))
        decision = a.get("recruiter_decision", "pending")

        hrs_left = round((deadline - now).total_seconds() / 3600.0, 1) if deadline else 120.0
        if decision != "pending":
            sla_state = "resolved"
            resolved += 1
            if submitted and decision_at:
                decision_hours.append(max(0.5, (decision_at - submitted).total_seconds() / 3600.0))
        elif hrs_left < 0:
            sla_state = "overdue"
            overdue += 1
        elif hrs_left <= 24:
            sla_state = "approaching"
            approaching += 1
        else:
            sla_state = "healthy"
            healthy += 1

        u = user_map.get(a["candidate_id"], {})
        ass = assess_map.get(a["assessment_id"], {})
        items.append(
            {
                "attempt_id": a["_id"],
                "candidate_id": a["candidate_id"],
                "candidate_name": u.get("name", "Candidate"),
                "candidate_username": u.get("username", ""),
                "assessment_id": a["assessment_id"],
                "assessment_title": ass.get("title", "Assessment"),
                "total_score": a.get("scores", {}).get("total", 0.0),
                "integrity_score": a.get("scores", {}).get("integrity", 100.0),
                "recruiter_decision": decision,
                "sla_deadline": deadline.isoformat() if deadline else None,
                "hours_remaining": hrs_left,
                "sla_state": sla_state,
                "submitted_at": submitted.isoformat() if submitted else None,
            }
        )

    responsiveness_score = await recalculate_company_responsiveness(db, company)
    avg_response_hours = round(sum(decision_hours) / len(decision_hours), 1) if decision_hours else 14.2

    return {
        "company_name": company,
        "responsiveness_score": responsiveness_score,
        "avg_response_hours": avg_response_hours,
        "counts": {
            "total": len(items),
            "healthy": healthy,
            "approaching": approaching,
            "overdue": overdue,
            "resolved": resolved,
        },
        "sla_items": items,
    }


@router.post("/attempts/{attempt_id}/decision")
async def record_recruiter_decision(
    attempt_id: str,
    body: RecruiterDecisionRequest,
    user: UserPublic = Depends(require_roles("recruiter")),
):
    """Record a hiring decision, stopping the 120h SLA timer and updating responsiveness score."""
    db = get_db()
    attempt = await db.assessment_attempts.find_one({"_id": attempt_id})
    if not attempt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attempt not found")
    assess = await db.assessments.find_one({"_id": attempt["assessment_id"]})
    now = datetime.now(timezone.utc)

    updates: Dict[str, Any] = {
        "recruiter_decision": body.decision,
        "decision_at": now,
    }
    if body.feedback_note.strip():
        updates["rubric_feedback"] = body.feedback_note.strip()

    await db.assessment_attempts.update_one({"_id": attempt_id}, {"$set": updates})
    resp_score = await recalculate_company_responsiveness(
        db, (assess or {}).get("company_name", user.company_name or "NexaScale AI")
    )

    return {
        "attempt_id": attempt_id,
        "recruiter_decision": body.decision,
        "decision_at": now.isoformat(),
        "company_responsiveness_score": resp_score,
    }
