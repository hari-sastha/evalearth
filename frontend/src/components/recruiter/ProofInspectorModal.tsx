"use client";

import React from "react";
import { X, ShieldCheck, Sparkles, AlertTriangle, CheckCircle2, Code2 } from "lucide-react";
import { AssessmentAttempt } from "@/lib/types";

interface Props {
  attempt: AssessmentAttempt;
  onClose: () => void;
  onScheduleFaceCode: (attempt: AssessmentAttempt) => void;
}

export function ProofInspectorModal({ attempt, onClose, onScheduleFaceCode }: Props) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-he-modal border border-he-border w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="h-[54px] bg-he-navy px-5 flex items-center justify-between text-white rounded-t-md shrink-0">
          <div>
            <h2 className="text-[15px] font-semibold">
              Proof &amp; Telemetry Inspector — {attempt.candidate_name}
            </h2>
            <p className="text-[11px] text-slate-300">
              GitHub: @{attempt.github_username || "unlinked"} · Composite Proof{" "}
              {attempt.composite_proof_score ?? "—"} · Integrity {attempt.scores.integrity}%
            </p>
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 bg-he-canvas">
          {/* Score Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: "Total OA", val: `${attempt.scores.total}%`, color: "text-he-blue" },
              { label: "Correctness", val: `${attempt.scores.correctness}%`, color: "text-he-green" },
              { label: "Code Quality", val: `${attempt.scores.code_quality}%`, color: "text-he-text-primary" },
              {
                label: "AI Collab",
                val: attempt.scores.ai_collab > 0 ? `${attempt.scores.ai_collab}%` : "Classic OA",
                color: "text-he-blue",
              },
              {
                label: "Integrity",
                val: `${attempt.scores.integrity}%`,
                color: attempt.scores.integrity >= 85 ? "text-he-green" : "text-he-amber",
              },
            ].map((m) => (
              <div key={m.label} className="he-card p-3">
                <div className="text-[11px] text-he-text-secondary uppercase font-semibold">
                  {m.label}
                </div>
                <div className={`mt-1 text-[20px] font-bold font-mono ${m.color}`}>{m.val}</div>
              </div>
            ))}
          </div>

          {/* Pitch Note */}
          {attempt.pitch_note && (
            <div className="he-card p-4 border-l-4 border-l-he-blue">
              <div className="text-[11px] font-bold uppercase tracking-wide text-he-blue">
                Candidate Role Pitch
              </div>
              <p className="mt-1 text-[13px] text-he-text-primary">{attempt.pitch_note}</p>
            </div>
          )}

          {/* Surprise Question Verification */}
          {attempt.surprise_prompt && (
            <div className="he-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-he-text-primary">
                  <ShieldCheck className="w-4 h-4 text-he-green" />
                  End-of-Test Surprise Verification Check
                </span>
                {attempt.surprise_evaluation?.verdict && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-he-green border border-emerald-200">
                    {attempt.surprise_evaluation.verdict} ({attempt.surprise_evaluation.score ?? 0}/100)
                  </span>
                )}
              </div>
              <div className="text-[12.5px] font-medium text-he-text-secondary">
                Prompt: {attempt.surprise_prompt}
              </div>
              <div className="p-3 rounded bg-slate-50 border border-he-border text-[13px] text-he-text-primary">
                {attempt.surprise_answer || "No response submitted."}
              </div>
              {attempt.surprise_evaluation?.notes && (
                <div className="text-[12px] text-he-text-secondary">
                  AI Note: {attempt.surprise_evaluation.notes}
                </div>
              )}
            </div>
          )}

          {/* AI Copilot Telemetry */}
          {(attempt.telemetry.prompts_count > 0 || attempt.ai_chat_logs.length > 0) && (
            <div className="he-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-he-text-primary">
                  <Sparkles className="w-4 h-4 text-he-blue" />
                  AI-Native Collaboration Telemetry
                </span>
                <div className="flex items-center gap-3 text-[12px] font-mono">
                  <span>Prompts: {attempt.telemetry.prompts_count}</span>
                  <span>Test Runs After AI: {attempt.telemetry.test_runs_after_ai}</span>
                  <span className={attempt.telemetry.blind_pastes > 0 ? "text-he-red" : "text-he-green"}>
                    Blind Pastes: {attempt.telemetry.blind_pastes}
                  </span>
                </div>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-2">
                {attempt.ai_chat_logs.map((log, i) => (
                  <div
                    key={i}
                    className={`p-2.5 rounded text-[12px] border ${
                      log.role === "candidate"
                        ? "bg-blue-50/50 border-blue-200"
                        : "bg-white border-he-border"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-he-text-secondary mb-1">
                      <span className="uppercase">{log.role}</span>
                      {log.role === "copilot" && (
                        <span className={log.verified_with_test ? "text-he-green" : "text-he-amber"}>
                          {log.verified_with_test ? "Verified with Test Run" : "Unverified"}
                        </span>
                      )}
                    </div>
                    <div>{log.content}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Submitted Answers */}
          <div className="he-card p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-he-text-primary">
              <Code2 className="w-4 h-4 text-he-navy" />
              Submitted Solutions ({attempt.answers.length})
            </div>
            {attempt.answers.length === 0 ? (
              <p className="text-[12.5px] text-he-text-secondary">
                No per-question code snapshots recorded on this seeded summary attempt.
              </p>
            ) : (
              attempt.answers.map((ans, idx) => (
                <div key={idx} className="border border-he-border rounded overflow-hidden">
                  <div className="px-3 py-2 bg-[#F8FAFC] border-b border-he-border flex items-center justify-between text-[12px]">
                    <span className="font-mono font-semibold">
                      {ans.question_id} ({ans.question_type} / {ans.language})
                    </span>
                    <span className="font-mono text-he-green font-semibold">
                      Score: {ans.score} · Visible {ans.passed_visible}/{ans.total_visible} · Hidden{" "}
                      {ans.passed_hidden}/{ans.total_hidden}
                    </span>
                  </div>
                  <pre className="p-3 bg-[#1E222D] text-slate-100 font-mono text-[12px] overflow-x-auto">
                    {ans.code_or_text || JSON.stringify(ans.selected_options)}
                  </pre>
                </div>
              ))
            )}
          </div>

          {/* Proctoring Timeline */}
          <div className="he-card p-4 space-y-2">
            <div className="text-[12px] font-bold uppercase tracking-wide text-he-text-primary">
              Proctoring Audit Timeline ({attempt.proctoring_events.length} events)
            </div>
            {attempt.proctoring_events.length === 0 ? (
              <div className="flex items-center gap-1.5 text-[12.5px] text-he-green">
                <CheckCircle2 className="w-4 h-4" /> Clean session — zero integrity warnings logged.
              </div>
            ) : (
              <div className="space-y-1.5">
                {attempt.proctoring_events.map((ev, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-[12px] px-3 py-2 rounded bg-slate-50 border border-he-border"
                  >
                    <div className="flex items-center gap-2">
                      {ev.severity === "info" ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-he-green" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-he-amber" />
                      )}
                      <span className="font-mono font-semibold">{ev.event_type}</span>
                      <span className="text-he-text-secondary">{ev.detail}</span>
                    </div>
                    <span className="text-[11px] font-mono text-he-text-secondary">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 bg-white border-t border-he-border flex items-center justify-between rounded-b-md">
          <a
            href={`/u/${attempt.candidate_username}`}
            target="_blank"
            rel="noreferrer"
            className="text-[12.5px] font-semibold text-he-blue hover:underline"
          >
            Open Public Portfolio (/u/{attempt.candidate_username})
          </a>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 h-9 rounded border border-he-border text-[13px] font-medium"
            >
              Close
            </button>
            <button
              onClick={() => onScheduleFaceCode(attempt)}
              className="px-4 h-9 he-btn-primary"
            >
              Schedule FaceCode Interview
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
