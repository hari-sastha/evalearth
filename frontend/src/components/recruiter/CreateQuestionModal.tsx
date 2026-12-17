"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Question, QuestionDifficulty, QuestionType } from "@/lib/types";

interface Props {
  onClose: () => void;
  onCreated: (q: Question) => void;
}

export function CreateQuestionModal({ onClose, onCreated }: Props) {
  const [title, setTitle] = useState("");
  const [type, setType] = useState<QuestionType>("coding");
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>("medium");
  const [skillsText, setSkillsText] = useState("Python, Algorithms");
  const [markdown, setMarkdown] = useState("");
  const [starterCode, setStarterCode] = useState("import sys\nprint(sys.stdin.read().strip())\n");
  const [sampleInput, setSampleInput] = useState("hello");
  const [sampleOutput, setSampleOutput] = useState("hello");
  const [hiddenInput, setHiddenInput] = useState("evalearth");
  const [hiddenOutput, setHiddenOutput] = useState("evalearth");
  const [sqlSeed, setSqlSeed] = useState("CREATE TABLE items (id INT, name TEXT);\nINSERT INTO items VALUES (1, 'EvalEarth');");
  const [maxScore, setMaxScore] = useState(100);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        title,
        type,
        difficulty,
        skills: skillsText.split(",").map((s) => s.trim()).filter(Boolean),
        problem_markdown: markdown,
        max_score: Number(maxScore),
        constraints: ["Time limit: 2000ms"],
      };
      if (type === "coding") {
        payload.starter_code = { python: starterCode };
        payload.visible_tests = [{ input: sampleInput, expected_output: sampleOutput }];
        payload.hidden_tests = [{ input: hiddenInput, expected_output: hiddenOutput }];
      } else if (type === "sql") {
        payload.sql_seed = sqlSeed;
        payload.starter_code = { sql: "SELECT * FROM items;" };
      } else if (type === "mcq") {
        payload.mcq_options = [
          { id: "a", text: sampleOutput || "Option A (Correct)" },
          { id: "b", text: hiddenOutput || "Option B" },
        ];
        payload.correct_answer = ["a"];
      }
      const q = await apiFetch<Question>("/api/questions", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      onCreated(q);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create question");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-md shadow-he-modal border border-he-border w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="h-[52px] bg-he-navy px-5 flex items-center justify-between text-white rounded-t-md">
          <h2 className="text-[15px] font-semibold">Add Question to Library</h2>
          <button onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="px-3 py-2 rounded bg-red-50 border border-red-200 text-he-red text-[12px]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[12px] font-semibold mb-1">Question Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Idempotent Webhook Dedup Queue"
                className="w-full h-9 px-3 text-[13px] rounded border border-he-border"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">Max Score</label>
              <input
                type="number"
                value={maxScore}
                onChange={(e) => setMaxScore(Number(e.target.value))}
                className="w-full h-9 px-3 text-[13px] font-mono rounded border border-he-border"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-semibold mb-1">Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as QuestionType)}
                className="w-full h-9 px-2.5 text-[13px] rounded border border-he-border bg-white"
              >
                <option value="coding">Coding</option>
                <option value="sql">SQL</option>
                <option value="mcq">MCQ</option>
                <option value="subjective">Subjective / System Design</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
                className="w-full h-9 px-2.5 text-[13px] rounded border border-he-border bg-white"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1">Skills</label>
              <input
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                className="w-full h-9 px-2.5 text-[12.5px] rounded border border-he-border"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1">Problem Statement (Markdown)</label>
            <textarea
              required
              rows={3}
              value={markdown}
              onChange={(e) => setMarkdown(e.target.value)}
              placeholder="### Problem Statement&#10;Describe inputs, outputs, and edge cases..."
              className="w-full p-2.5 text-[12.5px] rounded border border-he-border"
            />
          </div>

          {type === "coding" && (
            <>
              <div>
                <label className="block text-[12px] font-semibold mb-1">Python Starter Code</label>
                <textarea
                  rows={3}
                  value={starterCode}
                  onChange={(e) => setStarterCode(e.target.value)}
                  className="w-full p-2.5 text-[12px] font-mono rounded border border-he-border bg-slate-50"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Visible Input</label>
                  <input
                    value={sampleInput}
                    onChange={(e) => setSampleInput(e.target.value)}
                    className="w-full h-8 px-2 text-[12px] font-mono rounded border border-he-border"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Visible Expected Output</label>
                  <input
                    value={sampleOutput}
                    onChange={(e) => setSampleOutput(e.target.value)}
                    className="w-full h-8 px-2 text-[12px] font-mono rounded border border-he-border"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Hidden Input</label>
                  <input
                    value={hiddenInput}
                    onChange={(e) => setHiddenInput(e.target.value)}
                    className="w-full h-8 px-2 text-[12px] font-mono rounded border border-he-border"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Hidden Expected Output</label>
                  <input
                    value={hiddenOutput}
                    onChange={(e) => setHiddenOutput(e.target.value)}
                    className="w-full h-8 px-2 text-[12px] font-mono rounded border border-he-border"
                  />
                </div>
              </div>
            </>
          )}

          {type === "sql" && (
            <div>
              <label className="block text-[12px] font-semibold mb-1">SQLite Seed DDL &amp; Data</label>
              <textarea
                rows={3}
                value={sqlSeed}
                onChange={(e) => setSqlSeed(e.target.value)}
                className="w-full p-2.5 text-[12px] font-mono rounded border border-he-border bg-slate-50"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-he-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-9 rounded border border-he-border text-[13px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 h-9 he-btn-primary disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Save Question"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
