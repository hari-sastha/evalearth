"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Sparkles,
  Code2,
  Video,
  Clock,
  Lock,
  ArrowRight,
  CheckCircle2,
  UserCheck,
} from "lucide-react";
import { EvalEarthLogo } from "@/components/EvalEarthLogo";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, DemoAccount } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const { user, login, register } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"recruiter" | "interviewer" | "candidate">("candidate");
  const [companyName, setCompanyName] = useState("");
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ accounts: DemoAccount[] }>("/api/auth/demo-accounts")
      .then((res) => setDemoAccounts(res.accounts))
      .catch(() => {
        setDemoAccounts([
          {
            role: "recruiter",
            label: "Recruiter Console",
            name: "Priya Nair",
            company: "NexaScale AI",
            email: "recruiter@evalearth.dev",
            password: "DemoPassword123!",
          },
          {
            role: "interviewer",
            label: "FaceCode Panel",
            name: "Arjun Mehta",
            company: "NexaScale AI",
            email: "panel@evalearth.dev",
            password: "DemoPassword123!",
          },
          {
            role: "candidate",
            label: "Candidate Workspace",
            name: "Aarav Sharma",
            company: "Verified Builder",
            email: "candidate@evalearth.dev",
            password: "DemoPassword123!",
          },
        ]);
      });
  }, []);

  useEffect(() => {
    if (!user) return;
    if (user.role === "recruiter") router.replace("/recruiter");
    else if (user.role === "interviewer") router.replace("/facecode/FC-8492-NEXA");
    else router.replace("/candidate");
  }, [user, router]);

  const routeForRole = (r: string) => {
    if (r === "recruiter") return "/recruiter";
    if (r === "interviewer") return "/facecode/FC-8492-NEXA";
    return "/candidate";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedUser =
        mode === "login"
          ? await login(email, password)
          : await register({
              email,
              password,
              name,
              role,
              company_name: role !== "candidate" ? companyName : undefined,
            });
      router.push(routeForRole(loggedUser.role));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (acc: DemoAccount) => {
    setError(null);
    setEmail(acc.email);
    setPassword(acc.password);
    setSubmitting(true);
    try {
      const loggedUser = await login(acc.email, acc.password);
      router.push(routeForRole(loggedUser.role));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Demo login failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-he-canvas">
      {/* Top HackerEarth-styled Navy Header */}
      <header className="h-[56px] bg-he-navy border-b border-he-navy-dark px-6 flex items-center justify-between">
        <EvalEarthLogo dark />
        <div className="flex items-center gap-4 text-[13px] text-slate-200">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-slate-300">
            <ShieldCheck className="w-4 h-4 text-[#1BA94C]" />
            Zero-Ghosting 120h SLA Verified
          </span>
          <a
            href="/u/aarav-dev"
            className="px-3 py-1.5 rounded bg-[#1F253D] hover:bg-slate-800 text-white text-[12px] font-medium border border-slate-600/50 transition"
          >
            Sample Verified Profile (/u/aarav-dev)
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Platform Value & HackerEarth + Proof-First Highlights */}
        <div className="lg:col-span-7 space-y-6 pt-2">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold uppercase tracking-wider bg-[#2C3454] text-white">
              <Sparkles className="w-3.5 h-3.5 text-[#1BA94C]" />
              Enterprise OA + FaceCode + Proof-First AI
            </span>
            <h1 className="mt-3 text-[28px] sm:text-[32px] font-bold tracking-tight text-he-text-primary leading-tight">
              Hire on Verified Code, AI Discipline & Live Problem Solving.
            </h1>
            <p className="mt-2.5 text-[14px] text-he-text-secondary leading-relaxed max-w-2xl">
              EvalEarth combines HackerEarth&apos;s battle-tested Assessments &amp; FaceCode live interview suite
              with transparent compensation, GitHub proof-of-work audits, AI-Collaboration telemetry, and a
              mandatory 5-day Zero-Ghosting SLA.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="he-card p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-he-text-primary">
                <Code2 className="w-4 h-4 text-he-blue" />
                Classic OA &amp; AI-Native Sandbox
              </div>
              <p className="mt-1.5 text-[12px] text-he-text-secondary leading-relaxed">
                Run strict anti-AI proctored coding/SQL tests or enable our local Ollama Copilot to score verification discipline.
              </p>
            </div>
            <div className="he-card p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-he-text-primary">
                <Video className="w-4 h-4 text-he-green" />
                FaceCode Live Interviews
              </div>
              <p className="mt-1.5 text-[12px] text-he-text-secondary leading-relaxed">
                Meeting &amp; Interview modes with real-time synced Monaco IDE, shared architecture diagram board, and dual panel chat.
              </p>
            </div>
            <div className="he-card p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-he-text-primary">
                <CheckCircle2 className="w-4 h-4 text-he-amber" />
                GitHub Proof &amp; Surprise Check
              </div>
              <p className="mt-1.5 text-[12px] text-he-text-secondary leading-relaxed">
                Filters boilerplate forks, verifies CI/tests, and triggers an end-of-test complexity probe to catch copy-paste proxies.
              </p>
            </div>
            <div className="he-card p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-he-text-primary">
                <Clock className="w-4 h-4 text-he-red" />
                5-Pitch Cap &amp; 120h SLA Engine
              </div>
              <p className="mt-1.5 text-[12px] text-he-text-secondary leading-relaxed">
                Candidates pitch at most 5 roles/week; recruiters commit to a live 5-day decision SLA tracked publicly.
              </p>
            </div>
          </div>

          {/* One-Click Demo Accounts Panel */}
          <div className="he-card p-4 border-l-4 border-l-he-blue">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-he-blue" />
                <h2 className="text-[13px] font-bold uppercase tracking-wide text-he-text-primary">
                  One-Click Demo Access (Seeded Environment)
                </h2>
              </div>
              <span className="text-[11px] font-mono text-he-text-secondary">pw: DemoPassword123!</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin(acc)}
                  className="text-left p-3 rounded border border-he-border bg-[#F8FAFC] hover:border-he-blue hover:bg-blue-50/40 transition group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-he-blue">
                      {acc.role}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-he-text-secondary group-hover:text-he-blue group-hover:translate-x-0.5 transition" />
                  </div>
                  <div className="mt-1 text-[13px] font-semibold text-he-text-primary">{acc.name}</div>
                  <div className="text-[11px] text-he-text-secondary truncate">{acc.email}</div>
                  <div className="mt-1 text-[11px] font-medium text-he-green">{acc.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Sign In / Create Account Card */}
        <div className="lg:col-span-5">
          <div className="he-card overflow-hidden">
            <div className="bg-he-navy px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-semibold text-white">
                  {mode === "login" ? "Sign in to EvalEarth" : "Create EvalEarth Account"}
                </h2>
                <p className="text-[12px] text-slate-300 mt-0.5">
                  Assessments, FaceCode &amp; Proof-First Workspace
                </p>
              </div>
              <Lock className="w-5 h-5 text-slate-300" />
            </div>

            <div className="p-6">
              <div className="flex border-b border-he-border mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className={`pb-2.5 px-4 text-[13px] font-semibold border-b-2 transition ${
                    mode === "login"
                      ? "border-he-blue text-he-blue"
                      : "border-transparent text-he-text-secondary hover:text-he-text-primary"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  className={`pb-2.5 px-4 text-[13px] font-semibold border-b-2 transition ${
                    mode === "register"
                      ? "border-he-blue text-he-blue"
                      : "border-transparent text-he-text-secondary hover:text-he-text-primary"
                  }`}
                >
                  Register
                </button>
              </div>

              {error && (
                <div className="mb-4 px-3.5 py-2.5 rounded bg-red-50 border border-red-200 text-he-red text-[12px] font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <>
                    <div>
                      <label className="block text-[12px] font-semibold text-he-text-primary mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Ananya Verma"
                        className="w-full h-9 px-3 text-[13px] rounded border border-he-border bg-white focus:outline-none focus:border-he-blue"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-semibold text-he-text-primary mb-1">
                        Account Role
                      </label>
                      <select
                        value={role}
                        onChange={(e) =>
                          setRole(e.target.value as "recruiter" | "interviewer" | "candidate")
                        }
                        className="w-full h-9 px-3 text-[13px] rounded border border-he-border bg-white focus:outline-none focus:border-he-blue"
                      >
                        <option value="candidate">Candidate (Take OAs &amp; Build Proof Profile)</option>
                        <option value="recruiter">Recruiter (Create Tests, Shortlist, Track SLA)</option>
                        <option value="interviewer">Interviewer (Run FaceCode Sessions)</option>
                      </select>
                    </div>
                    {role !== "candidate" && (
                      <div>
                        <label className="block text-[12px] font-semibold text-he-text-primary mb-1">
                          Company Name
                        </label>
                        <input
                          type="text"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="e.g. NexaScale AI"
                          className="w-full h-9 px-3 text-[13px] rounded border border-he-border bg-white focus:outline-none focus:border-he-blue"
                        />
                      </div>
                    )}
                  </>
                )}

                <div>
                  <label className="block text-[12px] font-semibold text-he-text-primary mb-1">
                    Work or Developer Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-9 px-3 text-[13px] rounded border border-he-border bg-white focus:outline-none focus:border-he-blue"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-he-text-primary mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full h-9 px-3 text-[13px] rounded border border-he-border bg-white focus:outline-none focus:border-he-blue"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 he-btn-primary flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting
                    ? "Authenticating..."
                    : mode === "login"
                    ? "Sign In to Workspace"
                    : "Create Account"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
