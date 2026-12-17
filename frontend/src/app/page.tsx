"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function HomePage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (user.role === "recruiter") {
      router.replace("/recruiter");
    } else if (user.role === "interviewer") {
      router.replace("/facecode/FC-8492-NEXA");
    } else {
      router.replace("/candidate");
    }
  }, [user, loading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-he-canvas">
      <div className="text-[13px] font-medium text-he-text-secondary">
        Loading EvalEarth workspace...
      </div>
    </div>
  );
}
