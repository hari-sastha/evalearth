import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.auth import get_current_user, require_roles
from app.db import get_db
from app.models import (
    MCQOption,
    QuestionDifficulty,
    QuestionModel,
    QuestionType,
    TestCase,
    UserPublic,
)

router = APIRouter(prefix="/api/questions", tags=["questions"])


class CreateQuestionRequest(BaseModel):
    type: QuestionType
    difficulty: QuestionDifficulty = "medium"
    skills: List[str] = Field(default_factory=list)
    title: str
    problem_markdown: str
    constraints: List[str] = Field(default_factory=list)
    starter_code: Dict[str, str] = Field(default_factory=dict)
    visible_tests: List[TestCase] = Field(default_factory=list)
    hidden_tests: List[TestCase] = Field(default_factory=list)
    mcq_options: List[MCQOption] = Field(default_factory=list)
    mcq_multi: bool = False
    correct_answer: Any = None
    sql_seed: str = ""
    sql_expected_columns: List[str] = Field(default_factory=list)
    max_score: int = 100
    time_limit_ms: int = 2000


def sanitize_question_for_role(doc: Dict[str, Any], role: str) -> Dict[str, Any]:
    """Hide hidden tests and answer keys when serving questions to candidates."""
    out = dict(doc)
    out["id"] = str(out.pop("_id"))
    if role == "candidate":
        out.pop("hidden_tests", None)
        out.pop("correct_answer", None)
    return out


@router.get("")
async def list_questions(
    q_type: Optional[QuestionType] = Query(default=None, alias="type"),
    difficulty: Optional[QuestionDifficulty] = None,
    skill: Optional[str] = None,
    search: Optional[str] = None,
    user: UserPublic = Depends(get_current_user),
):
    db = get_db()
    query: Dict[str, Any] = {}
    if q_type:
        query["type"] = q_type
    if difficulty:
        query["difficulty"] = difficulty
    if skill:
        query["skills"] = {"$regex": re.escape(skill), "$options": "i"}
    if search:
        query["$or"] = [
            {"title": {"$regex": re.escape(search), "$options": "i"}},
            {"problem_markdown": {"$regex": re.escape(search), "$options": "i"}},
        ]

    docs = await db.questions.find(query).sort("created_at", -1).to_list(length=200)
    return {"questions": [sanitize_question_for_role(d, user.role) for d in docs]}


@router.get("/{question_id}")
async def get_question(question_id: str, user: UserPublic = Depends(get_current_user)):
    db = get_db()
    doc = await db.questions.find_one({"_id": question_id})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")
    return sanitize_question_for_role(doc, user.role)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_question(
    body: CreateQuestionRequest,
    user: UserPublic = Depends(require_roles("recruiter", "interviewer")),
):
    db = get_db()
    qid = f"q_{ObjectId()}"
    slug_base = re.sub(r"[^a-z0-9-]+", "-", body.title.lower().strip()).strip("-") or "question"
    slug = f"{slug_base}-{str(ObjectId())[-5:]}"

    q_doc = QuestionModel(
        id=qid,
        slug=slug,
        type=body.type,
        difficulty=body.difficulty,
        skills=body.skills,
        title=body.title.strip(),
        problem_markdown=body.problem_markdown,
        constraints=body.constraints,
        starter_code=body.starter_code,
        visible_tests=body.visible_tests,
        hidden_tests=body.hidden_tests,
        mcq_options=body.mcq_options,
        mcq_multi=body.mcq_multi,
        correct_answer=body.correct_answer,
        sql_seed=body.sql_seed,
        sql_expected_columns=body.sql_expected_columns,
        max_score=body.max_score,
        time_limit_ms=body.time_limit_ms,
        created_at=datetime.now(timezone.utc),
    ).model_dump(by_alias=True)

    await db.questions.insert_one(q_doc)
    return sanitize_question_for_role(q_doc, user.role)
