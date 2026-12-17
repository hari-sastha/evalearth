"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Library,
  Video,
  Users,
  BarChart3,
  Plus,
  LogOut,
  Shield,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Search,
  Eye,
  Award,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { EvalEarthLogo } from "@/components/EvalEarthLogo";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import {
  Assessment,
  AssessmentAttempt,
  InterviewSummaryItem,
  Question,
  ShortlistCandidate,
} from "@/lib/types";
import { CreateTestModal } from "@/components/recruiter/CreateTestModal";
import { CreateQuestionModal } from "@/components/recruiter/CreateQuestionModal";
import { ProofInspectorModal } from "@/components/recruiter/ProofInspectorModal";

type SidebarSection =
  | "assessments"
  | "library"
  | "facecode"
  | "talent"
  | "sla";

type AssessmentTab = "overview" | "questions" | "candidates" | "proctoring" | "analytics";

interface SlaItem {
  attempt_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_username: string;
  assessment_id: string;
  assessment_title: string;
  total_score: number;
  integrity_score: number;
  recruiter_decision: string;
  hours_remaining: number;
  sla_state: "healthy" | "approaching" | "overdue" | "resolved";
}

interface SlaDashboardData {
  company_name: string;
  responsiveness_score: number;
  avg_response_hours: number;
  counts: { total: number; healthy: number; approaching: number; overdue: number; resolved: number };
  sla_items: SlaItem[];
}

export default function RecruiterConsolePage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();

  const [section, setSection] = useState<SidebarSection>("assessments");
  const [activeTab, setActiveTab] = useState<AssessmentTab>("overview");

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>("");
  const [selectedAssessmentDetail, setSelectedAssessmentDetail] = useState<Assessment | null>(null);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [interviews, setInterviews] = useState<InterviewSummaryItem[]>([]);
  const [shortlist, setShortlist] = useState<ShortlistCandidate[]>([]);
  const [slaData, setSlaData] = useState<SlaDashboardData | null>(null);

  const [qFilterType, setQFilterType] = useState<string>("all");
  const [qSearch, setQSearch] = useState("");
  const [skillFilter, setSkillFilter] = useState("");

  const [showCreateTest, setShowCreateTest] = useState(false);
  const [showCreateQuestion, setShowCreateQuestion] = useState(false);
  const [inspectAttempt, setInspectAttempt] = useState<AssessmentAttempt | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  const loadCoreData = useCallback(async () => {
    try {
      const [aRes, qRes, iRes, sRes, slaRes] = await Promise.all([
        apiFetch<{ assessments: Assessment[] }>("/api/assessments"),
        apiFetch<{ questions: Question[] }>("/api/questions"),
        apiFetch<{ interviews: InterviewSummaryItem[] }>("/api/interviews"),
        apiFetch<{ shortlist: ShortlistCandidate[] }>("/api/talent/shortlist?limit=10"),
        apiFetch<SlaDashboardData>("/api/talent/sla-dashboard"),
      ]);
      setAssessments(aRes.assessments);
      setQuestions(qRes.questions);
      setInterviews(iRes.interviews);
      setShortlist(sRes.shortlist);
      setSlaData(slaRes);
      if (!selectedAssessmentId && aRes.assessments.length > 0) {
        setSelectedAssessmentId(aRes.assessments[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  }, [selectedAssessmentId]);

  useEffect(() => {
    if (user && (user.role === "recruiter" || user.role === "interviewer")) {
      loadCoreData();
    }
  }, [user, loadCoreData]);

  const loadAssessmentWorkspace = useCallback(async (aid: string) => {
    if (!aid) return;
    try {
      const [detailRes, attRes] = await Promise.all([
        apiFetch<Assessment>(`/api/assessments/${aid}`),
        apiFetch<{ assessment: Assessment; attempts: AssessmentAttempt[] }>(
          `/api/assessments/${aid}/attempts`
        ),
      ]);
      setSelectedAssessmentDetail(detailRes);
      setAttempts(attRes.attempts);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (selectedAssessmentId && user) {
      loadAssessmentWorkspace(selectedAssessmentId);
    }
  }, [selectedAssessmentId, user, loadAssessmentWorkspace]);

  const handleScheduleFaceCode = async (
    candidateId: string,
    candidateName: string,
    assessmentId?: string,
    attemptId?: string
  ) => {
    try {
      const created = await apiFetch<InterviewSummaryItem>("/api/interviews", {
        method: "POST",
        body: JSON.stringify({
          candidate_id: candidateId,
          assessment_id: assessmentId || selectedAssessmentId || undefined,
          attempt_id: attemptId,
          title: `FaceCode Round — ${candidateName}`,
        }),
      });
      setInterviews((prev) => [created, ...prev]);
      showToast(`Scheduled FaceCode room ${created.room_code} for ${candidateName}`);
      setInspectAttempt(null);
      loadAssessmentWorkspace(selectedAssessmentId);
      const slaRes = await apiFetch<SlaDashboardData>("/api/talent/sla-dashboard");
      setSlaData(slaRes);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not schedule interview");
    }
  };

  const handleDecision = async (
    attemptId: string,
    decision: "interview_scheduled" | "feedback_sent" | "offer" | "rejected"
  ) => {
    try {
      await apiFetch(`/api/talent/attempts/${attemptId}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, feedback_note: `Updated via Recruiter Console: ${decision}` }),
      });
      showToast(`Decision recorded (${decision.replace("_", " ")}) — SLA timer resolved.`);
      loadAssessmentWorkspace(selectedAssessmentId);
      const slaRes = await apiFetch<SlaDashboardData>("/api/talent/sla-dashboard");
      setSlaData(slaRes);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to update decision");
    }
  };

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (qFilterType !== "all" && q.type !== qFilterType) return false;
      if (
        qSearch &&
        !q.title.toLowerCase().includes(qSearch.toLowerCase()) &&
        !q.skills.some((s) => s.toLowerCase().includes(qSearch.toLowerCase()))
      ) {
        return false;
      }
      return true;
    });
  }, [questions, qFilterType, qSearch]);

  const filteredShortlist = useMemo(() => {
    if (!skillFilter.trim()) return shortlist;
    const term = skillFilter.toLowerCase();
    return shortlist.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        c.verified_skills.some((s) => s.skill.toLowerCase().includes(term))
    );
  }, [shortlist, skillFilter]);

  const analyticsChartData = useMemo(() => {
    return attempts.map((a) => ({
      name: a.candidate_name?.split(" ")[0] || "Candidate",
      Total: a.scores.total,
      Correctness: a.scores.correctness,
      Integrity: a.scores.integrity,
      "AI Collab": a.scores.ai_collab,
    }));
  }, [attempts]);

  const formatSlaBadge = (hrs?: number | null, state?: string) => {
    if (state === "resolved") {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-he-green border border-emerald-200">
          SLA Met
        </span>
      );
    }
    if (hrs === null || hrs === undefined) return <span className="text-he-text-secondary">—</span>;
    if (hrs < 0) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-red-50 text-he-red border border-red-200">
          Overdue {Math.abs(hrs)}h
        </span>
      );
    }
    if (hrs <= 24) {
      return (
        <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-amber-50 text-he-amber border border-amber-200">
          {hrs}h left
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-emerald-50 text-he-green border border-emerald-200">
        {hrs}h left
      </span>
    );
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-he-canvas text-[13px] text-he-text-secondary">
        Loading Recruiter Console...
      </div>
    );
  }

  const sectionLabels: Record<SidebarSection, string> = {
    assessments: "Assessments",
    library: "Question Library",
    facecode: "FaceCode Interviews",
    talent: "Verified Talent Pool",
    sla: "Company SLA & Analytics",
  };

  return (
    <div className="min-h-screen flex bg-he-canvas">
      {/* Fixed 240px HackerEarth Navy Left Sidebar */}
      <aside className="w-[240px] bg-he-navy text-white flex flex-col shrink-0 sticky top-0 h-screen">
        <div className="h-[56px] px-4 flex items-center border-b border-he-navy-dark">
          <EvalEarthLogo dark />
        </div>

        <div className="px-4 py-3 border-b border-he-navy-dark/80">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Organization
          </div>
          <div className="text-[13px] font-semibold text-white mt-0.5">
            {user.company_name || "NexaScale AI"}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-300 font-mono">
            <CheckCircle2 className="w-3.5 h-3.5" />
            SLA Score: {slaData?.responsiveness_score ?? 97.5}%
          </div>
        </div>

        <nav className="p-3 space-y-1 flex-1 text-[13px] font-medium">
          {[
            { id: "assessments", label: "Assessments", icon: Briefcase },
            { id: "library", label: "Question Library", icon: Library },
            { id: "facecode", label: "FaceCode Interviews", icon: Video },
            { id: "talent", label: "Verified Talent Pool", icon: Users },
            { id: "sla", label: "Company SLA & Analytics", icon: BarChart3 },
          ].map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id as SidebarSection)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded text-left transition ${
                  active
                    ? "bg-he-navy-dark text-white border-l-2 border-he-green"
                    : "text-slate-300 hover:bg-he-navy-dark/60 hover:text-white"
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-he-navy-dark text-[11px] text-slate-400">
          EvalEarth Enterprise Suite · Zero-Ghosting Enabled
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* White 56px Top Bar */}
        <header className="h-[56px] bg-white border-b border-he-border px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 text-[13px] text-he-text-secondary">
            <span>Recruiter Portal</span>
            <span>/</span>
            <span className="font-semibold text-he-text-primary">{sectionLabels[section]}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowCreateTest(true)}
              className="px-3.5 h-8 he-btn-primary inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Create Test
            </button>
            <div className="h-5 w-[1px] bg-he-border" />
            <div className="text-[13px] font-medium text-he-text-primary">
              {user.name}
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="px-2.5 h-8 rounded border border-he-border text-[12px] font-medium text-he-text-secondary hover:text-he-text-primary hover:bg-slate-50 inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </header>

        {toast && (
          <div className="mx-6 mt-4 px-4 py-2.5 rounded bg-he-navy text-white text-[13px] flex items-center justify-between shadow-sm">
            <span>{toast}</span>
            <button onClick={() => setToast(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        <main className="p-6 space-y-5 flex-1">
          {section === "assessments" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-[20px] font-bold text-he-text-primary">
                    {selectedAssessmentDetail?.title || "Assessments"}
                  </h1>
                  <p className="text-[13px] text-he-text-secondary mt-0.5">
                    Manage test configuration, candidate submissions, proctoring integrity, and SLA pipelines.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <label className="text-[12px] font-semibold text-he-text-secondary">
                    Active Test:
                  </label>
                  <select
                    value={selectedAssessmentId}
                    onChange={(e) => setSelectedAssessmentId(e.target.value)}
                    className="h-9 px-3 text-[13px] font-medium rounded border border-he-border bg-white focus:outline-none focus:border-he-blue"
                  >
                    {assessments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title} ({a.mode === "ai_sandbox" ? "AI-Native" : "Classic OA"})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border-b border-he-border flex items-center gap-6">
                {(
                  [
                    { id: "overview", label: "Overview" },
                    { id: "questions", label: `Questions (${selectedAssessmentDetail?.questions?.length || 0})` },
                    { id: "candidates", label: `Candidates (${attempts.length})` },
                    { id: "proctoring", label: "Proctoring" },
                    { id: "analytics", label: "Analytics" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`pb-2.5 text-[13px] font-semibold border-b-2 transition ${
                      activeTab === t.id
                        ? "border-he-blue text-he-blue"
                        : "border-transparent text-he-text-secondary hover:text-he-text-primary"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTab === "overview" && selectedAssessmentDetail && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="he-card p-4">
                      <div className="text-[11px] font-semibold uppercase text-he-text-secondary">
                        Assessment Mode
                      </div>
                      <div className="mt-1.5 flex items-center gap-2 text-[15px] font-bold text-he-text-primary">
                        {selectedAssessmentDetail.mode === "ai_sandbox" ? (
                          <>
                            <Sparkles className="w-4 h-4 text-he-green" /> AI-Native Sandbox
                          </>
                        ) : (
                          <>
                            <Shield className="w-4 h-4 text-he-navy" /> Classic Proctored OA
                          </>
                        )}
                      </div>
                      <div className="mt-1 text-[12px] text-he-text-secondary">
                        Duration: {selectedAssessmentDetail.duration_min} mins · Cutoff{" "}
                        {selectedAssessmentDetail.cutoff_score}%
                      </div>
                    </div>

                    <div className="he-card p-4">
                      <div className="text-[11px] font-semibold uppercase text-he-text-secondary">
                        Transparent Salary Range
                      </div>
                      <div className="mt-1.5 text-[18px] font-bold font-mono text-he-green">
                        ${Math.round(selectedAssessmentDetail.salary_min / 1000)}k – $
                        {Math.round(selectedAssessmentDetail.salary_max / 1000)}k
                      </div>
                      <div className="mt-1 text-[12px] text-he-text-secondary">
                        Displayed upfront on every candidate invite
                      </div>
                    </div>

                    <div className="he-card p-4">
                      <div className="text-[11px] font-semibold uppercase text-he-text-secondary">
                        Total Submissions
                      </div>
                      <div className="mt-1.5 text-[20px] font-bold font-mono text-he-text-primary">
                        {attempts.length}
                      </div>
                      <div className="mt-1 text-[12px] text-he-text-secondary">
                        {
                          attempts.filter(
                            (a) => a.scores.total >= selectedAssessmentDetail.cutoff_score
                          ).length
                        }{" "}
                        above {selectedAssessmentDetail.cutoff_score}% cutoff
                      </div>
                    </div>

                    <div className="he-card p-4">
                      <div className="text-[11px] font-semibold uppercase text-he-text-secondary">
                        Company SLA Responsiveness
                      </div>
                      <div className="mt-1.5 text-[20px] font-bold font-mono text-he-blue">
                        {selectedAssessmentDetail.company_responsiveness_score}%
                      </div>
                      <div className="mt-1 text-[12px] text-he-text-secondary">
                        5-Day (120h) Zero-Ghosting Commitment
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="he-card p-5 lg:col-span-2">
                      <h3 className="text-[13px] font-bold uppercase tracking-wide text-he-text-secondary">
                        First 90-Day Engineering Problem Statement
                      </h3>
                      <p className="mt-2 text-[14px] text-he-text-primary leading-relaxed">
                        {selectedAssessmentDetail.problem_statement_90d}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {selectedAssessmentDetail.required_skills.map((s) => (
                          <span
                            key={s}
                            className="px-2.5 py-1 rounded bg-[#F8FAFC] border border-he-border text-[12px] font-medium"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="he-card p-5 space-y-2.5">
                      <h3 className="text-[13px] font-bold uppercase tracking-wide text-he-text-secondary">
                        Proctoring &amp; Integrity Settings
                      </h3>
                      <ul className="text-[12.5px] space-y-1.5">
                        <li>
                          Full-Screen Lock:{" "}
                          <strong>
                            {selectedAssessmentDetail.proctoring_config.fullscreen_lock
                              ? "Enabled"
                              : "Disabled"}
                          </strong>
                        </li>
                        <li>
                          Tab Switch Limit:{" "}
                          <strong className="font-mono">
                            {selectedAssessmentDetail.proctoring_config.tab_switch_limit}
                          </strong>
                        </li>
                        <li>
                          Webcam Snapshots:{" "}
                          <strong>
                            {selectedAssessmentDetail.proctoring_config.webcam_enabled
                              ? "Enabled"
                              : "Disabled"}
                          </strong>
                        </li>
                        <li>
                          Clipboard Guard:{" "}
                          <strong>
                            {selectedAssessmentDetail.proctoring_config.clipboard_guard
                              ? "Blocked"
                              : "Telemetry Logged"}
                          </strong>
                        </li>
                        <li>
                          End-of-Test Surprise Check:{" "}
                          <strong>
                            {selectedAssessmentDetail.proctoring_config.surprise_question_enabled
                              ? "Enabled"
                              : "Off"}
                          </strong>
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "questions" && selectedAssessmentDetail && (
                <div className="he-card overflow-hidden">
                  <table className="w-full he-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Title</th>
                        <th>Type</th>
                        <th>Difficulty</th>
                        <th>Skills</th>
                        <th>Max Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedAssessmentDetail.questions || []).map((q, idx) => (
                        <tr key={q.id}>
                          <td className="font-mono text-he-text-secondary">{idx + 1}</td>
                          <td className="font-semibold">{q.title}</td>
                          <td>
                            <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[11px] uppercase">
                              {q.type}
                            </span>
                          </td>
                          <td className="capitalize">{q.difficulty}</td>
                          <td className="text-[12px] text-he-text-secondary">
                            {q.skills.join(", ")}
                          </td>
                          <td className="font-mono font-semibold">{q.max_score}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === "candidates" && (
                <div className="he-card overflow-x-auto">
                  <table className="w-full he-table">
                    <thead>
                      <tr>
                        <th>Candidate</th>
                        <th>OA Score</th>
                        <th>AI Collab</th>
                        <th>Integrity</th>
                        <th>GitHub Proof</th>
                        <th>120h SLA</th>
                        <th>Decision</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attempts.map((att) => (
                        <tr key={att.id}>
                          <td>
                            <div className="font-semibold text-he-text-primary">
                              {att.candidate_name}
                            </div>
                            <div className="text-[11px] text-he-text-secondary">
                              @{att.github_username || att.candidate_username}
                            </div>
                          </td>
                          <td className="font-mono font-bold text-he-blue">
                            {att.scores.total}%
                          </td>
                          <td className="font-mono">
                            {att.scores.ai_collab > 0 ? `${att.scores.ai_collab}%` : "N/A"}
                          </td>
                          <td
                            className={`font-mono font-semibold ${
                              att.scores.integrity >= 90
                                ? "text-he-green"
                                : att.scores.integrity >= 75
                                ? "text-he-amber"
                                : "text-he-red"
                            }`}
                          >
                            {att.scores.integrity}%
                          </td>
                          <td className="font-mono">{att.github_proof_score ?? "—"}</td>
                          <td>{formatSlaBadge(att.sla_hours_left, att.sla_status)}</td>
                          <td>
                            <select
                              value={att.recruiter_decision}
                              onChange={(e) =>
                                handleDecision(
                                  att.id,
                                  e.target.value as
                                    | "interview_scheduled"
                                    | "feedback_sent"
                                    | "offer"
                                    | "rejected"
                                )
                              }
                              className="h-7 px-2 text-[12px] rounded border border-he-border bg-white"
                            >
                              <option value="pending">Pending</option>
                              <option value="interview_scheduled">Interview Scheduled</option>
                              <option value="feedback_sent">Feedback Sent</option>
                              <option value="offer">Offer</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </td>
                          <td>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setInspectAttempt(att)}
                                className="px-2.5 py-1 rounded border border-he-border text-[12px] font-medium hover:bg-slate-50 inline-flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" /> Inspect
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleScheduleFaceCode(
                                    att.candidate_id,
                                    att.candidate_name || "Candidate",
                                    att.assessment_id,
                                    att.id
                                  )
                                }
                                className="px-2.5 py-1 he-btn-primary text-[12px]"
                              >
                                FaceCode
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === "proctoring" && (
                <div className="space-y-3">
                  {attempts.map((att) => (
                    <div key={att.id} className="he-card p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-semibold text-[14px]">{att.candidate_name}</span>
                          <span className="ml-2 text-[12px] text-he-text-secondary">
                            Tab Switches: {att.telemetry.tab_switches} · Full-Screen Exits:{" "}
                            {att.telemetry.fullscreen_exits} · Blind Pastes:{" "}
                            {att.telemetry.blind_pastes}
                          </span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded font-mono text-[12px] font-bold ${
                            att.scores.integrity >= 90
                              ? "bg-emerald-50 text-he-green"
                              : "bg-amber-50 text-he-amber"
                          }`}
                        >
                          Integrity {att.scores.integrity}%
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {att.proctoring_events.length === 0 ? (
                          <span className="text-[12px] text-he-green inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Zero integrity flags
                          </span>
                        ) : (
                          att.proctoring_events.map((ev, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-1 rounded bg-slate-50 border border-he-border text-[11.5px] inline-flex items-center gap-1"
                            >
                              {ev.severity === "warn" && (
                                <AlertTriangle className="w-3 h-3 text-he-amber" />
                              )}
                              <span className="font-mono font-semibold">{ev.event_type}:</span>
                              {ev.detail}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === "analytics" && (
                <div className="he-card p-5">
                  <h3 className="text-[14px] font-bold text-he-text-primary mb-4">
                    Candidate Performance Breakdown (OA vs Integrity vs AI Collaboration)
                  </h3>
                  <div className="h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyticsChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="Total" fill="#2F5BEA" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="Correctness" fill="#1BA94C" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="Integrity" fill="#2C3454" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="AI Collab" fill="#D97706" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </>
          )}

          {section === "library" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-[20px] font-bold text-he-text-primary">Question Library</h1>
                  <p className="text-[13px] text-he-text-secondary">
                    Coding, SQL, MCQ, and System Design challenges ready for OA &amp; FaceCode.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateQuestion(true)}
                  className="px-4 h-9 he-btn-primary inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Add Custom Question
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-he-text-secondary absolute left-3 top-2.5" />
                  <input
                    value={qSearch}
                    onChange={(e) => setQSearch(e.target.value)}
                    placeholder="Search questions by title or skill..."
                    className="w-full h-9 pl-9 pr-3 text-[13px] rounded border border-he-border bg-white"
                  />
                </div>
                <select
                  value={qFilterType}
                  onChange={(e) => setQFilterType(e.target.value)}
                  className="h-9 px-3 text-[13px] rounded border border-he-border bg-white"
                >
                  <option value="all">All Types</option>
                  <option value="coding">Coding</option>
                  <option value="sql">SQL</option>
                  <option value="mcq">MCQ</option>
                  <option value="subjective">Subjective / System Design</option>
                </select>
              </div>

              <div className="he-card overflow-hidden">
                <table className="w-full he-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Type</th>
                      <th>Difficulty</th>
                      <th>Skills</th>
                      <th>Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredQuestions.map((q) => (
                      <tr key={q.id}>
                        <td className="font-semibold text-he-text-primary">{q.title}</td>
                        <td>
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[11px] uppercase">
                            {q.type}
                          </span>
                        </td>
                        <td className="capitalize">{q.difficulty}</td>
                        <td className="text-[12px] text-he-text-secondary">{q.skills.join(", ")}</td>
                        <td className="font-mono font-semibold">{q.max_score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "facecode" && (
            <div className="space-y-4">
              <div>
                <h1 className="text-[20px] font-bold text-he-text-primary">FaceCode Live Interviews</h1>
                <p className="text-[13px] text-he-text-secondary">
                  Join live technical interview rooms with real-time Monaco IDE, Diagram Board, and private panel chat.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {interviews.map((iv) => (
                  <div key={iv.id} className="he-card p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[12px] font-bold px-2 py-0.5 rounded bg-he-navy text-white">
                          {iv.room_code}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                            iv.status === "live"
                              ? "bg-emerald-50 text-he-green border border-emerald-200"
                              : "bg-blue-50 text-he-blue border border-blue-200"
                          }`}
                        >
                          {iv.status}
                        </span>
                      </div>
                      <h3 className="mt-2.5 text-[15px] font-bold text-he-text-primary">{iv.title}</h3>
                      <p className="text-[12.5px] text-he-text-secondary mt-1">
                        Candidate: <strong>{iv.candidate_name}</strong> · Mode:{" "}
                        <span className="capitalize">{iv.mode}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-he-border">
                      <span className="text-[11.5px] font-mono text-he-text-secondary">
                        {new Date(iv.scheduled_at).toLocaleString()}
                      </span>
                      <a
                        href={`/facecode/${iv.room_code}`}
                        className="px-3.5 h-8 he-btn-primary inline-flex items-center gap-1.5"
                      >
                        Join FaceCode Room <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === "talent" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-[20px] font-bold text-he-text-primary">
                    Verified Talent Pool (Top-10 Reciprocal Shortlist)
                  </h1>
                  <p className="text-[13px] text-he-text-secondary">
                    Pre-verified engineers ranked by weighted Composite Proof Score (GitHub + OA + AI Collab + Skill Match).
                  </p>
                </div>
                <input
                  value={skillFilter}
                  onChange={(e) => setSkillFilter(e.target.value)}
                  placeholder="Filter by skill (e.g. Python, ML, SQL)..."
                  className="h-9 px-3 text-[13px] rounded border border-he-border bg-white w-64"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredShortlist.map((cand, idx) => (
                  <div key={cand.candidate_id} className="he-card p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-he-navy text-white flex items-center justify-center font-bold text-[13px]">
                          {cand.avatar_initials}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono font-bold text-he-blue">
                              #{idx + 1}
                            </span>
                            <h3 className="text-[15px] font-bold text-he-text-primary">
                              {cand.name}
                            </h3>
                          </div>
                          <div className="text-[12px] text-he-text-secondary">
                            {cand.headline} · {cand.location}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] uppercase font-semibold text-he-text-secondary">
                          Composite Proof
                        </div>
                        <div className="text-[20px] font-bold font-mono text-he-green flex items-center justify-end gap-1">
                          <Award className="w-4 h-4" />
                          {cand.composite_proof_score}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center bg-[#F8FAFC] p-2.5 rounded border border-he-border text-[12px]">
                      <div>
                        <div className="text-[10px] uppercase text-he-text-secondary">GitHub</div>
                        <div className="font-mono font-bold">{cand.github_proof_score}</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-he-text-secondary">Best OA</div>
                        <div className="font-mono font-bold">{cand.best_oa_score}%</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-he-text-secondary">AI Collab</div>
                        <div className="font-mono font-bold">
                          {cand.best_ai_collab_score > 0 ? `${cand.best_ai_collab_score}%` : "Classic"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase text-he-text-secondary">Integrity</div>
                        <div className="font-mono font-bold text-he-green">
                          {cand.integrity_score}%
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {cand.verified_skills.slice(0, 4).map((sk) => (
                        <span
                          key={sk.skill}
                          className="px-2 py-0.5 rounded bg-blue-50 text-he-blue border border-blue-200 text-[11px] font-medium"
                        >
                          {sk.skill} · {sk.score}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-he-border">
                      <a
                        href={`/u/${cand.username}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[12px] font-semibold text-he-blue hover:underline inline-flex items-center gap-1"
                      >
                        Verified Portfolio (/u/{cand.username}) <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          handleScheduleFaceCode(
                            cand.candidate_id,
                            cand.name,
                            selectedAssessmentId,
                            cand.latest_attempt_id || undefined
                          )
                        }
                        className="px-3 h-8 he-btn-primary text-[12px]"
                      >
                        Invite to FaceCode
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === "sla" && slaData && (
            <div className="space-y-4">
              <div>
                <h1 className="text-[20px] font-bold text-he-text-primary">
                  Zero-Ghosting 5-Day (120h) SLA Tracker
                </h1>
                <p className="text-[13px] text-he-text-secondary">
                  Every completed OA starts a 120-hour decision clock. Overdue responses reduce your public Responsiveness Score.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                <div className="he-card p-4">
                  <div className="text-[11px] uppercase font-semibold text-he-text-secondary">
                    Public Responsiveness
                  </div>
                  <div className="mt-1 text-[24px] font-bold font-mono text-he-green">
                    {slaData.responsiveness_score}%
                  </div>
                </div>
                <div className="he-card p-4">
                  <div className="text-[11px] uppercase font-semibold text-he-text-secondary">
                    Avg Decision Time
                  </div>
                  <div className="mt-1 text-[24px] font-bold font-mono text-he-blue">
                    {slaData.avg_response_hours}h
                  </div>
                </div>
                <div className="he-card p-4">
                  <div className="text-[11px] uppercase font-semibold text-he-text-secondary">
                    Healthy (&gt;24h)
                  </div>
                  <div className="mt-1 text-[24px] font-bold font-mono text-he-green">
                    {slaData.counts.healthy}
                  </div>
                </div>
                <div className="he-card p-4">
                  <div className="text-[11px] uppercase font-semibold text-he-text-secondary">
                    Approaching (&le;24h)
                  </div>
                  <div className="mt-1 text-[24px] font-bold font-mono text-he-amber">
                    {slaData.counts.approaching}
                  </div>
                </div>
                <div className="he-card p-4">
                  <div className="text-[11px] uppercase font-semibold text-he-text-secondary">
                    Overdue / Resolved
                  </div>
                  <div className="mt-1 text-[24px] font-bold font-mono">
                    <span className="text-he-red">{slaData.counts.overdue}</span> /{" "}
                    <span className="text-he-green">{slaData.counts.resolved}</span>
                  </div>
                </div>
              </div>

              <div className="he-card overflow-x-auto">
                <table className="w-full he-table">
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Assessment</th>
                      <th>OA Score</th>
                      <th>120h Countdown</th>
                      <th>Current Decision</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slaData.sla_items.map((item) => (
                      <tr key={item.attempt_id}>
                        <td className="font-semibold">{item.candidate_name}</td>
                        <td className="text-[12.5px]">{item.assessment_title}</td>
                        <td className="font-mono font-bold text-he-blue">{item.total_score}%</td>
                        <td>
                          <div className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-he-text-secondary" />
                            {formatSlaBadge(item.hours_remaining, item.sla_state)}
                          </div>
                        </td>
                        <td className="capitalize font-medium">
                          {item.recruiter_decision.replace("_", " ")}
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleScheduleFaceCode(
                                  item.candidate_id,
                                  item.candidate_name,
                                  item.assessment_id,
                                  item.attempt_id
                                )
                              }
                              className="px-2.5 py-1 he-btn-primary text-[11.5px]"
                            >
                              Schedule Interview
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDecision(item.attempt_id, "feedback_sent")}
                              className="px-2.5 py-1 rounded border border-he-border text-[11.5px] hover:bg-slate-50"
                            >
                              Send Feedback
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {showCreateTest && (
        <CreateTestModal
          questions={questions}
          onClose={() => setShowCreateTest(false)}
          onCreated={(created) => {
            setAssessments((prev) => [created, ...prev]);
            setSelectedAssessmentId(created.id);
            setShowCreateTest(false);
            showToast(`Published assessment "${created.title}"`);
          }}
        />
      )}

      {showCreateQuestion && (
        <CreateQuestionModal
          onClose={() => setShowCreateQuestion(false)}
          onCreated={(q) => {
            setQuestions((prev) => [q, ...prev]);
            setShowCreateQuestion(false);
            showToast(`Added "${q.title}" to Question Library`);
          }}
        />
      )}

      {inspectAttempt && (
        <ProofInspectorModal
          attempt={inspectAttempt}
          onClose={() => setInspectAttempt(null)}
          onScheduleFaceCode={(att) =>
            handleScheduleFaceCode(
              att.candidate_id,
              att.candidate_name || "Candidate",
              att.assessment_id,
              att.id
            )
          }
        />
      )}
    </div>
  );
}
