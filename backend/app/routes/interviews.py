from datetime import datetime, timezone
import random
import string
from typing import Any, Dict, List, Literal, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field

from app.auth import decode_token, get_current_user, require_roles
from app.db import get_db
from app.models import InterviewModel, SharedCodeState, UserPublic
from app.services.ai_engine import compile_facecode_summary
from app.services.code_runner import run_coding_tests, run_sql_query
from app.services.scoring import recalculate_company_responsiveness

router = APIRouter(prefix="/api/interviews", tags=["interviews"])
ws_router = APIRouter(tags=["facecode-ws"])


# ============================================================================
# WebSocket Room Connection Manager
# ============================================================================

class RoomParticipant:
    def __init__(self, ws: WebSocket, user_id: str, name: str, role: str):
        self.ws = ws
        self.user_id = user_id
        self.name = name
        self.role = role


class FaceCodeRoomManager:
    def __init__(self):
        self.rooms: Dict[str, List[RoomParticipant]] = {}

    async def connect(self, room_code: str, participant: RoomParticipant) -> None:
        await participant.ws.accept()
        self.rooms.setdefault(room_code, []).append(participant)
        await self.broadcast_presence(room_code)

    def disconnect(self, room_code: str, participant: RoomParticipant) -> None:
        conns = self.rooms.get(room_code, [])
        self.rooms[room_code] = [c for c in conns if c.ws is not participant.ws]
        if not self.rooms[room_code]:
            self.rooms.pop(room_code, None)

    async def broadcast(
        self,
        room_code: str,
        payload: Dict[str, Any],
        only_panel: bool = False,
        exclude_ws: Optional[WebSocket] = None,
    ) -> None:
        conns = list(self.rooms.get(room_code, []))
        safe_payload = jsonable_encoder(payload)
        dead: List[RoomParticipant] = []
        for p in conns:
            if exclude_ws is not None and p.ws is exclude_ws:
                continue
            if only_panel and p.role == "candidate":
                continue
            try:
                await p.ws.send_json(safe_payload)
            except Exception:
                dead.append(p)
        for d in dead:
            self.disconnect(room_code, d)

    async def broadcast_presence(self, room_code: str) -> None:
        conns = self.rooms.get(room_code, [])
        participants = [
            {"user_id": p.user_id, "name": p.name, "role": p.role} for p in conns
        ]
        await self.broadcast(
            room_code,
            {"type": "presence", "participants": participants},
        )


room_manager = FaceCodeRoomManager()


# ============================================================================
# Schemas
# ============================================================================

class ScheduleInterviewRequest(BaseModel):
    candidate_id: str
    assessment_id: Optional[str] = None
    attempt_id: Optional[str] = None
    title: Optional[str] = None
    interviewer_ids: List[str] = Field(default_factory=list)
    active_question_ids: List[str] = Field(default_factory=list)
    scheduled_at: Optional[datetime] = None


class RoomRunCodeRequest(BaseModel):
    question_id: Optional[str] = None
    language: str = "python"
    code: str
    custom_input: Optional[str] = None


class PushQuestionRequest(BaseModel):
    question_id: str
    load_starter_code: bool = True


class SubmitRubricRequest(BaseModel):
    code_quality: int = Field(ge=1, le=5)
    communication: int = Field(ge=1, le=5)
    problem_decomposition: int = Field(ge=1, le=5)
    debugging: int = Field(ge=1, le=5)
    notes: str = ""


def _generate_room_code() -> str:
    digits = "".join(random.choices(string.digits, k=4))
    suffix = "".join(random.choices(string.ascii_uppercase, k=4))
    return f"FC-{digits}-{suffix}"


def _serialize_interview(doc: Dict[str, Any], role: str) -> Dict[str, Any]:
    out = dict(doc)
    out["id"] = str(out.pop("_id"))
    if role == "candidate":
        out.pop("private_chat", None)
    return out


# ============================================================================
# REST Endpoints
# ============================================================================

@router.get("")
async def list_interviews(user: UserPublic = Depends(get_current_user)):
    db = get_db()
    query: Dict[str, Any] = {}
    if user.role == "candidate":
        query["candidate_id"] = user.id

    docs = await db.interviews.find(query).sort("scheduled_at", -1).to_list(length=100)
    cand_ids = list({d["candidate_id"] for d in docs})
    users = await db.users.find({"_id": {"$in": cand_ids}}).to_list(length=100)
    user_map = {u["_id"]: u for u in users}

    enriched = []
    for d in docs:
        item = _serialize_interview(d, user.role)
        cu = user_map.get(d["candidate_id"], {})
        item["candidate_name"] = cu.get("name", "Candidate")
        item["candidate_username"] = cu.get("username", "")
        enriched.append(item)

    return {"interviews": enriched}


@router.post("", status_code=status.HTTP_201_CREATED)
async def schedule_interview(
    body: ScheduleInterviewRequest,
    user: UserPublic = Depends(require_roles("recruiter", "interviewer")),
):
    db = get_db()
    cand = await db.users.find_one({"_id": body.candidate_id})
    if not cand:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate not found")

    q_ids = body.active_question_ids
    starter_code = "# Welcome to FaceCode Live Coding\ndef solution():\n    pass\n"
    if not q_ids and body.assessment_id:
        assess = await db.assessments.find_one({"_id": body.assessment_id})
        if assess and assess.get("question_ids"):
            q_ids = assess["question_ids"][:2]

    if q_ids:
        first_q = await db.questions.find_one({"_id": q_ids[0]})
        if first_q:
            starter_code = first_q.get("starter_code", {}).get("python", starter_code)

    room_code = _generate_room_code()
    while await db.interviews.find_one({"room_code": room_code}):
        room_code = _generate_room_code()

    interviewer_ids = list(set((body.interviewer_ids or []) + [user.id, "usr_interviewer_1"]))
    now = datetime.now(timezone.utc)
    doc = InterviewModel(
        id=f"int_{ObjectId()}",
        assessment_id=body.assessment_id,
        attempt_id=body.attempt_id,
        candidate_id=body.candidate_id,
        interviewer_ids=interviewer_ids,
        room_code=room_code,
        title=body.title or f"FaceCode Technical Round — {cand['name']}",
        mode="meeting",
        active_question_ids=q_ids,
        shared_code=SharedCodeState(language="python", code=starter_code, last_updated_by=user.name),
        status="scheduled",
        scheduled_at=body.scheduled_at or now,
    ).model_dump(by_alias=True)

    await db.interviews.insert_one(doc)

    if body.attempt_id:
        await db.assessment_attempts.update_one(
            {"_id": body.attempt_id},
            {"$set": {"recruiter_decision": "interview_scheduled", "decision_at": now}},
        )
        if body.assessment_id:
            ass = await db.assessments.find_one({"_id": body.assessment_id})
            if ass:
                await recalculate_company_responsiveness(db, ass["company_name"])

    out = _serialize_interview(doc, user.role)
    out["candidate_name"] = cand["name"]
    return out


@router.get("/room/{room_code}")
async def get_interview_room(room_code: str, user: UserPublic = Depends(get_current_user)):
    db = get_db()
    doc = await db.interviews.find_one({"room_code": room_code})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview room not found")
    if user.role == "candidate" and doc["candidate_id"] != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not invited to this room")

    cand = await db.users.find_one({"_id": doc["candidate_id"]})
    prof = await db.candidate_profiles.find_one({"user_id": doc["candidate_id"]})
    att = await db.assessment_attempts.find_one({"_id": doc["attempt_id"]}) if doc.get("attempt_id") else None
    q_docs = await db.questions.find({"_id": {"$in": doc.get("active_question_ids", [])}}).to_list(length=20)
    q_map = {q["_id"]: {**q, "id": str(q.pop("_id"))} for q in q_docs}
    questions = [q_map[qid] for qid in doc.get("active_question_ids", []) if qid in q_map]
    if user.role == "candidate":
        for q in questions:
            q.pop("hidden_tests", None)
            q.pop("correct_answer", None)

    out = _serialize_interview(doc, user.role)
    out["candidate"] = {
        "id": doc["candidate_id"],
        "name": (cand or {}).get("name", "Candidate"),
        "username": (cand or {}).get("username", ""),
        "composite_proof_score": (prof or {}).get("composite_proof_score", 0.0),
        "github_username": (prof or {}).get("github_username", ""),
        "verified_skills": (prof or {}).get("verified_skills", []),
        "github_proof_score": (prof or {}).get("github_audit", {}).get("github_proof_score", 0.0),
    }
    if user.role != "candidate" and att:
        out["attempt_summary"] = {
            "scores": att.get("scores", {}),
            "telemetry": att.get("telemetry", {}),
            "surprise_evaluation": att.get("surprise_evaluation", {}),
        }
    out["questions"] = questions
    return out


@router.post("/room/{room_code}/run")
async def run_room_code(
    room_code: str,
    body: RoomRunCodeRequest,
    user: UserPublic = Depends(get_current_user),
):
    db = get_db()
    doc = await db.interviews.find_one({"room_code": room_code})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    question = await db.questions.find_one({"_id": body.question_id}) if body.question_id else None

    if question and question.get("type") == "sql":
        res = run_sql_query(
            sql_seed=question.get("sql_seed", ""),
            query=body.code,
            expected_rows=question.get("correct_answer"),
            expected_columns=question.get("sql_expected_columns"),
        )
        payload = {"kind": "sql", "run_by": user.name, "result": res}
    elif question and question.get("type") == "coding" and body.custom_input is None:
        tests = question.get("visible_tests", [])
        res = run_coding_tests(
            language=body.language,
            code=body.code,
            tests=tests,
            time_limit_ms=int(question.get("time_limit_ms", 2000)),
        )
        payload = {"kind": "coding", "run_by": user.name, "result": res}
    else:
        res = run_coding_tests(
            language=body.language,
            code=body.code,
            tests=[],
            custom_input=body.custom_input if body.custom_input is not None else "",
        )
        payload = {"kind": "coding", "run_by": user.name, "result": res}

    await room_manager.broadcast(
        room_code,
        {"type": "compile_result", **payload},
    )
    return payload


@router.post("/room/{room_code}/push-question")
async def push_question_to_room(
    room_code: str,
    body: PushQuestionRequest,
    user: UserPublic = Depends(require_roles("recruiter", "interviewer")),
):
    db = get_db()
    doc = await db.interviews.find_one({"room_code": room_code})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    q = await db.questions.find_one({"_id": body.question_id})
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")

    q_ids = doc.get("active_question_ids", [])
    if body.question_id not in q_ids:
        q_ids.append(body.question_id)

    updates: Dict[str, Any] = {"active_question_ids": q_ids, "mode": "interview"}
    starter_lang = "sql" if q.get("type") == "sql" else "python"
    starter = q.get("starter_code", {}).get(starter_lang)
    if body.load_starter_code and starter:
        updates["shared_code"] = {
            "language": starter_lang,
            "code": starter,
            "last_updated_by": user.name,
        }

    await db.interviews.update_one({"_id": doc["_id"]}, {"$set": updates})

    q_public = {**q, "id": str(q.pop("_id"))}
    q_public.pop("hidden_tests", None)
    q_public.pop("correct_answer", None)

    await room_manager.broadcast(
        room_code,
        {
            "type": "question_pushed",
            "pushed_by": user.name,
            "question": q_public,
            "shared_code": updates.get("shared_code"),
        },
    )
    return {"question": q_public, "active_question_ids": q_ids}


@router.post("/room/{room_code}/rubric")
async def submit_room_rubric(
    room_code: str,
    body: SubmitRubricRequest,
    user: UserPublic = Depends(require_roles("recruiter", "interviewer")),
):
    db = get_db()
    doc = await db.interviews.find_one({"room_code": room_code})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    rating = {
        "interviewer_id": user.id,
        "interviewer_name": user.name,
        "code_quality": body.code_quality,
        "communication": body.communication,
        "problem_decomposition": body.problem_decomposition,
        "debugging": body.debugging,
        "notes": body.notes.strip(),
        "submitted_at": datetime.now(timezone.utc),
    }

    ratings = [r for r in doc.get("rubric_ratings", []) if r.get("interviewer_id") != user.id]
    ratings.append(rating)
    await db.interviews.update_one({"_id": doc["_id"]}, {"$set": {"rubric_ratings": ratings}})
    return {"rubric_ratings": ratings}


@router.post("/room/{room_code}/end")
async def end_interview_session(
    room_code: str,
    user: UserPublic = Depends(require_roles("recruiter", "interviewer")),
):
    db = get_db()
    doc = await db.interviews.find_one({"room_code": room_code})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    cand = await db.users.find_one({"_id": doc["candidate_id"]})
    prof = await db.candidate_profiles.find_one({"user_id": doc["candidate_id"]})
    att = await db.assessment_attempts.find_one({"_id": doc["attempt_id"]}) if doc.get("attempt_id") else None

    summary = await compile_facecode_summary(
        interview=doc,
        candidate_name=(cand or {}).get("name", "Candidate"),
        candidate_profile=prof,
        attempt=att,
    )

    now = datetime.now(timezone.utc)
    await db.interviews.update_one(
        {"_id": doc["_id"]},
        {
            "$set": {
                "ai_summary": summary,
                "status": "completed",
                "ended_at": now,
            }
        },
    )

    await room_manager.broadcast(
        room_code,
        {"type": "session_ended", "ended_by": user.name, "ai_summary": summary},
        only_panel=True,
    )
    await room_manager.broadcast(
        room_code,
        {"type": "session_status", "status": "completed"},
    )
    return {"status": "completed", "ai_summary": summary}


# ============================================================================
# WebSocket Live Sync Endpoint
# ============================================================================

@ws_router.websocket("/ws/facecode/{room_code}")
async def facecode_websocket(
    websocket: WebSocket,
    room_code: str,
    token: str = Query(...),
):
    try:
        payload = decode_token(token)
        user_id = payload.get("sub")
        db = get_db()
        user_doc = await db.users.find_one({"_id": user_id})
        interview = await db.interviews.find_one({"room_code": room_code})
        if not user_doc or not interview:
            await websocket.close(code=4001)
            return
        if user_doc["role"] == "candidate" and interview["candidate_id"] != user_doc["_id"]:
            await websocket.close(code=4003)
            return
    except Exception:
        await websocket.close(code=4001)
        return

    participant = RoomParticipant(
        ws=websocket,
        user_id=str(user_doc["_id"]),
        name=user_doc["name"],
        role=user_doc["role"],
    )
    await room_manager.connect(room_code, participant)

    if interview.get("status") == "scheduled":
        await db.interviews.update_one(
            {"_id": interview["_id"]},
            {"$set": {"status": "live", "started_at": datetime.now(timezone.utc)}},
        )

    try:
        while True:
            msg = await websocket.receive_json()
            m_type = msg.get("type")

            if m_type == "code_update":
                code_payload = {
                    "language": msg.get("language", "python"),
                    "code": msg.get("code", ""),
                    "last_updated_by": participant.name,
                }
                await db.interviews.update_one(
                    {"room_code": room_code},
                    {"$set": {"shared_code": code_payload}},
                )
                await room_manager.broadcast(
                    room_code,
                    {"type": "code_update", **code_payload},
                    exclude_ws=websocket,
                )

            elif m_type == "mode_change":
                next_mode: Literal["meeting", "interview"] = (
                    "interview" if msg.get("mode") == "interview" else "meeting"
                )
                await db.interviews.update_one(
                    {"room_code": room_code},
                    {"$set": {"mode": next_mode}},
                )
                await room_manager.broadcast(
                    room_code,
                    {"type": "mode_change", "mode": next_mode, "changed_by": participant.name},
                )

            elif m_type == "diagram_update":
                elements = msg.get("elements", [])
                await db.interviews.update_one(
                    {"room_code": room_code},
                    {"$set": {"diagram_state": elements}},
                )
                await room_manager.broadcast(
                    room_code,
                    {"type": "diagram_update", "elements": elements, "updated_by": participant.name},
                    exclude_ws=websocket,
                )

            elif m_type == "public_chat":
                content = str(msg.get("content", "")).strip()
                if not content:
                    continue
                entry = {
                    "sender_id": participant.user_id,
                    "sender_name": participant.name,
                    "sender_role": participant.role,
                    "content": content,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                await db.interviews.update_one(
                    {"room_code": room_code},
                    {"$push": {"public_chat": entry}},
                )
                await room_manager.broadcast(
                    room_code,
                    {"type": "public_chat", "message": entry},
                )

            elif m_type == "private_chat":
                # Strictly block candidates from reading or posting to Private Panel Chat
                if participant.role == "candidate":
                    continue
                content = str(msg.get("content", "")).strip()
                if not content:
                    continue
                entry = {
                    "sender_id": participant.user_id,
                    "sender_name": participant.name,
                    "sender_role": participant.role,
                    "content": content,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                await db.interviews.update_one(
                    {"room_code": room_code},
                    {"$push": {"private_chat": entry}},
                )
                await room_manager.broadcast(
                    room_code,
                    {"type": "private_chat", "message": entry},
                    only_panel=True,
                )

    except WebSocketDisconnect:
        room_manager.disconnect(room_code, participant)
        await room_manager.broadcast_presence(room_code)
    except Exception:
        room_manager.disconnect(room_code, participant)
        await room_manager.broadcast_presence(room_code)
