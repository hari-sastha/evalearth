from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


# ============================================================================
# 1. Users & Auth
# ============================================================================

UserRole = Literal["recruiter", "interviewer", "candidate"]


class UserModel(BaseModel):
    id: Optional[str] = Field(default=None, alias="_id")
    email: str
    password_hash: str
    role: UserRole
    name: str
    username: str
    company_name: Optional[str] = None
    avatar_initials: Optional[str] = None
    created_at: datetime = Field(default_factory=utc_now)

    model_config = {"populate_by_name": True}


class UserPublic(BaseModel):
    id: str
    email: str
    role: UserRole
    name: str
    username: str
    company_name: Optional[str] = None
    avatar_initials: Optional[str] = None
    created_at: datetime


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    password: str
    role: UserRole = "candidate"
    name: str
    username: Optional[str] = None
    company_name: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


# ============================================================================
# 2. Candidate Profiles & GitHub Proof-of-Work
# ============================================================================

class RepoSignal(BaseModel):
    name: str
    language: str
    stars: int = 0
    commits_90d: int = 0
    has_tests: bool = False
    has_ci: bool = False
    description: str = ""
    url: str = ""


class GitHubAudit(BaseModel):
    repos_analyzed: int = 0
    filtered_forks: int = 0
    language_depth: Dict[str, int] = Field(default_factory=dict)
    commit_health: str = "steady"
    tests_ci_signals: int = 0
    github_proof_score: float = 0.0
    top_repos: List[RepoSignal] = Field(default_factory=list)
    summary: str = ""
    audited_at: datetime = Field(default_factory=utc_now)


class SkillBadge(BaseModel):
    skill: str
    score: float
    verified_via: str  # e.g. "OA + GitHub", "AI-Sandbox", "FaceCode"


class CandidateProfileModel(BaseModel):
    id: Optional[str] = Field(default=None, alias="_id")
    user_id: str
    github_username: str = ""
    github_audit: GitHubAudit = Field(default_factory=GitHubAudit)
    verified_skills: List[SkillBadge] = Field(default_factory=list)
    composite_proof_score: float = 0.0
    weekly_pitch_timestamps: List[datetime] = Field(default_factory=list)
    headline: str = "Software Engineer"
    location: str = "Remote"
    experience_years: int = 2
    bio: str = ""
    updated_at: datetime = Field(default_factory=utc_now)

    model_config = {"populate_by_name": True}


# ============================================================================
# 3. Question Library
# ============================================================================

QuestionType = Literal["coding", "mcq", "sql", "subjective"]
QuestionDifficulty = Literal["easy", "medium", "hard"]


class TestCase(BaseModel):
    input: str
    expected_output: str
    explanation: Optional[str] = None


class MCQOption(BaseModel):
    id: str
    text: str


class QuestionModel(BaseModel):
    id: Optional[str] = Field(default=None, alias="_id")
    slug: str
    type: QuestionType
    difficulty: QuestionDifficulty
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
    memory_limit_mb: int = 256
    created_at: datetime = Field(default_factory=utc_now)

    model_config = {"populate_by_name": True}


# ============================================================================
# 4. Assessments
# ============================================================================

AssessmentMode = Literal["classic_oa", "ai_sandbox"]


class ProctoringConfig(BaseModel):
    fullscreen_lock: bool = True
    tab_switch_limit: int = 5
    webcam_enabled: bool = True
    clipboard_guard: bool = True
    surprise_question_enabled: bool = True


class AssessmentModel(BaseModel):
    id: Optional[str] = Field(default=None, alias="_id")
    recruiter_id: str
    company_name: str
    title: str
    description: str = ""
    mode: AssessmentMode = "classic_oa"
    duration_min: int = 60
    salary_min: int = 120000
    salary_max: int = 175000
    currency: str = "USD"
    problem_statement_90d: str
    question_ids: List[str] = Field(default_factory=list)
    section_weights: Dict[str, float] = Field(
        default_factory=lambda: {"coding": 0.6, "sql": 0.2, "mcq": 0.1, "subjective": 0.1}
    )
    shuffle_questions: bool = False
    proctoring_config: ProctoringConfig = Field(default_factory=ProctoringConfig)
    cutoff_score: float = 70.0
    company_responsiveness_score: float = 96.0
    required_skills: List[str] = Field(default_factory=list)
    status: Literal["draft", "published", "archived"] = "published"
    created_at: datetime = Field(default_factory=utc_now)

    model_config = {"populate_by_name": True}


# ============================================================================
# 5. Assessment Attempts
# ============================================================================

class QuestionAnswer(BaseModel):
    question_id: str
    question_type: QuestionType
    language: Optional[str] = "python"
    code_or_text: str = ""
    selected_options: List[str] = Field(default_factory=list)
    passed_visible: int = 0
    total_visible: int = 0
    passed_hidden: int = 0
    total_hidden: int = 0
    execution_ms: Optional[int] = None
    score: float = 0.0
    flagged: bool = False
    submitted_at: Optional[datetime] = None


class AIChatLog(BaseModel):
    role: Literal["candidate", "copilot"]
    content: str
    question_id: Optional[str] = None
    code_diff_lines: int = 0
    verified_with_test: bool = False
    timestamp: datetime = Field(default_factory=utc_now)


class ProctoringEvent(BaseModel):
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
    timestamp: datetime = Field(default_factory=utc_now)


class AttemptTelemetry(BaseModel):
    prompts_count: int = 0
    ai_code_diffs: int = 0
    test_runs_after_ai: int = 0
    blind_pastes: int = 0
    copy_paste_chars: int = 0
    tab_switches: int = 0
    fullscreen_exits: int = 0
    time_spent_sec: int = 0


class AttemptScores(BaseModel):
    correctness: float = 0.0
    code_quality: float = 0.0
    ai_collab: float = 0.0
    integrity: float = 100.0
    total: float = 0.0


class AssessmentAttemptModel(BaseModel):
    id: Optional[str] = Field(default=None, alias="_id")
    assessment_id: str
    candidate_id: str
    answers: List[QuestionAnswer] = Field(default_factory=list)
    surprise_prompt: str = ""
    surprise_answer: str = ""
    surprise_evaluation: Dict[str, Any] = Field(default_factory=dict)
    ai_chat_logs: List[AIChatLog] = Field(default_factory=list)
    proctoring_events: List[ProctoringEvent] = Field(default_factory=list)
    webcam_snapshots: List[str] = Field(default_factory=list)
    telemetry: AttemptTelemetry = Field(default_factory=AttemptTelemetry)
    scores: AttemptScores = Field(default_factory=AttemptScores)
    rubric_feedback: str = ""
    status: Literal["not_started", "in_progress", "submitted", "evaluated"] = "in_progress"
    started_at: datetime = Field(default_factory=utc_now)
    submitted_at: Optional[datetime] = None
    sla_deadline: Optional[datetime] = None
    recruiter_decision: Literal[
        "pending", "interview_scheduled", "feedback_sent", "offer", "rejected"
    ] = "pending"
    decision_at: Optional[datetime] = None
    pitch_note: str = ""

    model_config = {"populate_by_name": True}


# ============================================================================
# 6. FaceCode Live Interviews
# ============================================================================

class ChatMessage(BaseModel):
    sender_id: str
    sender_name: str
    sender_role: UserRole
    content: str
    timestamp: datetime = Field(default_factory=utc_now)


class RubricRating(BaseModel):
    interviewer_id: str
    interviewer_name: str
    code_quality: int = 4
    communication: int = 4
    problem_decomposition: int = 4
    debugging: int = 4
    notes: str = ""
    submitted_at: datetime = Field(default_factory=utc_now)


class SharedCodeState(BaseModel):
    language: str = "python"
    code: str = ""
    last_updated_by: Optional[str] = None


class InterviewModel(BaseModel):
    id: Optional[str] = Field(default=None, alias="_id")
    assessment_id: Optional[str] = None
    attempt_id: Optional[str] = None
    candidate_id: str
    interviewer_ids: List[str] = Field(default_factory=list)
    room_code: str
    title: str
    mode: Literal["meeting", "interview"] = "meeting"
    active_question_ids: List[str] = Field(default_factory=list)
    shared_code: SharedCodeState = Field(default_factory=SharedCodeState)
    diagram_state: List[Dict[str, Any]] = Field(default_factory=list)
    public_chat: List[ChatMessage] = Field(default_factory=list)
    private_chat: List[ChatMessage] = Field(default_factory=list)
    rubric_ratings: List[RubricRating] = Field(default_factory=list)
    ai_summary: Dict[str, Any] = Field(default_factory=dict)
    status: Literal["scheduled", "live", "completed"] = "scheduled"
    scheduled_at: datetime = Field(default_factory=utc_now)
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None

    model_config = {"populate_by_name": True}
