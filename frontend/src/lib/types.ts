export type AssessmentMode = "classic_oa" | "ai_sandbox";
export type QuestionType = "coding" | "mcq" | "sql" | "subjective";
export type QuestionDifficulty = "easy" | "medium" | "hard";

export interface TestCase {
  input: string;
  expected_output: string;
  explanation?: string;
}

export interface MCQOption {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  slug: string;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  skills: string[];
  title: string;
  problem_markdown: string;
  constraints: string[];
  starter_code: Record<string, string>;
  visible_tests?: TestCase[];
  mcq_options?: MCQOption[];
  mcq_multi?: boolean;
  sql_seed?: string;
  sql_expected_columns?: string[];
  max_score: number;
  time_limit_ms?: number;
}

export interface ProctoringConfig {
  fullscreen_lock: boolean;
  tab_switch_limit: number;
  webcam_enabled: boolean;
  clipboard_guard: boolean;
  surprise_question_enabled: boolean;
}

export interface Assessment {
  id: string;
  recruiter_id: string;
  company_name: string;
  title: string;
  description: string;
  mode: AssessmentMode;
  duration_min: number;
  salary_min: number;
  salary_max: number;
  currency: string;
  problem_statement_90d: string;
  question_ids: string[];
  section_weights: Record<string, number>;
  shuffle_questions: boolean;
  proctoring_config: ProctoringConfig;
  cutoff_score: number;
  company_responsiveness_score: number;
  required_skills: string[];
  status: string;
  created_at: string;
  question_count?: number;
  attempt_count?: number;
  questions?: Question[];
}

export interface QuestionAnswer {
  question_id: string;
  question_type: QuestionType;
  language?: string;
  code_or_text: string;
  selected_options: string[];
  passed_visible: number;
  total_visible: number;
  passed_hidden: number;
  total_hidden: number;
  execution_ms?: number;
  score: number;
  flagged: boolean;
  submitted_at?: string;
}

export interface AIChatLog {
  role: "candidate" | "copilot";
  content: string;
  question_id?: string;
  code_diff_lines: number;
  verified_with_test: boolean;
  timestamp: string;
}

export interface ProctoringEvent {
  event_type: string;
  severity: "info" | "warn" | "critical";
  detail: string;
  timestamp: string;
}

export interface AttemptTelemetry {
  prompts_count: number;
  ai_code_diffs: number;
  test_runs_after_ai: number;
  blind_pastes: number;
  copy_paste_chars: number;
  tab_switches: number;
  fullscreen_exits: number;
  time_spent_sec: number;
}

export interface AttemptScores {
  correctness: number;
  code_quality: number;
  ai_collab: number;
  integrity: number;
  total: number;
}

export interface AssessmentAttempt {
  id: string;
  assessment_id: string;
  candidate_id: string;
  answers: QuestionAnswer[];
  surprise_prompt: string;
  surprise_answer: string;
  surprise_evaluation: {
    score?: number;
    verdict?: string;
    notes?: string;
    provider?: string;
  };
  ai_chat_logs: AIChatLog[];
  proctoring_events: ProctoringEvent[];
  telemetry: AttemptTelemetry;
  scores: AttemptScores;
  rubric_feedback: string;
  status: "not_started" | "in_progress" | "submitted" | "evaluated";
  started_at: string;
  submitted_at?: string;
  sla_deadline?: string;
  recruiter_decision: string;
  pitch_note: string;
  // Enriched recruiter fields
  candidate_name?: string;
  candidate_username?: string;
  candidate_email?: string;
  github_username?: string;
  github_proof_score?: number;
  composite_proof_score?: number;
  sla_hours_left?: number | null;
  sla_status?: "healthy" | "approaching" | "overdue" | "resolved";
  // Enriched candidate fields
  assessment_title?: string;
  company_name?: string;
  assessment_mode?: AssessmentMode;
}

export interface PitchQuota {
  limit: number;
  used: number;
  remaining: number;
  next_reset_hours: number;
}

export interface RepoSignal {
  name: string;
  language: string;
  stars: number;
  commits_90d: number;
  has_tests: boolean;
  has_ci: boolean;
  description: string;
  url: string;
}

export interface GitHubAudit {
  source?: string;
  repos_analyzed: number;
  filtered_forks: number;
  language_depth: Record<string, number>;
  commit_health: string;
  tests_ci_signals: number;
  github_proof_score: number;
  top_repos: RepoSignal[];
  summary: string;
}

export interface SkillBadge {
  skill: string;
  score: number;
  verified_via: string;
}

export interface ShortlistCandidate {
  candidate_id: string;
  name: string;
  username: string;
  email: string;
  avatar_initials: string;
  headline: string;
  location: string;
  experience_years: number;
  github_username: string;
  github_proof_score: number;
  composite_proof_score: number;
  best_oa_score: number;
  best_ai_collab_score: number;
  integrity_score: number;
  verified_skills: SkillBadge[];
  top_repos: RepoSignal[];
  latest_attempt_id?: string | null;
}

export interface InterviewSummaryItem {
  id: string;
  room_code: string;
  title: string;
  candidate_id: string;
  candidate_name?: string;
  candidate_username?: string;
  mode: "meeting" | "interview";
  status: "scheduled" | "live" | "completed";
  scheduled_at: string;
}
