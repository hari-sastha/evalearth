"use client";

import React, { useState } from "react";
import { X, Shield, Sparkles, DollarSign, CheckSquare } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Assessment, AssessmentMode, Question } from "@/lib/types";

interface Props {
  questions: Question[];
  onClose: () => void;
  onCreated: (assessment: Assessment) => void;
}

export function CreateTestModal({ questions, onClose, onCreated }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<AssessmentMode>("classic_oa");
  const [durationMin, setDurationMin] = useState(60);
  const [cutoffScore, setCutoffScore] = useState(70);
  const [salaryMin, setSalaryMin] = useState(140000);
  const [salaryMax, setSalaryMax] = useState(185000);
  const [problem90d, setProblem90d] = useState("");
  const [skillsText, setSkillsText] = useState("Python, Distributed Systems, SQL");
  const [selectedQIds, setSelectedQIds] = useState<string[]>(
    questions.slice(0, 3).map((q) => q.id)
  );
  const [fullscreenLock, setFullscreenLock] = useState(true);
  const [tabLimit, setTabLimit] = useState(5);
  const [webcamEnabled, setWebcamEnabled] = useState(true);
  const [clipboardGuard, setClipboardGuard] = useState(true);
  const [surpriseEnabled, setSurpriseEnabled] = useState(true);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleQuestion = (qid: string) => {
    setSelectedQIds((prev) =>
      prev.includes(qid) ? prev.filter((id) => id !== qid) : [...prev, qid]
    );
  };

  const handleModeSwitch = (nextMode: AssessmentMode) => {
    setMode(nextMode);
    if (nextMode === "ai_sandbox") {
      setFullscreenLock(false);
      setClipboardGuard(false);
      setTabLimit(10);
    } else {
      setFullscreenLock(true);
      setClipboardGuard(true);
      setTabLimit(5);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (selectedQIds.length === 0) {
      setError("Select at least one question from the Question Library.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiFetch<Assessment>("/api/assessments", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          mode,
          duration_min: Number(durationMin),
          salary_min: Number(salaryMin),
          salary_max: Number(salaryMax),
          problem_statement_90d: problem90d,
          question_ids: selectedQIds,
          cutoff_score: Number(cutoffScore),
          shuffle_questions: shuffleQuestions,
          required_skills: skillsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          proctoring_config: {
            fullscreen_lock: fullscreenLock,
            tab_switch_limit: Number(tabLimit),
            webcam_enabled: webcamEnabled,
            clipboard_guard: clipboardGuard,
            surprise_question_enabled: surpriseEnabled,
          },
        }),
      });
      onCreated(created);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create assessment");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-he-modal border border-he-border w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="h-[52px] bg-he-navy px-5 flex items-center justify-between text-white rounded-t-md shrink-0">
          <h2 className="text-[15px] font-semibold">Create New EvalEarth Assessment</h2>
          <button onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-5">
          {error && (
            <div className="px-3.5 py-2.5 rounded bg-red-50 border border-red-200 text-he-red text-[12px] font-medium">
              {error}
            </div>
          )}

          {/* Mode Selector */}
          <div>
            <label className="block text-[12px] font-bold uppercase tracking-wide text-he-text-secondary mb-2">
              Assessment Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleModeSwitch("classic_oa")}
                className={`p-3 rounded border text-left transition ${
                  mode === "classic_oa"
                    ? "border-he-blue bg-blue-50/50"
                    : "border-he-border hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-2 text-[13px] font-bold text-he-text-primary">
                  <Shield className="w-4 h-4 text-he-navy" />
                  Classic Proctored OA
                </div>
                <p className="text-[11px] text-he-text-secondary mt-1">
                  Strict anti-AI mode: full-screen lock, copy/paste disabled, tab-switch auto-submit.
                </p>
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch("ai_sandbox")}
                className={`p-3 rounded border text-left transition ${
                  mode === "ai_sandbox"
                    ? "border-he-blue bg-blue-50/50"
                    : "border-he-border hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-2 text-[13px] font-bold text-he-text-primary">
                  <Sparkles className="w-4 h-4 text-he-green" />
                  AI-Native Work Sandbox
                </div>
                <p className="text-[11px] text-he-text-secondary mt-1">
                  Built-in Ollama Copilot enabled + AI-Collaboration telemetry &amp; verification scoring.
                </p>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-[12px] font-semibold mb-1">Test Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior Platform & Streaming Systems OA"
                className="w-full h-9 px-3 text-[13px] rounded border border-he-border focus:outline-none focus:border-he-blue"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[12px] font-semibold mb-1">Duration (m)</label>
                <input
                  type="number"
                  min={15}
                  max={180}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value))}
                  className="w-full h-9 px-2.5 text-[13px] font-mono rounded border border-he-border"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold mb-1">Cutoff (%)</label>
                <input
                  type="number"
                  min={30}
                  max={100}
                  value={cutoffScore}
                  onChange={(e) => setCutoffScore(Number(e.target.value))}
                  className="w-full h-9 px-2.5 text-[13px] font-mono rounded border border-he-border"
                />
              </div>
            </div>
          </div>

          {/* Mandatory Transparent Compensation & 90-Day Problem */}
          <div className="p-3.5 rounded bg-[#F8FAFC] border border-he-border space-y-3">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-he-text-primary">
              <DollarSign className="w-3.5 h-3.5 text-he-green" />
              Proof-First Transparency Requirements (Mandatory)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-he-text-secondary mb-1">
                  Salary Min (USD)
                </label>
                <input
                  type="number"
                  required
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(Number(e.target.value))}
                  className="w-full h-8 px-2.5 text-[13px] font-mono rounded border border-he-border bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-he-text-secondary mb-1">
                  Salary Max (USD)
                </label>
                <input
                  type="number"
                  required
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(Number(e.target.value))}
                  className="w-full h-8 px-2.5 text-[13px] font-mono rounded border border-he-border bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-he-text-secondary mb-1">
                  Required Skills
                </label>
                <input
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  className="w-full h-8 px-2.5 text-[12px] rounded border border-he-border bg-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-he-text-secondary mb-1">
                First 90-Day Engineering Problem Statement
              </label>
              <textarea
                required
                rows={2}
                value={problem90d}
                onChange={(e) => setProblem90d(e.target.value)}
                placeholder="Describe the real system or product bottleneck this engineer will solve in their first 90 days..."
                className="w-full p-2.5 text-[12.5px] rounded border border-he-border bg-white focus:outline-none focus:border-he-blue"
              />
            </div>
          </div>

          {/* Question Library Picker */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] font-semibold text-he-text-primary flex items-center gap-1.5">
                <CheckSquare className="w-3.5 h-3.5 text-he-blue" />
                Select Questions ({selectedQIds.length} selected)
              </label>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-he-text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                />
                Shuffle question order per candidate
              </label>
            </div>
            <div className="max-h-44 overflow-y-auto border border-he-border rounded divide-y divide-he-border">
              {questions.map((q) => {
                const checked = selectedQIds.includes(q.id);
                return (
                  <label
                    key={q.id}
                    className={`flex items-center justify-between px-3 py-2 text-[12.5px] cursor-pointer hover:bg-slate-50 ${
                      checked ? "bg-blue-50/40" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleQuestion(q.id)}
                      />
                      <span className="font-medium text-he-text-primary">{q.title}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono uppercase">
                        {q.type}
                      </span>
                      <span className="text-he-text-secondary capitalize">{q.difficulty}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Proctoring Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1 text-[12px]">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={fullscreenLock}
                onChange={(e) => setFullscreenLock(e.target.checked)}
              />
              Full-Screen Lock
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={webcamEnabled}
                onChange={(e) => setWebcamEnabled(e.target.checked)}
              />
              Webcam Audit
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={clipboardGuard}
                onChange={(e) => setClipboardGuard(e.target.checked)}
              />
              Block Paste
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={surpriseEnabled}
                onChange={(e) => setSurpriseEnabled(e.target.checked)}
              />
              Surprise Check
            </label>
            <div className="flex items-center gap-1.5">
              <span>Tab Limit:</span>
              <input
                type="number"
                min={1}
                max={20}
                value={tabLimit}
                onChange={(e) => setTabLimit(Number(e.target.value))}
                className="w-12 h-7 px-1.5 rounded border border-he-border font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-he-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-9 rounded border border-he-border text-[13px] font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 h-9 he-btn-primary disabled:opacity-60"
            >
              {submitting ? "Publishing..." : "Publish Assessment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
