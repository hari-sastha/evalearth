"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LogOut,
  Shield,
  Sparkles,
  Clock,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Video,
  Award,
  Play,
  AlertCircle,
} from "lucide-react";
import { EvalEarthLogo } from "@/components/EvalEarthLogo";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import {
  Assessment,
  AssessmentAttempt,
  GitHubAudit,
  InterviewSummaryItem,
  PitchQuota,
} from "@/lib/types";

interface CandidateProfileData {
  id: string;
  github_username: string;
  headline: string;
  composite_proof_score: number;
  github_audit: GitHubAudit;
  verified_skills: { skill: string; score: number; verified_via: string }[];
}

export default function CandidateHubPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [attempts, setAttempts] = useState<AssessmentAttempt[]>([]);
  const [quota, setQuota] = useState<PitchQuota>({ limit: 5, used: 0, remaining: 5, next_reset_hours: 0 });
  const [profile, setProfile] = useState<CandidateProfileData | null>(null);
  const [interviews, setInterviews] = useState<InterviewSummaryItem[]>([]);
  const [ghInput, setGhInput] = useState("");
  const [auditing, setAuditing] = useState(false);
  const [auditMsg, setAuditMsg] = useState<string | null>(null);
  const [pitchNotes, setPitchNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  const loadHub = useCallback(async () => {
    try {
      const [aRes, myRes, profRes, ivRes] = await Promise.all([
        apiFetch<{ assessments: Assessment[] }>("/api/assessments"),
        apiFetch<{ attempts: AssessmentAttempt[]; pitch_quota: PitchQuota }>("/api/attempts/my"),
        apiFetch<{ profile: CandidateProfileData | null; pitch_quota: PitchQuota }>("/api/talent/my-profile"),
        apiFetch<{ interviews: InterviewSummaryItem[] }>("/api/interviews"),
      ]);
      setAssessments(aRes.assessments);
      setAttempts(myRes.attempts);
      setQuota(myRes.pitch_quota);
      setProfile(profRes.profile);
      setInterviews(ivRes.interviews);
      if (profRes.profile?.github_username) {
        setGhInput(profRes.profile.github_username);
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (user) loadHub();
  }, [user, loadHub]);

  const handleGitHubAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ghInput.trim()) return;
    setAuditing(true);
    setAuditMsg(null);
    try {
      const res = await apiFetch<{
        github_username: string;
        github_audit: GitHubAudit;
        composite_proof_score: number;
      }>("/api/talent/github-audit", {
        method: "POST",
        body: JSON.stringify({ github_username: ghInput.trim() }),
      });
      setAuditMsg(
        `Audited @${res.github_username}: GitHub Proof ${res.github_audit.github_proof_score}/100 · Composite Proof ${res.composite_proof_score}/100`
      );
      await loadHub();
    } catch (err: unknown) {
      setAuditMsg(err instanceof Error ? err.message : "Audit failed");
    } finally {
      setAuditing(false);
    }
  };

  const handleLaunchAssessment = (assessmentId: string) => {
    const note = encodeURIComponent(pitchNotes[assessmentId] || "");
    router.push(`/candidate/test/${assessmentId}${note ? `?pitch=${note}` : ""}`);
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-he-canvas text-[13px] text-he-text-secondary">
        Loading Candidate Workspace...
      </div>
    );
  }

  const inProgressIds = new Set(
    attempts.filter((a) => a.status === "in_progress").map((a) => a.assessment_id)
  );

  return (
    <div className="min-h-screen flex flex-col bg-he-canvas">
      {/* 56px HackerEarth Navy Header */}
      <header className="h-[56px] bg-he-navy px-6 flex items-center justify-between text-white sticky top-0 z-20">
        <EvalEarthLogo dark />
        <div className="flex items-center gap-4 text-[13px]">
          <a
            href={`/u/${user.username}`}
            className="px-3 py-1.5 rounded bg-he-navy-dark hover:bg-slate-800 text-emerald-300 font-medium inline-flex items-center gap-1.5 border border-slate-700"
          >
            <Award className="w-3.5 h-3.5" /> My Portfolio (/u/{user.username})
          </a>
          <span className="hidden sm:inline text-slate-200 font-medium">{user.name}</span>
          <button
            type="button"
            onClick={() => {
              logout();
              router.push("/login");
            }}
            className="px-2.5 py-1.5 rounded bg-he-navy-dark hover:bg-slate-800 text-white text-[12px] inline-flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Top Proof-First Status Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Anti-Spam 5-Pitch Weekly Cap Quota Bar */}
          <div className="lg:col-span-7 he-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[14px] font-bold text-he-text-primary">
                  Anti-Spam Weekly Role Pitch Quota
                </h2>
                <p className="text-[12px] text-he-text-secondary mt-0.5">
                  Candidates may pitch at most 5 verified assessments per rolling 7-day window so every submission gets a guaranteed 120h human review.
                </p>
              </div>
              <div className="text-right shrink-0 ml-4">
                <span className="font-mono text-[20px] font-bold text-he-blue">
                  {quota.used} / {quota.limit}
                </span>
                <div className="text-[11px] text-he-text-secondary">
                  {quota.remaining} remaining
                </div>
              </div>
            </div>
            <div className="mt-3">
              <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden border border-he-border">
                <div
                  className={`h-full transition-all ${
                    quota.remaining === 0
                      ? "bg-he-red"
                      : quota.used >= 4
                      ? "bg-he-amber"
                      : "bg-he-green"
                  }`}
                  style={{ width: `${Math.min(100, (quota.used / quota.limit) * 100)}%` }}
                />
              </div>
              {quota.remaining === 0 && (
                <div className="mt-1.5 text-[11.5px] text-he-red font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Weekly cap reached. Next pitch slot opens in ~{quota.next_reset_hours}h (in-progress tests can still be resumed).
                </div>
              )}
            </div>
          </div>

          {/* Composite Proof Score + GitHub Proof Card */}
          <div className="lg:col-span-5 he-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase font-bold text-he-text-secondary">
                  Composite Proof Score
                </div>
                <div className="text-[28px] font-bold font-mono text-he-green leading-tight mt-0.5">
                  {profile?.composite_proof_score ?? "—"}
                  <span className="text-[13px] text-he-text-secondary font-normal"> / 100</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-he-text-secondary">GitHub Proof</div>
                <div className="font-mono text-[16px] font-bold text-he-text-primary">
                  {profile?.github_audit?.github_proof_score ?? 0}
                </div>
              </div>
            </div>
            <form onSubmit={handleGitHubAudit} className="mt-3 flex items-center gap-2">
              <div className="relative flex-1">
                <GitBranch className="w-3.5 h-3.5 text-he-text-secondary absolute left-2.5 top-2.5" />
                <input
                  value={ghInput}
                  onChange={(e) => setGhInput(e.target.value)}
                  placeholder="GitHub username (e.g. aarav-systems)"
                  className="w-full h-8 pl-8 pr-2.5 text-[12.5px] rounded border border-he-border bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={auditing}
                className="px-3 h-8 he-btn-primary text-[12px] shrink-0 disabled:opacity-60"
              >
                {auditing ? "Auditing..." : "Audit GitHub"}
              </button>
            </form>
            {auditMsg && (
              <div className="mt-1.5 text-[11.5px] text-he-green font-medium">{auditMsg}</div>
            )}
          </div>
        </div>

        {/* FaceCode Interview Invites */}
        {interviews.length > 0 && (
          <div className="he-card p-4 border-l-4 border-l-he-green">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-he-green" />
                <h2 className="text-[14px] font-bold text-he-text-primary">
                  Scheduled FaceCode Live Interviews ({interviews.length})
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {interviews.map((iv) => (
                  <a
                    key={iv.id}
                    href={`/facecode/${iv.room_code}`}
                    className="px-3 py-1.5 rounded bg-he-navy text-white text-[12px] font-medium hover:bg-he-navy-dark inline-flex items-center gap-1.5"
                  >
                    <span className="font-mono text-emerald-300">{iv.room_code}</span>
                    <span>{iv.title}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Open Assessments with Transparent Salary, 90-Day Problem & Responsiveness */}
        <div>
          <h1 className="text-[20px] font-bold text-he-text-primary">
            Verified Assessments &amp; AI-Native Sandboxes
          </h1>
          <p className="text-[13px] text-he-text-secondary mt-0.5">
            Every role discloses compensation upfront, a real 90-day problem statement, and live company SLA responsiveness.
          </p>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {assessments.map((ass) => {
              const isResuming = inProgressIds.has(ass.id);
              const blockedByCap = quota.remaining <= 0 && !isResuming;
              return (
                <div key={ass.id} className="he-card p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-semibold text-he-text-secondary">
                          {ass.company_name}
                        </div>
                        <h3 className="text-[16px] font-bold text-he-text-primary mt-0.5">
                          {ass.title}
                        </h3>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                          ass.mode === "ai_sandbox"
                            ? "bg-emerald-50 text-he-green border border-emerald-200"
                            : "bg-slate-100 text-he-navy border border-he-border"
                        }`}
                      >
                        {ass.mode === "ai_sandbox" ? (
                          <>
                            <Sparkles className="w-3 h-3" /> AI-Native Sandbox
                          </>
                        ) : (
                          <>
                            <Shield className="w-3 h-3" /> Classic Proctored OA
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[12px]">
                      <span className="font-mono font-bold text-he-green bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        ${Math.round(ass.salary_min / 1000)}k – $
                        {Math.round(ass.salary_max / 1000)}k {ass.currency}
                      </span>
                      <span className="font-mono text-he-text-secondary">
                        {ass.duration_min} mins · {ass.question_count ?? ass.question_ids.length} questions
                      </span>
                      <span className="inline-flex items-center gap-1 text-he-blue font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {ass.company_responsiveness_score}% SLA Responsiveness
                      </span>
                    </div>

                    <div className="p-3 rounded bg-[#F8FAFC] border border-he-border">
                      <div className="text-[10.5px] font-bold uppercase tracking-wide text-he-text-secondary">
                        First 90-Day Problem Statement
                      </div>
                      <p className="mt-1 text-[12.5px] text-he-text-primary leading-relaxed">
                        {ass.problem_statement_90d}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {ass.required_skills.map((sk) => (
                        <span
                          key={sk}
                          className="px-2 py-0.5 rounded bg-white border border-he-border text-[11px] font-medium"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>

                    {!isResuming && (
                      <input
                        value={pitchNotes[ass.id] || ""}
                        onChange={(e) =>
                          setPitchNotes((prev) => ({ ...prev, [ass.id]: e.target.value }))
                        }
                        placeholder="Optional 1-line pitch note for the hiring team..."
                        className="w-full h-8 px-2.5 text-[12px] rounded border border-he-border bg-white"
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-he-border">
                    <span className="text-[11.5px] text-he-text-secondary">
                      Passing Cutoff: <strong className="font-mono">{ass.cutoff_score}%</strong>
                    </span>
                    <button
                      type="button"
                      disabled={blockedByCap}
                      onClick={() => handleLaunchAssessment(ass.id)}
                      className="px-4 h-9 he-btn-primary inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {isResuming
                        ? "Resume Assessment"
                        : blockedByCap
                        ? "Weekly Pitch Cap Reached"
                        : "Start Assessment"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* My Assessment Submissions & 120h Zero-Ghosting Status */}
        <div className="he-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-he-border flex items-center justify-between bg-[#F8FAFC]">
            <h2 className="text-[14px] font-bold text-he-text-primary">
              My Submissions &amp; Zero-Ghosting 120h SLA Status
            </h2>
            <span className="text-[12px] text-he-text-secondary">
              {attempts.length} total attempts
            </span>
          </div>
          {attempts.length === 0 ? (
            <div className="p-6 text-[13px] text-he-text-secondary">
              No assessments started yet. Launch one above to verify your skills.
            </div>
          ) : (
            <table className="w-full he-table">
              <thead>
                <tr>
                  <th>Assessment</th>
                  <th>Status</th>
                  <th>OA Score</th>
                  <th>AI Collab</th>
                  <th>Integrity</th>
                  <th>Decision / 120h SLA</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((att) => (
                  <tr key={att.id}>
                    <td>
                      <div className="font-semibold">{att.assessment_title}</div>
                      <div className="text-[11px] text-he-text-secondary">{att.company_name}</div>
                    </td>
                    <td className="capitalize font-medium">{att.status.replace("_", " ")}</td>
                    <td className="font-mono font-bold text-he-blue">{att.scores.total}%</td>
                    <td className="font-mono">
                      {att.scores.ai_collab > 0 ? `${att.scores.ai_collab}%` : "Classic"}
                    </td>
                    <td className="font-mono text-he-green font-semibold">
                      {att.scores.integrity}%
                    </td>
                    <td>
                      {att.status === "in_progress" ? (
                        <button
                          type="button"
                          onClick={() => router.push(`/candidate/test/${att.assessment_id}`)}
                          className="text-[12px] font-semibold text-he-blue hover:underline"
                        >
                          Continue Test
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 text-[12px]">
                          <Clock className="w-3.5 h-3.5 text-he-blue" />
                          <span className="capitalize font-semibold">
                            {att.recruiter_decision.replace("_", " ")}
                          </span>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}
