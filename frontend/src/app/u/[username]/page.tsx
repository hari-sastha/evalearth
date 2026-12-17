"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  Award,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { EvalEarthLogo } from "@/components/EvalEarthLogo";
import { apiFetch } from "@/lib/api";
import { GitHubAudit, SkillBadge } from "@/lib/types";

interface PublicProfileResponse {
  user: {
    name: string;
    username: string;
    avatar_initials: string;
  };
  profile: {
    headline: string;
    location: string;
    experience_years: number;
    bio: string;
    github_username: string;
    composite_proof_score: number;
    verified_skills: SkillBadge[];
    github_audit: GitHubAudit;
  };
  verified_assessments: {
    assessment_title: string;
    company_name: string;
    mode: string;
    total_score: number;
    ai_collab_score: number;
    integrity_score: number;
    surprise_verdict: string;
    submitted_at: string;
  }[];
}

export default function PublicVerifiedPortfolioPage() {
  const params = useParams<{ username: string }>();
  const [data, setData] = useState<PublicProfileResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!params.username) return;
    apiFetch<PublicProfileResponse>(`/api/talent/profile/${params.username}`)
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof Error ? err.message : "Profile not found"));
  }, [params.username]);

  const handleCopy = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard?.writeText(window.location.href).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-he-canvas">
      <header className="h-[56px] bg-he-navy px-6 flex items-center justify-between text-white">
        <EvalEarthLogo dark />
        <div className="flex items-center gap-3 text-[13px]">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 rounded bg-he-navy-dark hover:bg-slate-800 border border-slate-600/50 text-[12px] inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            {copied ? "Copied Link!" : "Share Verified Portfolio"}
          </button>
          <a href="/login" className="text-slate-200 hover:text-white font-medium">
            Sign In
          </a>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5 flex-1">
        {error && (
          <div className="he-card p-6 text-he-red text-[14px] font-medium">{error}</div>
        )}

        {!data && !error && (
          <div className="he-card p-6 text-[13px] text-he-text-secondary">
            Loading verified developer profile...
          </div>
        )}

        {data && (
          <>
            {/* Profile Hero Card */}
            <div className="he-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-full bg-he-navy text-white flex items-center justify-center font-bold text-[18px] shrink-0">
                  {data.user.avatar_initials}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-[22px] font-bold text-he-text-primary">{data.user.name}</h1>
                    <span className="font-mono text-[12px] text-he-text-secondary">
                      @{data.user.username}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-he-green border border-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" /> Proof-Verified
                    </span>
                  </div>
                  <div className="text-[14px] font-medium text-he-text-primary mt-0.5">
                    {data.profile.headline}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[12px] text-he-text-secondary mt-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> {data.profile.location}
                    </span>
                    <span>• {data.profile.experience_years} yrs experience</span>
                    {data.profile.github_username && (
                      <span className="inline-flex items-center gap-1 font-mono text-he-blue">
                        <GitBranch className="w-3.5 h-3.5" /> github.com/{data.profile.github_username}
                      </span>
                    )}
                  </div>
                  {data.profile.bio && (
                    <p className="mt-2.5 text-[13px] text-he-text-secondary max-w-2xl leading-relaxed">
                      {data.profile.bio}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-5 py-4 rounded bg-[#F8FAFC] border border-he-border text-center shrink-0">
                <div className="text-[11px] font-bold uppercase tracking-wide text-he-text-secondary">
                  Composite Proof Score
                </div>
                <div className="mt-1 text-[30px] font-bold font-mono text-he-green flex items-center justify-center gap-1.5">
                  <Award className="w-6 h-6" />
                  {data.profile.composite_proof_score}
                </div>
                <div className="text-[11px] text-he-text-secondary">
                  GitHub + OA + AI Collab
                </div>
              </div>
            </div>

            {/* SkillsGraph Radar + GitHub Proof Audit */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 he-card p-5">
                <h2 className="text-[14px] font-bold text-he-text-primary mb-2">
                  SkillsGraph Radar
                </h2>
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={data.profile.verified_skills}>
                      <PolarGrid stroke="#E2E8F0" />
                      <PolarAngleAxis dataKey="skill" tick={{ fontSize: 11, fill: "#1E293B" }} />
                      <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                      <Radar
                        name="Verified Score"
                        dataKey="score"
                        stroke="#2F5BEA"
                        fill="#2F5BEA"
                        fillOpacity={0.28}
                      />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {data.profile.verified_skills.map((s) => (
                    <span
                      key={s.skill}
                      className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-he-border text-[11px]"
                    >
                      <strong>{s.skill}</strong>: {s.score} ({s.verified_via})
                    </span>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7 he-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[14px] font-bold text-he-text-primary flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-he-blue" />
                    GitHub Proof-of-Work Audit
                  </h2>
                  <span className="font-mono text-[14px] font-bold text-he-green">
                    {data.profile.github_audit?.github_proof_score ?? 0} / 100
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-2.5 rounded bg-[#F8FAFC] border border-he-border">
                    <div className="text-[10.5px] uppercase text-he-text-secondary">Repos Audited</div>
                    <div className="font-mono text-[16px] font-bold">
                      {data.profile.github_audit?.repos_analyzed ?? 0}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-[#F8FAFC] border border-he-border">
                    <div className="text-[10.5px] uppercase text-he-text-secondary">Forks Filtered</div>
                    <div className="font-mono text-[16px] font-bold">
                      {data.profile.github_audit?.filtered_forks ?? 0}
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-[#F8FAFC] border border-he-border">
                    <div className="text-[10.5px] uppercase text-he-text-secondary">Tests / CI</div>
                    <div className="font-mono text-[16px] font-bold text-he-green">
                      {data.profile.github_audit?.tests_ci_signals ?? 0}
                    </div>
                  </div>
                </div>

                <p className="text-[12.5px] text-he-text-secondary">
                  {data.profile.github_audit?.summary}
                </p>

                <div className="space-y-2.5">
                  {(data.profile.github_audit?.top_repos || []).map((repo) => (
                    <div
                      key={repo.name}
                      className="p-3 rounded border border-he-border bg-white flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <a
                            href={repo.url}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-[13px] font-bold text-he-blue hover:underline inline-flex items-center gap-1"
                          >
                            {repo.name} <ExternalLink className="w-3 h-3" />
                          </a>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10.5px] font-mono">
                            {repo.language}
                          </span>
                          {repo.has_tests && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-he-green text-[10.5px] font-semibold">
                              Tests
                            </span>
                          )}
                          {repo.has_ci && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-he-blue text-[10.5px] font-semibold">
                              CI
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-he-text-secondary mt-1">
                          {repo.description}
                        </p>
                      </div>
                      <div className="text-right font-mono text-[12px] text-he-text-secondary shrink-0">
                        <div className="inline-flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-he-amber" /> {repo.stars}
                        </div>
                        <div className="text-[11px]">{repo.commits_90d} commits/90d</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Verified Assessment & AI-Sandbox Badges */}
            <div className="he-card p-5 space-y-3">
              <h2 className="text-[14px] font-bold text-he-text-primary">
                Verified Assessment &amp; AI-Sandbox Credentials
              </h2>
              {data.verified_assessments.length === 0 ? (
                <p className="text-[13px] text-he-text-secondary">
                  No evaluated assessments published yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data.verified_assessments.map((va, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded border border-he-border bg-[#F8FAFC] flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-[11px] font-semibold text-he-text-secondary">
                          {va.company_name} ·{" "}
                          {va.mode === "ai_sandbox" ? "AI-Native Sandbox" : "Classic OA"}
                        </div>
                        <div className="text-[14px] font-bold text-he-text-primary mt-0.5">
                          {va.assessment_title}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px]">
                          <span className="inline-flex items-center gap-1 text-he-green font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Integrity {va.integrity_score}%
                          </span>
                          {va.ai_collab_score > 0 && (
                            <span className="inline-flex items-center gap-1 text-he-blue font-semibold">
                              <Sparkles className="w-3.5 h-3.5" /> AI Collab {va.ai_collab_score}%
                            </span>
                          )}
                          <span className="text-he-text-secondary">• {va.surprise_verdict}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-[22px] font-bold text-he-blue">
                          {va.total_score}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
