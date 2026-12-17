"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Maximize2,
  Moon,
  Play,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Upload,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import { Assessment, AssessmentAttempt, Question } from "@/lib/types";
import { MarkdownBlock } from "@/components/MarkdownBlock";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

interface CodingRunResult {
  mode: string;
  passed: number;
  total: number;
  total_execution_ms: number;
  results: {
    case_index: number;
    input: string;
    expected_output: string | null;
    actual_output: string;
    stderr: string;
    passed: boolean;
    execution_ms: number;
    simulated?: boolean;
  }[];
}

interface SqlRunResult {
  passed: boolean;
  columns: string[];
  rows: Record<string, unknown>[];
  error?: string | null;
  execution_ms: number;
}

export default function CandidateOaWorkspacePage() {
  const params = useParams<{ assessmentId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [stage, setStage] = useState<"preflight" | "active" | "surprise" | "completed">("preflight");
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attempt, setAttempt] = useState<AssessmentAttempt | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Preflight checks
  const [camReady, setCamReady] = useState<"checking" | "live" | "simulated">("checking");
  const [idPreviewName, setIdPreviewName] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const floatingVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Active workspace state
  const [currentIdx, setCurrentIdx] = useState(0);
  const [paletteCollapsed, setPaletteCollapsed] = useState(false);
  const [leftPanePct, setLeftPanePct] = useState(44);
  const draggingSplit = useRef(false);
  const [ideTheme, setIdeTheme] = useState<"vs-dark" | "light">("vs-dark");
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [copilotOpen, setCopilotOpen] = useState(false);

  // Per-question editor buffers
  const [langs, setLangs] = useState<Record<string, string>>({});
  const [buffers, setBuffers] = useState<Record<string, string>>({});
  const [mcqSelections, setMcqSelections] = useState<Record<string, string[]>>({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(new Set());
  const [attemptedIds, setAttemptedIds] = useState<Set<string>>(new Set());

  // Execution & Console
  const [useCustomInput, setUseCustomInput] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [running, setRunning] = useState(false);
  const [submittingQ, setSubmittingQ] = useState(false);
  const [codingOutput, setCodingOutput] = useState<CodingRunResult | null>(null);
  const [sqlOutput, setSqlOutput] = useState<SqlRunResult | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Timer & Proctoring
  const [secondsLeft, setSecondsLeft] = useState(3600);
  const [tabWarnings, setTabWarnings] = useState(0);
  const [proctorBanner, setProctorBanner] = useState<string | null>(null);

  // AI Copilot
  const [copilotMessages, setCopilotMessages] = useState<
    { role: "candidate" | "copilot"; content: string; provider?: string; tip?: string }[]
  >([]);
  const [copilotInput, setCopilotInput] = useState("");
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [aiCollabScore, setAiCollabScore] = useState<number>(80);

  // Surprise Question
  const [surprisePrompt, setSurprisePrompt] = useState("");
  const [surpriseAnswer, setSurpriseAnswer] = useState("");
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user || !params.assessmentId) return;
    apiFetch<Assessment>(`/api/assessments/${params.assessmentId}`)
      .then((ass) => {
        setAssessment(ass);
        setQuestions(ass.questions || []);
        setSecondsLeft((ass.duration_min || 60) * 60);
        setCopilotOpen(ass.mode === "ai_sandbox");

        const initBuffers: Record<string, string> = {};
        const initLangs: Record<string, string> = {};
        (ass.questions || []).forEach((q) => {
          if (q.type === "coding") {
            initLangs[q.id] = "python";
            initBuffers[q.id] = q.starter_code?.python || "";
          } else if (q.type === "sql") {
            initLangs[q.id] = "sql";
            initBuffers[q.id] = q.starter_code?.sql || "SELECT ";
          } else {
            initLangs[q.id] = "text";
            initBuffers[q.id] = q.starter_code?.text || "";
          }
        });
        setBuffers(initBuffers);
        setLangs(initLangs);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load assessment"));
  }, [user, params.assessmentId]);

  // Camera check in preflight
  useEffect(() => {
    let active = true;
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then((stream) => {
          if (!active) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          if (videoRef.current) videoRef.current.srcObject = stream;
          setCamReady("live");
        })
        .catch(() => {
          if (active) setCamReady("simulated");
        });
    } else {
      setCamReady("simulated");
    }
    return () => {
      active = false;
    };
  }, []);

  // Bind stream to floating thumbnail when workspace starts
  useEffect(() => {
    if (stage === "active" && floatingVideoRef.current && streamRef.current) {
      floatingVideoRef.current.srcObject = streamRef.current;
    }
    return () => {
      if (stage === "completed" && streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [stage]);

  // Countdown timer
  useEffect(() => {
    if (stage !== "active") return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [stage]);

  const sendProctorEvent = useCallback(
    async (
      event_type:
        | "fullscreen_exit"
        | "tab_switch"
        | "window_blur"
        | "paste_blocked"
        | "paste_logged"
        | "copy_blocked"
        | "webcam_snapshot"
        | "id_verified",
      severity: "info" | "warn" | "critical",
      detail: string,
      paste_chars = 0
    ) => {
      if (!attempt) return;
      try {
        const res = await apiFetch<{
          auto_submitted: boolean;
          tab_switches: number;
          tab_switch_limit: number;
        }>(`/api/attempts/${attempt.id}/proctor-event`, {
          method: "POST",
          body: JSON.stringify({ event_type, severity, detail, paste_chars }),
        });
        setTabWarnings(res.tab_switches);
        if (res.auto_submitted) {
          setProctorBanner("Maximum tab switches reached. Assessment auto-submitted.");
          setStage("completed");
        }
      } catch {
        // ignore network hiccup on proctor telemetry
      }
    },
    [attempt]
  );

  // Tab switch & Fullscreen exit proctoring monitors
  useEffect(() => {
    if (stage !== "active" || !assessment || !attempt) return;
    const limit = assessment.proctoring_config.tab_switch_limit || 5;

    const onVisibility = () => {
      if (document.hidden) {
        const nextWarn = tabWarnings + 1;
        setProctorBanner(`Warning ${nextWarn} of ${limit}: Tab switch detected!`);
        sendProctorEvent("tab_switch", "warn", `Visibility hidden (${nextWarn}/${limit})`);
      }
    };
    const onFullscreen = () => {
      if (assessment.proctoring_config.fullscreen_lock && !document.fullscreenElement) {
        setProctorBanner("Full-screen exited! Re-enter full-screen to avoid integrity penalties.");
        sendProctorEvent("fullscreen_exit", "warn", "Candidate exited fullscreen mode");
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [stage, assessment, attempt, tabWarnings, sendProctorEvent]);

  // Split pane mouse drag
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingSplit.current) return;
      const pct = Math.min(68, Math.max(25, (e.clientX / window.innerWidth) * 100));
      setLeftPanePct(pct);
    };
    const onUp = () => {
      draggingSplit.current = false;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const handleStartTest = async () => {
    if (!assessment) return;
    setError(null);
    try {
      if (
        assessment.proctoring_config.fullscreen_lock &&
        document.documentElement.requestFullscreen
      ) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
      const pitch = searchParams.get("pitch") || "";
      const res = await apiFetch<{ attempt: AssessmentAttempt; resumed: boolean }>(
        "/api/attempts/start",
        {
          method: "POST",
          body: JSON.stringify({ assessment_id: assessment.id, pitch_note: pitch }),
        }
      );
      setAttempt(res.attempt);
      if (res.attempt.answers?.length) {
        const solved = new Set(res.attempt.answers.map((a) => a.question_id));
        setAttemptedIds(solved);
        setBuffers((prev) => {
          const next = { ...prev };
          res.attempt.answers.forEach((a) => {
            if (a.code_or_text) next[a.question_id] = a.code_or_text;
          });
          return next;
        });
      }
      setStage("active");
      await apiFetch(`/api/attempts/${res.attempt.id}/proctor-event`, {
        method: "POST",
        body: JSON.stringify({
          event_type: "id_verified",
          severity: "info",
          detail: `Preflight camera=${camReady}, id=${idPreviewName || "skipped"}`,
        }),
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not start assessment");
    }
  };

  const currentQuestion = questions[currentIdx];

  const handleLanguageChange = (qid: string, nextLang: string) => {
    setLangs((prev) => ({ ...prev, [qid]: nextLang }));
    const starter = currentQuestion?.starter_code?.[nextLang];
    if (starter !== undefined && !buffers[qid]?.trim()) {
      setBuffers((prev) => ({ ...prev, [qid]: starter }));
    } else if (starter !== undefined) {
      setBuffers((prev) => ({ ...prev, [qid]: starter }));
    }
  };

  const handleCompileAndTest = async () => {
    if (!attempt || !currentQuestion) return;
    setRunning(true);
    setCodingOutput(null);
    setSqlOutput(null);
    setConsoleOpen(true);
    try {
      if (currentQuestion.type === "coding") {
        const res = await apiFetch<CodingRunResult>(`/api/attempts/${attempt.id}/run`, {
          method: "POST",
          body: JSON.stringify({
            question_id: currentQuestion.id,
            language: langs[currentQuestion.id] || "python",
            code: buffers[currentQuestion.id] || "",
            custom_input: useCustomInput ? customInput : null,
          }),
        });
        setCodingOutput(res);
      } else if (currentQuestion.type === "sql") {
        const res = await apiFetch<SqlRunResult>(`/api/attempts/${attempt.id}/run`, {
          method: "POST",
          body: JSON.stringify({
            question_id: currentQuestion.id,
            language: "sql",
            code: buffers[currentQuestion.id] || "",
          }),
        });
        setSqlOutput(res);
      }
    } catch (err: unknown) {
      setStatusBanner(err instanceof Error ? err.message : "Execution failed");
    } finally {
      setRunning(false);
    }
  };

  const handleSubmitQuestion = async () => {
    if (!attempt || !currentQuestion) return;
    setSubmittingQ(true);
    setStatusBanner(null);
    try {
      const res = await apiFetch<{
        answer: { score: number; passed_visible: number; total_visible: number; passed_hidden: number; total_hidden: number };
        scores: AssessmentAttempt["scores"];
      }>(`/api/attempts/${attempt.id}/submit-question`, {
        method: "POST",
        body: JSON.stringify({
          question_id: currentQuestion.id,
          language: langs[currentQuestion.id] || "python",
          code_or_text: buffers[currentQuestion.id] || "",
          selected_options: mcqSelections[currentQuestion.id] || [],
          flagged: flaggedIds.has(currentQuestion.id),
        }),
      });
      setAttemptedIds((prev) => new Set(prev).add(currentQuestion.id));
      if (res.scores.ai_collab > 0) setAiCollabScore(res.scores.ai_collab);
      setStatusBanner(
        `Saved "${currentQuestion.title}" — Score: ${res.answer.score} (Visible ${res.answer.passed_visible}/${res.answer.total_visible}, Hidden ${res.answer.passed_hidden}/${res.answer.total_hidden})`
      );
    } catch (err: unknown) {
      setStatusBanner(err instanceof Error ? err.message : "Submit failed");
    } finally {
      setSubmittingQ(false);
    }
  };

  const handleAskCopilot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attempt || !currentQuestion || !copilotInput.trim()) return;
    const promptText = copilotInput.trim();
    setCopilotInput("");
    setCopilotMessages((prev) => [...prev, { role: "candidate", content: promptText }]);
    setCopilotLoading(true);
    try {
      const res = await apiFetch<{
        reply: string;
        provider: string;
        verification_tip: string;
        ai_collab_score: number;
      }>(`/api/attempts/${attempt.id}/ai-copilot`, {
        method: "POST",
        body: JSON.stringify({
          question_id: currentQuestion.id,
          language: langs[currentQuestion.id] || "python",
          current_code: buffers[currentQuestion.id] || "",
          prompt: promptText,
        }),
      });
      setAiCollabScore(res.ai_collab_score);
      setCopilotMessages((prev) => [
        ...prev,
        {
          role: "copilot",
          content: res.reply,
          provider: res.provider,
          tip: res.verification_tip,
        },
      ]);
    } catch (err: unknown) {
      setCopilotMessages((prev) => [
        ...prev,
        {
          role: "copilot",
          content: err instanceof Error ? err.message : "Copilot unavailable",
        },
      ]);
    } finally {
      setCopilotLoading(false);
    }
  };

  const handleFinishTest = async () => {
    if (!attempt || !assessment) return;
    setFinishing(true);
    const spent = Math.max(10, assessment.duration_min * 60 - secondsLeft);
    try {
      const res = await apiFetch<{
        requires_surprise_question: boolean;
        surprise_prompt?: string;
        attempt?: AssessmentAttempt;
      }>(`/api/attempts/${attempt.id}/finish`, {
        method: "POST",
        body: JSON.stringify({ time_spent_sec: spent }),
      });
      if (res.requires_surprise_question && res.surprise_prompt) {
        setSurprisePrompt(res.surprise_prompt);
        setStage("surprise");
      } else if (res.attempt) {
        setAttempt(res.attempt);
        setStage("completed");
      }
    } catch (err: unknown) {
      setStatusBanner(err instanceof Error ? err.message : "Could not finish test");
    } finally {
      setFinishing(false);
    }
  };

  const handleSubmitSurprise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attempt || !assessment) return;
    setFinishing(true);
    const spent = Math.max(10, assessment.duration_min * 60 - secondsLeft);
    try {
      const res = await apiFetch<{ attempt: AssessmentAttempt }>(
        `/api/attempts/${attempt.id}/surprise-answer`,
        {
          method: "POST",
          body: JSON.stringify({ answer: surpriseAnswer, time_spent_sec: spent }),
        }
      );
      setAttempt(res.attempt);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      setStage("completed");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not submit surprise verification");
    } finally {
      setFinishing(false);
    }
  };

  const formattedClock = useMemo(() => {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, [secondsLeft]);

  if (authLoading || !user || (!assessment && !error)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-he-canvas text-[13px] text-he-text-secondary">
        Preparing EvalEarth Assessment Environment...
      </div>
    );
  }

  // =========================================================================
  // STAGE 1: PRE-TEST SYSTEM & IDENTITY CHECK
  // =========================================================================
  if (stage === "preflight" && assessment) {
    return (
      <div className="min-h-screen bg-he-canvas flex flex-col">
        <header className="h-[52px] bg-he-navy px-6 flex items-center justify-between text-white">
          <div className="font-semibold text-[14px]">
            EvalEarth System &amp; Identity Check — {assessment.title}
          </div>
          <button
            type="button"
            onClick={() => router.push("/candidate")}
            className="text-[12px] text-slate-300 hover:text-white"
          >
            Back to Hub
          </button>
        </header>

        <main className="max-w-4xl w-full mx-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-7 he-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded text-[11px] font-bold uppercase bg-he-navy text-white">
                {assessment.mode === "ai_sandbox" ? "AI-Native Sandbox" : "Classic Proctored OA"}
              </span>
              <span className="font-mono text-[13px] font-bold text-he-green">
                ${Math.round(assessment.salary_min / 1000)}k – $
                {Math.round(assessment.salary_max / 1000)}k {assessment.currency}
              </span>
            </div>

            <h1 className="text-[20px] font-bold text-he-text-primary">{assessment.title}</h1>
            <p className="text-[13px] text-he-text-secondary leading-relaxed">
              {assessment.description}
            </p>

            <div className="p-3.5 rounded bg-[#F8FAFC] border border-he-border space-y-2 text-[12.5px]">
              <div className="font-bold text-he-text-primary">Environment &amp; Proctoring Rules:</div>
              <ul className="space-y-1 text-he-text-secondary">
                <li>• Duration: {assessment.duration_min} minutes ({questions.length} questions)</li>
                <li>
                  • Full-Screen Lock:{" "}
                  {assessment.proctoring_config.fullscreen_lock ? "Required" : "Optional"}
                </li>
                <li>
                  • Tab Switch Threshold: {assessment.proctoring_config.tab_switch_limit} warnings
                </li>
                <li>
                  • Clipboard:{" "}
                  {assessment.mode === "classic_oa"
                    ? "Copy/Paste disabled (strict mode)"
                    : "AI Copilot enabled + paste telemetry tracked"}
                </li>
                <li>
                  • Surprise Complexity Probe:{" "}
                  {assessment.proctoring_config.surprise_question_enabled ? "Enabled at finish" : "Off"}
                </li>
              </ul>
            </div>

            {error && (
              <div className="p-3 rounded bg-red-50 border border-red-200 text-he-red text-[12.5px] font-medium">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleStartTest}
              className="w-full h-10 he-btn-primary inline-flex items-center justify-center gap-2"
            >
              <Maximize2 className="w-4 h-4" />
              Enter Full-Screen &amp; Start Assessment
            </button>
          </div>

          <div className="md:col-span-5 he-card p-5 space-y-4">
            <h2 className="text-[14px] font-bold text-he-text-primary flex items-center gap-2">
              <Camera className="w-4 h-4 text-he-blue" /> Webcam &amp; ID Snapshot
            </h2>
            <div className="aspect-video rounded bg-slate-900 overflow-hidden flex items-center justify-center relative border border-he-border">
              {camReady === "live" ? (
                <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
              ) : (
                <div className="text-center px-4 text-slate-300 text-[12px]">
                  <Camera className="w-7 h-7 mx-auto mb-1.5 text-slate-400" />
                  {camReady === "checking"
                    ? "Requesting camera permission..."
                    : "Camera unavailable — Simulated Audit Mode active"}
                </div>
              )}
              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-emerald-300">
                {camReady === "live" ? "WEBCAM READY" : "SIMULATED FALLBACK"}
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-he-text-primary">
                Optional Government ID Snapshot
              </label>
              <label className="flex items-center justify-center gap-2 h-9 px-3 rounded border border-dashed border-he-border bg-[#F8FAFC] hover:border-he-blue cursor-pointer text-[12px] text-he-text-secondary">
                <Upload className="w-3.5 h-3.5" />
                <span>{idPreviewName || "Upload PNG/JPG ID Snapshot"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setIdPreviewName(e.target.files?.[0]?.name || null)}
                />
              </label>
            </div>

            <div className="text-[11.5px] text-he-green flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              Browser, Monaco IDE &amp; Subprocess Runner Verified
            </div>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // STAGE 3: SURPRISE QUESTION MODAL & COMPLETION SUMMARY
  // =========================================================================
  if (stage === "surprise") {
    return (
      <div className="min-h-screen bg-he-canvas flex items-center justify-center p-4">
        <div className="he-card max-w-xl w-full overflow-hidden">
          <div className="h-[52px] bg-he-navy px-5 flex items-center gap-2 text-white">
            <ShieldCheck className="w-4 h-4 text-he-green" />
            <h1 className="text-[15px] font-semibold">
              Final Integrity Check — Surprise Complexity Probe
            </h1>
          </div>
          <form onSubmit={handleSubmitSurprise} className="p-6 space-y-4">
            <p className="text-[12.5px] text-he-text-secondary">
              Before finalizing your submission, answer this quick question tailored to your submitted code to verify authentic understanding.
            </p>
            <div className="p-3.5 rounded bg-blue-50/70 border border-blue-200 text-[13.5px] font-semibold text-he-text-primary">
              {surprisePrompt}
            </div>
            <textarea
              required
              rows={4}
              value={surpriseAnswer}
              onChange={(e) => setSurpriseAnswer(e.target.value)}
              placeholder="Explain your time/space complexity, boundary checks, or design tradeoff in 2-4 sentences..."
              className="w-full p-3 text-[13px] rounded border border-he-border focus:outline-none focus:border-he-blue"
            />
            <button
              type="submit"
              disabled={finishing}
              className="w-full h-10 he-btn-pass disabled:opacity-60"
            >
              {finishing ? "Evaluating & Finalizing..." : "Submit Explanation & Finish Test"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (stage === "completed" && attempt) {
    return (
      <div className="min-h-screen bg-he-canvas flex items-center justify-center p-4">
        <div className="he-card max-w-xl w-full p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-he-green flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-[20px] font-bold text-he-text-primary">
                Assessment Submitted &amp; Evaluated
              </h1>
              <p className="text-[12.5px] text-he-text-secondary">
                Your 5-day (120h) Zero-Ghosting recruiter SLA timer has started.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="p-3 rounded bg-[#F8FAFC] border border-he-border">
              <div className="text-[11px] uppercase text-he-text-secondary">Total Score</div>
              <div className="text-[20px] font-bold font-mono text-he-blue">
                {attempt.scores.total}%
              </div>
            </div>
            <div className="p-3 rounded bg-[#F8FAFC] border border-he-border">
              <div className="text-[11px] uppercase text-he-text-secondary">Correctness</div>
              <div className="text-[20px] font-bold font-mono text-he-green">
                {attempt.scores.correctness}%
              </div>
            </div>
            <div className="p-3 rounded bg-[#F8FAFC] border border-he-border">
              <div className="text-[11px] uppercase text-he-text-secondary">Integrity</div>
              <div className="text-[20px] font-bold font-mono text-he-green">
                {attempt.scores.integrity}%
              </div>
            </div>
            <div className="p-3 rounded bg-[#F8FAFC] border border-he-border">
              <div className="text-[11px] uppercase text-he-text-secondary">AI Collab</div>
              <div className="text-[20px] font-bold font-mono">
                {attempt.scores.ai_collab > 0 ? `${attempt.scores.ai_collab}%` : "Classic"}
              </div>
            </div>
          </div>

          {attempt.surprise_evaluation?.verdict && (
            <div className="p-3.5 rounded bg-emerald-50/70 border border-emerald-200 text-[12.5px]">
              <strong>Surprise Check Verdict:</strong> {attempt.surprise_evaluation.verdict} (
              {attempt.surprise_evaluation.score}/100) — {attempt.surprise_evaluation.notes}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <a
              href={`/u/${user.username}`}
              className="text-[13px] font-semibold text-he-blue hover:underline"
            >
              View Public Portfolio (/u/{user.username})
            </a>
            <button
              type="button"
              onClick={() => router.push("/candidate")}
              className="px-5 h-9 he-btn-primary"
            >
              Return to Candidate Hub
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // STAGE 2: FULL-VIEWPORT DISTRACTION-FREE OA WORKSPACE
  // =========================================================================
  const isClassic = assessment?.mode === "classic_oa";
  const tabLimit = assessment?.proctoring_config.tab_switch_limit || 5;

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-he-canvas">
      {/* 52px HackerEarth Navy Top Bar */}
      <header className="h-[52px] bg-he-navy px-4 flex items-center justify-between text-white shrink-0 border-b border-he-navy-dark">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded bg-[#1BA94C] flex items-center justify-center font-mono font-bold text-xs">
            E/
          </div>
          <div className="truncate font-semibold text-[14px]">{assessment?.title}</div>
          <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-he-navy-dark text-[11px] font-mono text-slate-300">
            {isClassic ? "CLASSIC PROCTORED" : "AI-NATIVE SANDBOX"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {/* Proctoring Indicator */}
          <div
            className={`px-2.5 py-1 rounded text-[11.5px] font-mono flex items-center gap-1.5 ${
              tabWarnings > 0
                ? "bg-amber-600/30 text-amber-200 border border-amber-400/50"
                : "bg-he-navy-dark text-emerald-300"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Warnings {tabWarnings}/{tabLimit}
          </div>

          {/* Countdown Timer */}
          <div
            className={`px-3 py-1 rounded font-mono text-[13px] font-bold flex items-center gap-1.5 ${
              secondsLeft < 300 ? "bg-he-red text-white" : "bg-he-navy-dark text-white"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {formattedClock}
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setIdeTheme((t) => (t === "vs-dark" ? "light" : "vs-dark"))}
            title="Toggle IDE Theme"
            className="p-1.5 rounded bg-he-navy-dark hover:bg-slate-700 text-slate-200"
          >
            {ideTheme === "vs-dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* AI Copilot Toggle (AI-Native Mode Only) */}
          {!isClassic && (
            <button
              type="button"
              onClick={() => setCopilotOpen((o) => !o)}
              className={`px-2.5 h-8 rounded text-[12px] font-semibold inline-flex items-center gap-1.5 ${
                copilotOpen ? "bg-[#1BA94C] text-white" : "bg-he-navy-dark text-slate-200"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> AI Copilot
            </button>
          )}

          <button
            type="button"
            disabled={finishing}
            onClick={handleFinishTest}
            className="px-3.5 h-8 rounded bg-he-green hover:bg-emerald-600 text-white text-[12.5px] font-semibold"
          >
            {finishing ? "Finishing..." : "Finish Test"}
          </button>
        </div>
      </header>

      {/* Proctoring Warning Banner */}
      {proctorBanner && (
        <div className="bg-amber-50 border-b border-amber-300 px-4 py-1.5 flex items-center justify-between text-[12.5px] text-amber-900 shrink-0">
          <span className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-he-amber" />
            {proctorBanner}
          </span>
          <button onClick={() => setProctorBanner(null)} className="text-xs underline">
            Acknowledge
          </button>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* 64px Collapsible Left Question Palette */}
        <aside
          className={`${
            paletteCollapsed ? "w-9" : "w-[64px]"
          } bg-white border-r border-he-border flex flex-col items-center py-3 gap-2 shrink-0 transition-all`}
        >
          <button
            type="button"
            onClick={() => setPaletteCollapsed((c) => !c)}
            className="p-1 rounded hover:bg-slate-100 text-he-text-secondary"
            title="Toggle Question Palette"
          >
            {paletteCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
          {!paletteCollapsed &&
            questions.map((q, idx) => {
              const isCurrent = idx === currentIdx;
              const isDone = attemptedIds.has(q.id);
              const isFlagged = flaggedIds.has(q.id);
              let pillCls = "bg-white border-he-border text-he-text-primary";
              if (isFlagged) pillCls = "bg-he-amber border-he-amber text-white";
              else if (isDone) pillCls = "bg-he-green border-he-green text-white";

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setCurrentIdx(idx);
                    setCodingOutput(null);
                    setSqlOutput(null);
                  }}
                  className={`w-9 h-9 rounded font-mono text-[13px] font-bold border transition ${pillCls} ${
                    isCurrent ? "ring-2 ring-he-blue ring-offset-1" : ""
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
        </aside>

        {/* Center Resizable Split Panes */}
        {currentQuestion && (
          <div className="flex-1 flex min-w-0 overflow-hidden">
            {/* Left Problem Statement Pane */}
            <section
              style={{ width: `${leftPanePct}%` }}
              onCopy={(e) => {
                if (isClassic && assessment?.proctoring_config.clipboard_guard) {
                  e.preventDefault();
                  sendProctorEvent("copy_blocked", "warn", "Attempted to copy problem text");
                  setProctorBanner("Copying problem statements is disabled in Classic Proctored OA.");
                }
              }}
              className="bg-white border-r border-he-border overflow-y-auto p-5 space-y-4 shrink-0"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-mono uppercase font-semibold">
                      {currentQuestion.type}
                    </span>
                    <span className="capitalize font-semibold text-he-text-secondary">
                      {currentQuestion.difficulty} · {currentQuestion.max_score} pts
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-[18px] font-bold text-he-text-primary">
                    {currentQuestion.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setFlaggedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(currentQuestion.id)) next.delete(currentQuestion.id);
                      else next.add(currentQuestion.id);
                      return next;
                    })
                  }
                  className={`px-2.5 py-1 rounded border text-[12px] inline-flex items-center gap-1 ${
                    flaggedIds.has(currentQuestion.id)
                      ? "bg-amber-50 border-he-amber text-he-amber font-semibold"
                      : "border-he-border text-he-text-secondary"
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {flaggedIds.has(currentQuestion.id) ? "Flagged" : "Flag"}
                </button>
              </div>

              <MarkdownBlock content={currentQuestion.problem_markdown} />

              {currentQuestion.constraints?.length > 0 && (
                <div className="p-3 rounded bg-[#F8FAFC] border border-he-border">
                  <div className="text-[11px] font-bold uppercase text-he-text-secondary mb-1">
                    Constraints
                  </div>
                  <ul className="space-y-1 font-mono text-[12px] text-he-text-primary">
                    {currentQuestion.constraints.map((c, i) => (
                      <li key={i}>• {c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {(currentQuestion.visible_tests || []).length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-[12px] font-bold uppercase text-he-text-secondary">
                    Sample Test Cases
                  </div>
                  {currentQuestion.visible_tests!.map((tc, i) => (
                    <div
                      key={i}
                      className="rounded border border-he-border overflow-hidden text-[12px]"
                    >
                      <div className="px-3 py-1.5 bg-[#F8FAFC] border-b border-he-border font-semibold">
                        Sample {i + 1}
                      </div>
                      <div className="p-3 space-y-2 font-mono bg-white">
                        <div>
                          <span className="text-[11px] text-he-text-secondary block">Input:</span>
                          <pre className="whitespace-pre-wrap text-[12px]">{tc.input}</pre>
                        </div>
                        <div>
                          <span className="text-[11px] text-he-text-secondary block">
                            Expected Output:
                          </span>
                          <pre className="whitespace-pre-wrap text-[12px] text-he-green">
                            {tc.expected_output}
                          </pre>
                        </div>
                        {tc.explanation && (
                          <div className="font-sans text-[12px] text-he-text-secondary">
                            {tc.explanation}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Drag Handle */}
            <div
              onMouseDown={() => {
                draggingSplit.current = true;
              }}
              className="w-1.5 bg-he-border hover:bg-he-blue cursor-col-resize shrink-0 transition-colors"
            />

            {/* Right Workspace Pane (Editor / MCQ / Subjective + Console) */}
            <section
              className="flex-1 flex flex-col min-w-0 bg-white overflow-hidden"
              onPaste={(e) => {
                const pasted = e.clipboardData?.getData("text") || "";
                if (isClassic && assessment?.proctoring_config.clipboard_guard) {
                  e.preventDefault();
                  sendProctorEvent("paste_blocked", "warn", "Blocked external paste in Classic OA");
                  setProctorBanner("Paste is disabled in Classic Proctored OA mode.");
                } else if (!isClassic && pasted.length > 0) {
                  sendProctorEvent(
                    "paste_logged",
                    pasted.length >= 120 ? "warn" : "info",
                    `Pasted ${pasted.length} chars in AI-Sandbox`,
                    pasted.length
                  );
                }
              }}
            >
              {/* Editor / Question Toolbar */}
              <div className="h-[44px] px-4 border-b border-he-border bg-[#F8FAFC] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  {currentQuestion.type === "coding" && (
                    <select
                      value={langs[currentQuestion.id] || "python"}
                      onChange={(e) => handleLanguageChange(currentQuestion.id, e.target.value)}
                      className="h-7 px-2 text-[12.5px] font-mono rounded border border-he-border bg-white"
                    >
                      <option value="python">Python 3</option>
                      <option value="javascript">JavaScript (Node)</option>
                      <option value="cpp">C++ 17</option>
                      <option value="java">Java 17</option>
                    </select>
                  )}
                  {currentQuestion.type === "sql" && (
                    <span className="text-[12px] font-mono font-semibold text-he-navy">
                      SQLite In-Memory Runner
                    </span>
                  )}
                  {currentQuestion.type === "mcq" && (
                    <span className="text-[12px] font-semibold text-he-navy">
                      {currentQuestion.mcq_multi ? "Select ALL that apply" : "Single Choice"}
                    </span>
                  )}
                  {currentQuestion.type === "subjective" && (
                    <span className="text-[12px] font-semibold text-he-navy">
                      Architecture &amp; System Design Response
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {(currentQuestion.type === "coding" || currentQuestion.type === "sql") && (
                    <button
                      type="button"
                      disabled={running}
                      onClick={handleCompileAndTest}
                      className="px-3 h-7 he-btn-primary text-[12px] inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Play className="w-3 h-3" />
                      {running
                        ? "Running..."
                        : currentQuestion.type === "sql"
                        ? "Run Query"
                        : "Compile & Test"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={submittingQ}
                    onClick={handleSubmitQuestion}
                    className="px-3 h-7 he-btn-pass text-[12px] inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {submittingQ ? "Submitting..." : "Submit Answer"}
                  </button>
                </div>
              </div>

              {statusBanner && (
                <div className="px-4 py-1.5 bg-emerald-50 border-b border-emerald-200 text-[12px] font-medium text-he-green shrink-0">
                  {statusBanner}
                </div>
              )}

              {/* Question Body by Type */}
              <div className="flex-1 min-h-0 flex flex-col">
                {(currentQuestion.type === "coding" || currentQuestion.type === "sql") && (
                  <>
                    <div className="flex-1 min-h-0">
                      <MonacoEditor
                        height="100%"
                        language={
                          currentQuestion.type === "sql"
                            ? "sql"
                            : langs[currentQuestion.id] === "cpp"
                            ? "cpp"
                            : langs[currentQuestion.id] || "python"
                        }
                        theme={ideTheme}
                        value={buffers[currentQuestion.id] || ""}
                        onChange={(val) =>
                          setBuffers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: val ?? "",
                          }))
                        }
                        options={{
                          minimap: { enabled: false },
                          fontSize: 13,
                          fontFamily: "'JetBrains Mono', monospace",
                          scrollBeyondLastLine: false,
                          automaticLayout: true,
                        }}
                      />
                    </div>

                    {/* Bottom Collapsible Test Case / Custom Input Console */}
                    <div className="border-t border-he-border bg-white shrink-0">
                      <div className="px-4 py-1.5 bg-[#F8FAFC] border-b border-he-border flex items-center justify-between text-[12px]">
                        <button
                          type="button"
                          onClick={() => setConsoleOpen((o) => !o)}
                          className="font-semibold text-he-text-primary inline-flex items-center gap-1.5"
                        >
                          <Terminal className="w-3.5 h-3.5 text-he-navy" />
                          Console &amp; Test Results
                        </button>
                        {currentQuestion.type === "coding" && (
                          <label className="inline-flex items-center gap-1.5 text-[12px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={useCustomInput}
                              onChange={(e) => setUseCustomInput(e.target.checked)}
                            />
                            Test against Custom Input
                          </label>
                        )}
                      </div>

                      {consoleOpen && (
                        <div className="p-3 max-h-52 overflow-y-auto space-y-2.5 text-[12px]">
                          {useCustomInput && currentQuestion.type === "coding" && (
                            <textarea
                              rows={2}
                              value={customInput}
                              onChange={(e) => setCustomInput(e.target.value)}
                              placeholder="Enter custom stdin JSON or raw input..."
                              className="w-full p-2 font-mono text-[12px] rounded border border-he-border bg-slate-50"
                            />
                          )}

                          {codingOutput && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between font-mono font-semibold">
                                <span>
                                  {codingOutput.mode === "custom_input"
                                    ? "Custom Input Output"
                                    : `Passed ${codingOutput.passed}/${codingOutput.total} Visible Test Cases`}
                                </span>
                                <span className="text-he-text-secondary">
                                  {codingOutput.total_execution_ms} ms
                                </span>
                              </div>
                              {codingOutput.results.map((r) => (
                                <div
                                  key={r.case_index}
                                  className={`p-2.5 rounded border font-mono text-[11.5px] ${
                                    r.passed
                                      ? "bg-emerald-50/50 border-emerald-200"
                                      : "bg-red-50/50 border-red-200"
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-bold mb-1">
                                    <span className={r.passed ? "text-he-green" : "text-he-red"}>
                                      Case #{r.case_index}: {r.passed ? "PASSED" : "FAILED"}
                                      {r.simulated ? " (Simulated)" : ""}
                                    </span>
                                    <span>{r.execution_ms} ms</span>
                                  </div>
                                  <div>Stdout: {r.actual_output || "(empty)"}</div>
                                  {r.expected_output !== null && !r.passed && (
                                    <div className="text-he-green">
                                      Expected: {r.expected_output}
                                    </div>
                                  )}
                                  {r.stderr && <div className="text-he-red">Stderr: {r.stderr}</div>}
                                </div>
                              ))}
                            </div>
                          )}

                          {sqlOutput && (
                            <div className="space-y-2">
                              {sqlOutput.error ? (
                                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-he-red font-mono">
                                  {sqlOutput.error}
                                </div>
                              ) : (
                                <>
                                  <div className="flex items-center justify-between font-mono font-semibold">
                                    <span
                                      className={sqlOutput.passed ? "text-he-green" : "text-he-amber"}
                                    >
                                      {sqlOutput.passed
                                        ? "Matches Expected Output"
                                        : `Returned ${sqlOutput.rows.length} rows`}
                                    </span>
                                    <span>{sqlOutput.execution_ms} ms</span>
                                  </div>
                                  <div className="overflow-x-auto border border-he-border rounded">
                                    <table className="w-full he-table text-[11.5px]">
                                      <thead>
                                        <tr>
                                          {sqlOutput.columns.map((c) => (
                                            <th key={c}>{c}</th>
                                          ))}
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {sqlOutput.rows.map((row, idx) => (
                                          <tr key={idx}>
                                            {sqlOutput.columns.map((c) => (
                                              <td key={c} className="font-mono">
                                                {String(row[c] ?? "")}
                                              </td>
                                            ))}
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </>
                              )}
                            </div>
                          )}

                          {!codingOutput && !sqlOutput && (
                            <div className="text-he-text-secondary">
                              Click <strong>Compile &amp; Test</strong> (or <strong>Run Query</strong>) to verify output.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {currentQuestion.type === "mcq" && (
                  <div className="p-6 space-y-3 overflow-y-auto">
                    {(currentQuestion.mcq_options || []).map((opt) => {
                      const selected = (mcqSelections[currentQuestion.id] || []).includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-start gap-3 p-3.5 rounded border cursor-pointer transition ${
                            selected
                              ? "border-he-blue bg-blue-50/50"
                              : "border-he-border hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type={currentQuestion.mcq_multi ? "checkbox" : "radio"}
                            name={`mcq-${currentQuestion.id}`}
                            checked={selected}
                            onChange={() => {
                              setMcqSelections((prev) => {
                                const cur = prev[currentQuestion.id] || [];
                                if (currentQuestion.mcq_multi) {
                                  return {
                                    ...prev,
                                    [currentQuestion.id]: selected
                                      ? cur.filter((x) => x !== opt.id)
                                      : [...cur, opt.id],
                                  };
                                }
                                return { ...prev, [currentQuestion.id]: [opt.id] };
                              });
                            }}
                            className="mt-0.5"
                          />
                          <span className="text-[13.5px] text-he-text-primary">{opt.text}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {currentQuestion.type === "subjective" && (
                  <div className="p-5 flex-1 flex flex-col">
                    <textarea
                      value={buffers[currentQuestion.id] || ""}
                      onChange={(e) =>
                        setBuffers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: e.target.value,
                        }))
                      }
                      placeholder="Write your system architecture, isolation mechanisms, queue backpressure strategy, and audit pipeline design..."
                      className="flex-1 w-full p-4 text-[13.5px] leading-relaxed rounded border border-he-border focus:outline-none focus:border-he-blue resize-none"
                    />
                  </div>
                )}
              </div>
            </section>

            {/* Optional 3rd Pane: AI Copilot Drawer (AI-Native Sandbox Only) */}
            {!isClassic && copilotOpen && (
              <aside className="w-[320px] border-l border-he-border bg-[#F8FAFC] flex flex-col shrink-0">
                <div className="h-[44px] px-4 bg-white border-b border-he-border flex items-center justify-between">
                  <span className="text-[12.5px] font-bold flex items-center gap-1.5 text-he-text-primary">
                    <Sparkles className="w-4 h-4 text-he-green" /> AI-Native Copilot
                  </span>
                  <span className="font-mono text-[11.5px] font-bold text-he-blue">
                    Collab: {aiCollabScore}%
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-[12.5px]">
                  {copilotMessages.length === 0 && (
                    <div className="p-3 rounded bg-white border border-he-border text-he-text-secondary">
                      Ask for edge-case checks, complexity optimization, or debugging help. Running{" "}
                      <strong>Compile &amp; Test</strong> after AI advice boosts your AI Collaboration Score!
                    </div>
                  )}
                  {copilotMessages.map((m, i) => (
                    <div
                      key={i}
                      className={`p-2.5 rounded border ${
                        m.role === "candidate"
                          ? "bg-blue-50 border-blue-200 ml-4"
                          : "bg-white border-he-border mr-2"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase text-he-text-secondary mb-1">
                        <span>{m.role}</span>
                        {m.provider && <span className="font-mono">{m.provider}</span>}
                      </div>
                      <div className="whitespace-pre-wrap">{m.content}</div>
                      {m.tip && (
                        <div className="mt-1.5 text-[11px] text-he-green font-medium">{m.tip}</div>
                      )}
                    </div>
                  ))}
                  {copilotLoading && (
                    <div className="text-[12px] text-he-text-secondary italic">
                      Copilot thinking...
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleAskCopilot}
                  className="p-3 bg-white border-t border-he-border flex gap-2"
                >
                  <input
                    value={copilotInput}
                    onChange={(e) => setCopilotInput(e.target.value)}
                    placeholder="Ask AI Copilot..."
                    className="flex-1 h-8 px-2.5 text-[12.5px] rounded border border-he-border"
                  />
                  <button
                    type="submit"
                    disabled={copilotLoading}
                    className="px-2.5 h-8 he-btn-primary inline-flex items-center justify-center"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </aside>
            )}
          </div>
        )}
      </div>

      {/* Floating Bottom-Right Webcam Proctoring Thumbnail */}
      {assessment?.proctoring_config.webcam_enabled && (
        <div className="fixed bottom-4 right-4 z-30 w-36 h-24 rounded-md overflow-hidden border-2 border-he-navy shadow-he-modal bg-slate-900 flex items-center justify-center">
          {camReady === "live" ? (
            <video
              ref={floatingVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-center text-slate-300 text-[10px] px-2">
              <Camera className="w-4 h-4 mx-auto mb-1 text-emerald-400" />
              Proctor Cam (Sim)
            </div>
          )}
          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-emerald-300 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            REC
          </span>
        </div>
      )}
    </div>
  );
}
