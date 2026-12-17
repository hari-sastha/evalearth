"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Moon,
  Play,
  PlusCircle,
  Send,
  Sparkles,
  Star,
  Sun,
  Terminal,
  Video,
  VideoOff,
  Wifi,
  Workflow,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, WS_BASE } from "@/lib/api";
import { Question } from "@/lib/types";
import { MarkdownBlock } from "@/components/MarkdownBlock";
import { DiagramBoard, DiagramElement } from "@/components/facecode/DiagramBoard";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

interface ChatEntry {
  sender_id: string;
  sender_name: string;
  sender_role: string;
  content: string;
  timestamp: string;
}

interface RubricEntry {
  interviewer_id: string;
  interviewer_name: string;
  code_quality: number;
  communication: number;
  problem_decomposition: number;
  debugging: number;
  notes: string;
}

interface AISummaryData {
  recommendation: string;
  overall_rubric_avg: number;
  pillar_averages: Record<string, number>;
  oa_score: number;
  composite_proof_score: number;
  executive_summary: string;
  panel_notes: string;
  provider: string;
}

interface RoomResponse {
  id: string;
  room_code: string;
  title: string;
  mode: "meeting" | "interview";
  status: "scheduled" | "live" | "completed";
  shared_code: { language: string; code: string; last_updated_by?: string };
  diagram_state: DiagramElement[];
  public_chat: ChatEntry[];
  private_chat?: ChatEntry[];
  rubric_ratings: RubricEntry[];
  ai_summary?: AISummaryData;
  questions: Question[];
  candidate: {
    id: string;
    name: string;
    username: string;
    composite_proof_score: number;
    github_username: string;
    github_proof_score?: number;
    verified_skills: { skill: string; score: number; verified_via: string }[];
  };
  attempt_summary?: {
    scores?: Record<string, number>;
    telemetry?: Record<string, number>;
    surprise_evaluation?: { score?: number; verdict?: string };
  };
}

export default function FaceCodeLiveRoomPage() {
  const params = useParams<{ roomCode: string }>();
  const router = useRouter();
  const { user, token, loading: authLoading, logout } = useAuth();

  const [room, setRoom] = useState<RoomResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"meeting" | "interview">("meeting");
  const [wsConnected, setWsConnected] = useState(false);
  const [participants, setParticipants] = useState<{ user_id: string; name: string; role: string }[]>([]);

  // Left pane: Question vs Diagram Board
  const [leftTab, setLeftTab] = useState<"question" | "diagram">("question");
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [diagramElements, setDiagramElements] = useState<DiagramElement[]>([]);

  // Center IDE + Compile Console
  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("python");
  const [lastEditor, setLastEditor] = useState<string>("");
  const [ideTheme, setIdeTheme] = useState<"vs-dark" | "light">("vs-dark");
  const [customInput, setCustomInput] = useState("");
  const [useCustomInput, setUseCustomInput] = useState(false);
  const [running, setRunning] = useState(false);
  const [compileResult, setCompileResult] = useState<Record<string, unknown> | null>(null);

  // Right pane: Media + Dual Chat + Rubric/Proof
  const [rightTab, setRightTab] = useState<"public" | "private" | "rubric">("public");
  const [publicChat, setPublicChat] = useState<ChatEntry[]>([]);
  const [privateChat, setPrivateChat] = useState<ChatEntry[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const screenRef = useRef<HTMLVideoElement | null>(null);

  // Rubric state (4 pillars)
  const [codeQuality, setCodeQuality] = useState(4);
  const [communication, setCommunication] = useState(4);
  const [decomposition, setDecomposition] = useState(4);
  const [debugging, setDebugging] = useState(4);
  const [rubricNotes, setRubricNotes] = useState("");
  const [rubricSavedMsg, setRubricSavedMsg] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<AISummaryData | null>(null);

  // Question Library Drawer (Interviewer)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [libraryQuestions, setLibraryQuestions] = useState<Question[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const codeEmitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressNextCodeSync = useRef(false);

  const isPanel = user?.role === "recruiter" || user?.role === "interviewer";

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  // Session timer
  useEffect(() => {
    const t = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Load room state
  useEffect(() => {
    if (!user || !params.roomCode) return;
    apiFetch<RoomResponse>(`/api/interviews/room/${params.roomCode}`)
      .then((data) => {
        setRoom(data);
        setMode(data.mode || "meeting");
        setQuestions(data.questions || []);
        setDiagramElements(data.diagram_state || []);
        setCode(data.shared_code?.code || "");
        setLanguage(data.shared_code?.language || "python");
        setLastEditor(data.shared_code?.last_updated_by || "");
        setPublicChat(data.public_chat || []);
        setPrivateChat(data.private_chat || []);
        if (data.ai_summary && data.ai_summary.recommendation) {
          setAiSummary(data.ai_summary);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load FaceCode room"));
  }, [user, params.roomCode]);

  // Load Question Library for panel push drawer
  useEffect(() => {
    if (isPanel && user) {
      apiFetch<{ questions: Question[] }>("/api/questions")
        .then((res) => setLibraryQuestions(res.questions))
        .catch(() => {});
    }
  }, [isPanel, user]);

  // Local webcam stream (with graceful simulated fallback)
  useEffect(() => {
    let stream: MediaStream | null = null;
    if (camOn && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then((s) => {
          stream = s;
          if (videoRef.current) videoRef.current.srcObject = s;
        })
        .catch(() => {});
    }
    return () => {
      if (stream) stream.getTracks().forEach((tr) => tr.stop());
    };
  }, [camOn, mode]);

  // WebSocket Connection
  useEffect(() => {
    if (!user || !token || !params.roomCode) return;
    const wsUrl = `${WS_BASE}/ws/facecode/${params.roomCode}?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onerror = () => setWsConnected(false);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "presence") {
          setParticipants(msg.participants || []);
        } else if (msg.type === "mode_change") {
          setMode(msg.mode);
          showToast(`${msg.changed_by} switched to ${msg.mode.toUpperCase()} mode`);
        } else if (msg.type === "code_update") {
          suppressNextCodeSync.current = true;
          setCode(msg.code || "");
          setLanguage(msg.language || "python");
          setLastEditor(msg.last_updated_by || "");
        } else if (msg.type === "diagram_update") {
          setDiagramElements(msg.elements || []);
        } else if (msg.type === "public_chat" && msg.message) {
          setPublicChat((prev) => [...prev, msg.message]);
        } else if (msg.type === "private_chat" && msg.message) {
          setPrivateChat((prev) => [...prev, msg.message]);
        } else if (msg.type === "question_pushed" && msg.question) {
          setQuestions((prev) => {
            const exists = prev.some((q) => q.id === msg.question.id);
            const next = exists ? prev : [...prev, msg.question];
            setActiveQuestionIdx(exists ? prev.findIndex((q) => q.id === msg.question.id) : next.length - 1);
            return next;
          });
          if (msg.shared_code) {
            suppressNextCodeSync.current = true;
            setCode(msg.shared_code.code || "");
            setLanguage(msg.shared_code.language || "python");
          }
          setMode("interview");
          setLeftTab("question");
          showToast(`New question pushed by ${msg.pushed_by}: "${msg.question.title}"`);
        } else if (msg.type === "compile_result") {
          setCompileResult(msg);
        } else if (msg.type === "session_ended" && msg.ai_summary) {
          setAiSummary(msg.ai_summary);
          setRightTab("rubric");
          showToast(`Interview ended by ${msg.ended_by} — AI Summary ready`);
        }
      } catch {
        // ignore malformed frame
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [user, token, params.roomCode, showToast]);

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleModeSwitch = (nextMode: "meeting" | "interview") => {
    setMode(nextMode);
    sendWs({ type: "mode_change", mode: nextMode });
  };

  const handleCodeChange = (nextCode: string, nextLang = language) => {
    setCode(nextCode);
    if (suppressNextCodeSync.current) {
      suppressNextCodeSync.current = false;
      return;
    }
    if (codeEmitTimer.current) clearTimeout(codeEmitTimer.current);
    codeEmitTimer.current = setTimeout(() => {
      sendWs({ type: "code_update", language: nextLang, code: nextCode });
    }, 180);
  };

  const handleDiagramChange = (nextElements: DiagramElement[]) => {
    setDiagramElements(nextElements);
    sendWs({ type: "diagram_update", elements: nextElements });
  };

  const handleRunCode = async () => {
    if (!room) return;
    setRunning(true);
    try {
      const activeQ = questions[activeQuestionIdx];
      const res = await apiFetch<Record<string, unknown>>(
        `/api/interviews/room/${room.room_code}/run`,
        {
          method: "POST",
          body: JSON.stringify({
            question_id: activeQ?.id || null,
            language,
            code,
            custom_input: useCustomInput ? customInput : null,
          }),
        }
      );
      setCompileResult(res);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Compile failed");
    } finally {
      setRunning(false);
    }
  };

  const handlePushQuestion = async (qid: string) => {
    if (!room) return;
    try {
      await apiFetch(`/api/interviews/room/${room.room_code}/push-question`, {
        method: "POST",
        body: JSON.stringify({ question_id: qid, load_starter_code: true }),
      });
      setDrawerOpen(false);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not push question");
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatDraft.trim()) return;
    const targetType = rightTab === "private" && isPanel ? "private_chat" : "public_chat";
    sendWs({ type: targetType, content: chatDraft.trim() });
    setChatDraft("");
  };

  const handleSaveRubric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room) return;
    try {
      await apiFetch(`/api/interviews/room/${room.room_code}/rubric`, {
        method: "POST",
        body: JSON.stringify({
          code_quality: codeQuality,
          communication,
          problem_decomposition: decomposition,
          debugging,
          notes: rubricNotes,
        }),
      });
      setRubricSavedMsg("4-Pillar Rubric saved!");
      setTimeout(() => setRubricSavedMsg(null), 3000);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save rubric");
    }
  };

  const handleEndSession = async () => {
    if (!room) return;
    try {
      const res = await apiFetch<{ status: string; ai_summary: AISummaryData }>(
        `/api/interviews/room/${room.room_code}/end`,
        { method: "POST" }
      );
      setAiSummary(res.ai_summary);
      setRightTab("rubric");
      showToast("Session ended and AI Post-Interview Summary compiled.");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not end session");
    }
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      setScreenSharing(false);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getDisplayMedia) {
      try {
        const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
        setScreenSharing(true);
        setTimeout(() => {
          if (screenRef.current) screenRef.current.srcObject = s;
        }, 50);
      } catch {
        setScreenSharing(false);
      }
    }
  };

  const sessionClock = useMemo(() => {
    const m = Math.floor(elapsedSec / 60);
    const s = elapsedSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }, [elapsedSec]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-he-canvas text-[13px]">
        Connecting to FaceCode...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-he-canvas p-6">
        <div className="he-card p-6 max-w-md text-center space-y-3">
          <div className="text-he-red font-bold text-[16px]">FaceCode Room Error</div>
          <p className="text-[13px] text-he-text-secondary">{error}</p>
          <button
            onClick={() => router.push(isPanel ? "/recruiter" : "/candidate")}
            className="px-4 h-9 he-btn-primary"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const activeQ = questions[activeQuestionIdx];

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-he-canvas">
      {/* Dark Slate Top Bar (#1F253D, 52px) */}
      <header className="h-[52px] bg-[#1F253D] px-4 flex items-center justify-between text-white shrink-0 border-b border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded bg-[#1BA94C] flex items-center justify-center font-mono font-bold text-xs">
            FC
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold truncate">
              {room?.title || `FaceCode ${params.roomCode}`}
            </div>
            <div className="text-[10.5px] font-mono text-slate-300 flex items-center gap-2">
              <span>{params.roomCode}</span>
              <span>•</span>
              <span>{participants.length || 1} active</span>
            </div>
          </div>
        </div>

        {/* Segmented Meeting Mode / Interview Mode Switch */}
        <div className="flex items-center bg-[#141829] p-0.5 rounded border border-slate-700">
          <button
            type="button"
            onClick={() => handleModeSwitch("meeting")}
            className={`px-3 py-1 rounded text-[12px] font-semibold transition ${
              mode === "meeting" ? "bg-he-blue text-white" : "text-slate-300 hover:text-white"
            }`}
          >
            Meeting Mode
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch("interview")}
            className={`px-3 py-1 rounded text-[12px] font-semibold transition ${
              mode === "interview" ? "bg-[#1BA94C] text-white" : "text-slate-300 hover:text-white"
            }`}
          >
            Interview Mode
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <span
            className={`hidden md:inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono ${
              wsConnected ? "bg-emerald-950/60 text-emerald-300" : "bg-amber-950/60 text-amber-300"
            }`}
          >
            <Wifi className="w-3 h-3" />
            {wsConnected ? "Synced" : "Reconnecting"}
          </span>

          <span className="px-2.5 py-1 rounded bg-[#141829] font-mono text-[12px] font-bold">
            {sessionClock}
          </span>

          {isPanel && (
            <>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="px-2.5 h-8 rounded bg-slate-700 hover:bg-slate-600 text-[12px] font-medium inline-flex items-center gap-1"
              >
                <PlusCircle className="w-3.5 h-3.5" /> Push Question
              </button>
              <button
                type="button"
                onClick={handleEndSession}
                className="px-3 h-8 rounded bg-he-red hover:bg-red-700 text-[12px] font-semibold"
              >
                End &amp; AI Summary
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              if (user.role === "recruiter") router.push("/recruiter");
              else if (user.role === "candidate") router.push("/candidate");
              else {
                logout();
                router.push("/login");
              }
            }}
            className="px-2.5 h-8 rounded bg-slate-800 hover:bg-slate-700 text-[12px] inline-flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" /> Exit
          </button>
        </div>
      </header>

      {toast && (
        <div className="bg-he-blue text-white px-4 py-1.5 text-[12.5px] font-medium flex items-center justify-between shrink-0">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* MEETING MODE                                                        */}
      {/* =================================================================== */}
      {mode === "meeting" ? (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-5 overflow-hidden">
          <div className="lg:col-span-8 flex flex-col gap-4">
            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="he-card bg-[#141829] text-white flex flex-col items-center justify-center relative overflow-hidden rounded-md">
                {camOn ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center text-slate-300">
                    <VideoOff className="w-10 h-10 mx-auto mb-2 text-slate-500" />
                    <div className="text-[14px] font-semibold">{user.name} (Camera Off)</div>
                  </div>
                )}
                <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-black/70 text-[12px] font-medium">
                  You ({user.role})
                </span>
              </div>

              <div className="he-card bg-[#1E253D] text-white flex flex-col items-center justify-center relative overflow-hidden rounded-md">
                {screenSharing ? (
                  <video ref={screenRef} autoPlay playsInline className="w-full h-full object-contain" />
                ) : (
                  <div className="text-center px-6">
                    <div className="w-16 h-16 rounded-full bg-he-blue mx-auto flex items-center justify-center text-[20px] font-bold">
                      {room?.candidate?.name
                        ?.split(" ")
                        .map((x) => x[0])
                        .join("") || "EE"}
                    </div>
                    <div className="mt-3 text-[15px] font-semibold">
                      {isPanel ? room?.candidate?.name : "Interview Panel"}
                    </div>
                    <div className="text-[12px] text-slate-300 mt-1">
                      Connected in Meeting Mode · Ready for intro
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="he-card p-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMicOn((m) => !m)}
                  className={`px-3 h-9 rounded border text-[12.5px] font-medium inline-flex items-center gap-1.5 ${
                    micOn ? "border-he-border bg-white" : "bg-red-50 border-red-200 text-he-red"
                  }`}
                >
                  {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  {micOn ? "Mic On" : "Muted"}
                </button>
                <button
                  type="button"
                  onClick={() => setCamOn((c) => !c)}
                  className={`px-3 h-9 rounded border text-[12.5px] font-medium inline-flex items-center gap-1.5 ${
                    camOn ? "border-he-border bg-white" : "bg-red-50 border-red-200 text-he-red"
                  }`}
                >
                  {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                  {camOn ? "Camera On" : "Camera Off"}
                </button>
                <button
                  type="button"
                  onClick={toggleScreenShare}
                  className="px-3 h-9 rounded border border-he-border bg-white text-[12.5px] font-medium inline-flex items-center gap-1.5 hover:bg-slate-50"
                >
                  <MonitorUp className="w-4 h-4 text-he-blue" />
                  {screenSharing ? "Stop Share" : "Share Screen"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleModeSwitch("interview")}
                className="px-4 h-9 he-btn-pass inline-flex items-center gap-1.5"
              >
                <Code2 className="w-4 h-4" /> Switch to Interview Mode (IDE + Board)
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 he-card flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-he-border font-bold text-[13px] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-he-blue" /> Session Chat
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2 text-[12.5px]">
              {publicChat.map((m, idx) => (
                <div key={idx} className="p-2.5 rounded bg-slate-50 border border-he-border">
                  <div className="text-[11px] font-bold text-he-blue">
                    {m.sender_name} ({m.sender_role})
                  </div>
                  <div className="mt-0.5">{m.content}</div>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="p-3 border-t border-he-border flex gap-2">
              <input
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Message candidate & panel..."
                className="flex-1 h-8 px-2.5 text-[12.5px] rounded border border-he-border"
              />
              <button type="submit" className="px-3 h-8 he-btn-primary">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* ================================================================= */
        /* INTERVIEW MODE (3-COLUMN COLLABORATIVE IDE + BOARD + CHAT/RUBRIC) */
        /* ================================================================= */
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* LEFT PANE: Question Panel & Collaborative Diagram Board */}
          <section className="w-[32%] min-w-[300px] bg-white border-r border-he-border flex flex-col overflow-hidden">
            <div className="h-[40px] px-3 bg-[#F8FAFC] border-b border-he-border flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => setLeftTab("question")}
                className={`h-full text-[12.5px] font-semibold border-b-2 inline-flex items-center gap-1.5 ${
                  leftTab === "question"
                    ? "border-he-blue text-he-blue"
                    : "border-transparent text-he-text-secondary"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" /> Problem ({questions.length})
              </button>
              <button
                type="button"
                onClick={() => setLeftTab("diagram")}
                className={`h-full text-[12.5px] font-semibold border-b-2 inline-flex items-center gap-1.5 ${
                  leftTab === "diagram"
                    ? "border-he-blue text-he-blue"
                    : "border-transparent text-he-text-secondary"
                }`}
              >
                <Workflow className="w-3.5 h-3.5" /> Diagram Board
              </button>
            </div>

            {leftTab === "question" ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {questions.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {questions.map((q, idx) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveQuestionIdx(idx)}
                        className={`px-2.5 py-1 rounded text-[11.5px] font-medium border ${
                          idx === activeQuestionIdx
                            ? "bg-he-navy text-white border-he-navy"
                            : "bg-white border-he-border text-he-text-primary"
                        }`}
                      >
                        Q{idx + 1}: {q.title.slice(0, 22)}
                      </button>
                    ))}
                  </div>
                )}

                {activeQ ? (
                  <>
                    <div>
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[10.5px] uppercase">
                        {activeQ.type} · {activeQ.difficulty}
                      </span>
                      <h2 className="mt-1.5 text-[16px] font-bold text-he-text-primary">
                        {activeQ.title}
                      </h2>
                    </div>
                    <MarkdownBlock content={activeQ.problem_markdown} />
                    {(activeQ.visible_tests || []).map((tc, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded bg-[#F8FAFC] border border-he-border font-mono text-[11.5px]"
                      >
                        <div className="font-semibold text-he-text-secondary">Sample {i + 1}</div>
                        <div className="mt-1">In: {tc.input}</div>
                        <div className="text-he-green">Out: {tc.expected_output}</div>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="text-[13px] text-he-text-secondary">
                    No active question pushed yet. Interviewer can push a question from the top bar.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-0">
                <DiagramBoard elements={diagramElements} onChange={handleDiagramChange} />
              </div>
            )}
          </section>

          {/* CENTER PANE: Real-Time Collaborative Monaco IDE + Live Compile Console */}
          <section className="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
            <div className="h-[40px] px-3 bg-[#F8FAFC] border-b border-he-border flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <select
                  value={language}
                  onChange={(e) => {
                    const nextLang = e.target.value;
                    setLanguage(nextLang);
                    sendWs({ type: "code_update", language: nextLang, code });
                  }}
                  className="h-7 px-2 text-[12px] font-mono rounded border border-he-border bg-white"
                >
                  <option value="python">Python 3</option>
                  <option value="javascript">JavaScript</option>
                  <option value="sql">SQL (SQLite)</option>
                  <option value="cpp">C++ 17</option>
                  <option value="java">Java 17</option>
                </select>
                {lastEditor && (
                  <span className="text-[11px] text-he-text-secondary">
                    Last edit: <strong>{lastEditor}</strong>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIdeTheme((t) => (t === "vs-dark" ? "light" : "vs-dark"))}
                  className="p-1.5 rounded border border-he-border bg-white hover:bg-slate-50"
                  title="Toggle IDE Theme"
                >
                  {ideTheme === "vs-dark" ? (
                    <Sun className="w-3.5 h-3.5" />
                  ) : (
                    <Moon className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={running}
                  onClick={handleRunCode}
                  className="px-3 h-7 he-btn-primary text-[12px] inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Play className="w-3 h-3" /> {running ? "Running..." : "Compile & Run"}
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <MonacoEditor
                height="100%"
                language={language === "cpp" ? "cpp" : language}
                theme={ideTheme}
                value={code}
                onChange={(val) => handleCodeChange(val ?? "")}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: "'JetBrains Mono', monospace",
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            </div>

            {/* Live Compile & Test Console */}
            <div className="h-44 border-t border-he-border bg-white flex flex-col shrink-0">
              <div className="px-3 py-1.5 bg-[#F8FAFC] border-b border-he-border flex items-center justify-between text-[12px]">
                <span className="font-semibold inline-flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-he-navy" /> Live Execution Output
                </span>
                <label className="inline-flex items-center gap-1.5 text-[11.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomInput}
                    onChange={(e) => setUseCustomInput(e.target.checked)}
                  />
                  Custom Input
                </label>
              </div>
              <div className="flex-1 overflow-y-auto p-3 text-[12px] space-y-2">
                {useCustomInput && (
                  <input
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder="Custom stdin..."
                    className="w-full h-7 px-2 font-mono text-[11.5px] rounded border border-he-border bg-slate-50"
                  />
                )}
                {compileResult ? (
                  <pre className="font-mono text-[11.5px] whitespace-pre-wrap bg-slate-50 p-2 rounded border border-he-border">
                    {JSON.stringify(compileResult.result, null, 2)}
                  </pre>
                ) : (
                  <div className="text-he-text-secondary">
                    Click <strong>Compile &amp; Run</strong> to execute shared code and broadcast results to all participants.
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* RIGHT PANE: Webcam Tile + Tabbed Chat & Proof/Rubric */}
          <aside className="w-[310px] border-l border-he-border bg-white flex flex-col shrink-0 overflow-hidden">
            {/* Compact Video Tile */}
            <div className="h-32 bg-[#141829] relative flex items-center justify-center shrink-0">
              {camOn ? (
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-slate-300 text-[12px]">Camera Off</span>
              )}
              <div className="absolute bottom-2 right-2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMicOn((m) => !m)}
                  className="p-1.5 rounded bg-black/70 text-white"
                >
                  {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-red-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCamOn((c) => !c)}
                  className="p-1.5 rounded bg-black/70 text-white"
                >
                  {camOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5 text-red-400" />}
                </button>
              </div>
            </div>

            {/* Right Panel Tabs */}
            <div className="h-[38px] px-2 bg-[#F8FAFC] border-b border-he-border flex items-center gap-1 shrink-0 text-[11.5px] font-semibold">
              <button
                type="button"
                onClick={() => setRightTab("public")}
                className={`px-2 py-1 rounded ${
                  rightTab === "public" ? "bg-he-blue text-white" : "text-he-text-secondary"
                }`}
              >
                Candidate Chat
              </button>
              {isPanel && (
                <>
                  <button
                    type="button"
                    onClick={() => setRightTab("private")}
                    className={`px-2 py-1 rounded inline-flex items-center gap-1 ${
                      rightTab === "private"
                        ? "bg-he-navy text-white"
                        : "text-he-text-secondary"
                    }`}
                  >
                    <Lock className="w-3 h-3" /> Panel
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab("rubric")}
                    className={`px-2 py-1 rounded ${
                      rightTab === "rubric" ? "bg-he-green text-white" : "text-he-text-secondary"
                    }`}
                  >
                    Proof &amp; Rubric
                  </button>
                </>
              )}
            </div>

            {/* Tab Content */}
            {rightTab === "public" && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex-1 overflow-y-auto p-3 space-y-2 text-[12px]">
                  {publicChat.map((m, i) => (
                    <div key={i} className="p-2 rounded bg-[#F8FAFC] border border-he-border">
                      <div className="text-[10.5px] font-bold text-he-blue">
                        {m.sender_name} · {m.sender_role}
                      </div>
                      <div className="mt-0.5">{m.content}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendChat} className="p-2.5 border-t border-he-border flex gap-1.5">
                  <input
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Public room chat..."
                    className="flex-1 h-8 px-2 text-[12px] rounded border border-he-border"
                  />
                  <button type="submit" className="px-2.5 h-8 he-btn-primary">
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}

            {rightTab === "private" && isPanel && (
              <div className="flex-1 flex flex-col min-h-0 bg-slate-50">
                <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 font-medium">
                  Private Panel Room — Hidden from candidate
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-2 text-[12px]">
                  {privateChat.map((m, i) => (
                    <div key={i} className="p-2 rounded bg-white border border-he-border">
                      <div className="text-[10.5px] font-bold text-he-navy">{m.sender_name}</div>
                      <div className="mt-0.5">{m.content}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendChat} className="p-2.5 bg-white border-t border-he-border flex gap-1.5">
                  <input
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    placeholder="Private interviewer note..."
                    className="flex-1 h-8 px-2 text-[12px] rounded border border-he-border"
                  />
                  <button type="submit" className="px-2.5 h-8 bg-he-navy text-white rounded text-[12px]">
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}

            {rightTab === "rubric" && isPanel && (
              <div className="flex-1 overflow-y-auto p-3 space-y-3 text-[12px]">
                {/* Candidate Proof Snapshot */}
                <div className="p-3 rounded bg-[#F8FAFC] border border-he-border space-y-1.5">
                  <div className="flex items-center justify-between font-bold text-he-text-primary">
                    <span className="inline-flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-he-green" /> {room?.candidate?.name}
                    </span>
                    <span className="font-mono text-he-green">
                      Proof {room?.candidate?.composite_proof_score}
                    </span>
                  </div>
                  {room?.attempt_summary?.scores && (
                    <div className="font-mono text-[11px] text-he-text-secondary">
                      OA: {room.attempt_summary.scores.total}% · Integrity:{" "}
                      {room.attempt_summary.scores.integrity}%
                    </div>
                  )}
                </div>

                {/* 4-Pillar Rubric Form */}
                <form onSubmit={handleSaveRubric} className="space-y-2.5">
                  <div className="font-bold text-[12px] uppercase tracking-wide text-he-text-secondary">
                    4-Pillar FaceCode Rubric
                  </div>
                  {(
                    [
                      { label: "Code Quality", val: codeQuality, set: setCodeQuality },
                      { label: "Communication", val: communication, set: setCommunication },
                      { label: "Problem Decomposition", val: decomposition, set: setDecomposition },
                      { label: "Debugging", val: debugging, set: setDebugging },
                    ] as const
                  ).map((p) => (
                    <div key={p.label} className="flex items-center justify-between">
                      <span className="font-medium">{p.label}</span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => p.set(n)}
                            className="p-0.5"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                n <= p.val
                                  ? "fill-amber-400 text-amber-500"
                                  : "text-slate-300"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  <textarea
                    rows={3}
                    value={rubricNotes}
                    onChange={(e) => setRubricNotes(e.target.value)}
                    placeholder="Panel evaluation notes..."
                    className="w-full p-2 text-[12px] rounded border border-he-border"
                  />
                  <button type="submit" className="w-full h-8 he-btn-primary text-[12px]">
                    Save Rubric Score
                  </button>
                  {rubricSavedMsg && (
                    <div className="text-he-green font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {rubricSavedMsg}
                    </div>
                  )}
                </form>

                {/* AI-Compiled Post-Interview Summary */}
                {aiSummary && (
                  <div className="p-3 rounded bg-emerald-50/70 border border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-he-text-primary inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-he-green" /> AI Post-Interview Summary
                      </span>
                      <span className="px-2 py-0.5 rounded bg-he-green text-white font-bold text-[11px]">
                        {aiSummary.recommendation}
                      </span>
                    </div>
                    <p className="text-[12px] text-he-text-primary leading-relaxed">
                      {aiSummary.executive_summary}
                    </p>
                    <div className="text-[10.5px] font-mono text-he-text-secondary">
                      Avg Rubric: {aiSummary.overall_rubric_avg}/5 · {aiSummary.provider}
                    </div>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Question Library Push Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-he-modal">
            <div className="h-[52px] bg-he-navy px-4 flex items-center justify-between text-white">
              <span className="font-semibold text-[14px]">Push Question to Live Session</span>
              <button onClick={() => setDrawerOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-he-border">
              {libraryQuestions.map((q) => (
                <div key={q.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-bold text-he-text-primary">{q.title}</div>
                    <div className="text-[11px] font-mono text-he-text-secondary uppercase mt-0.5">
                      {q.type} · {q.difficulty}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePushQuestion(q.id)}
                    className="px-3 h-8 he-btn-primary text-[12px] shrink-0"
                  >
                    Push Live
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
