import React from "react";

export function EvalEarthLogo({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="w-8 h-8 rounded bg-[#1BA94C] flex items-center justify-center shadow-sm">
        <span className="font-mono font-bold text-white text-sm tracking-tighter">E/</span>
      </div>
      <div className="leading-none">
        <div
          className={`text-[16px] font-bold tracking-tight ${
            dark ? "text-white" : "text-[#1E293B]"
          }`}
        >
          Eval<span className="text-[#1BA94C]">Earth</span>
        </div>
        <div
          className={`text-[10px] font-medium tracking-wider uppercase ${
            dark ? "text-slate-300" : "text-[#64748B]"
          }`}
        >
          Proof-First Assessments
        </div>
      </div>
    </div>
  );
}
