"use client";

import React, { useRef, useState } from "react";
import {
  Square,
  Database,
  ArrowRight,
  Type,
  Pencil,
  Undo2,
  Trash2,
  MousePointer,
} from "lucide-react";

export interface DiagramElement {
  id: string;
  type: "box" | "cylinder" | "arrow" | "text" | "freehand";
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  label?: string;
  points?: { x: number; y: number }[];
}

interface Props {
  elements: DiagramElement[];
  onChange: (next: DiagramElement[]) => void;
}

type Tool = "select" | "box" | "cylinder" | "arrow" | "text" | "freehand";

export function DiagramBoard({ elements, onChange }: Props) {
  const [tool, setTool] = useState<Tool>("box");
  const [labelInput, setLabelInput] = useState("Service");
  const [drawingArrow, setDrawingArrow] = useState<{ x1: number; y1: number } | null>(null);
  const [freehandPts, setFreehandPts] = useState<{ x: number; y: number }[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const dragOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const svgRef = useRef<SVGSVGElement | null>(null);

  const getCoords = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
    };
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = getCoords(e);
    if (tool === "box" || tool === "cylinder") {
      const next: DiagramElement = {
        id: `el_${Date.now()}`,
        type: tool,
        x: Math.max(10, pt.x - 65),
        y: Math.max(10, pt.y - 30),
        w: 130,
        h: tool === "cylinder" ? 68 : 58,
        label: labelInput.trim() || (tool === "cylinder" ? "Database" : "Service"),
      };
      onChange([...elements, next]);
    } else if (tool === "text") {
      const next: DiagramElement = {
        id: `el_${Date.now()}`,
        type: "text",
        x: pt.x,
        y: pt.y,
        label: labelInput.trim() || "Note",
      };
      onChange([...elements, next]);
    } else if (tool === "arrow") {
      setDrawingArrow({ x1: pt.x, y1: pt.y });
    } else if (tool === "freehand") {
      setFreehandPts([pt]);
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = getCoords(e);
    if (tool === "select" && dragId) {
      const updated = elements.map((el) =>
        el.id === dragId
          ? {
              ...el,
              x: Math.max(0, pt.x - dragOffset.current.dx),
              y: Math.max(0, pt.y - dragOffset.current.dy),
            }
          : el
      );
      onChange(updated);
    } else if (tool === "freehand" && freehandPts) {
      setFreehandPts((prev) => (prev ? [...prev, pt] : [pt]));
    }
  };

  const handleSvgMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = getCoords(e);
    if (dragId) {
      setDragId(null);
      return;
    }
    if (tool === "arrow" && drawingArrow) {
      if (Math.hypot(pt.x - drawingArrow.x1, pt.y - drawingArrow.y1) > 12) {
        const next: DiagramElement = {
          id: `el_${Date.now()}`,
          type: "arrow",
          x1: drawingArrow.x1,
          y1: drawingArrow.y1,
          x2: pt.x,
          y2: pt.y,
          label: labelInput.trim() && labelInput !== "Service" ? labelInput.trim() : "",
        };
        onChange([...elements, next]);
      }
      setDrawingArrow(null);
    } else if (tool === "freehand" && freehandPts && freehandPts.length > 1) {
      const next: DiagramElement = {
        id: `el_${Date.now()}`,
        type: "freehand",
        points: freehandPts,
      };
      onChange([...elements, next]);
      setFreehandPts(null);
    }
  };

  const startDragNode = (e: React.MouseEvent, el: DiagramElement) => {
    if (tool !== "select") return;
    e.stopPropagation();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    dragOffset.current = { dx: mx - (el.x || 0), dy: my - (el.y || 0) };
    setDragId(el.id);
  };

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Diagram Toolbar */}
      <div className="px-3 py-2 bg-[#F8FAFC] border-b border-he-border flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "select", label: "Move", icon: MousePointer },
            { id: "box", label: "Box", icon: Square },
            { id: "cylinder", label: "DB", icon: Database },
            { id: "arrow", label: "Arrow", icon: ArrowRight },
            { id: "text", label: "Text", icon: Type },
            { id: "freehand", label: "Draw", icon: Pencil },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTool(t.id)}
            className={`px-2 py-1 rounded text-[11.5px] font-medium inline-flex items-center gap-1 border ${
              tool === t.id
                ? "bg-he-blue text-white border-he-blue"
                : "bg-white text-he-text-primary border-he-border hover:bg-slate-50"
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}

        <input
          value={labelInput}
          onChange={(e) => setLabelInput(e.target.value)}
          placeholder="Node label..."
          className="h-7 px-2 text-[11.5px] rounded border border-he-border bg-white w-28 ml-1"
        />

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => elements.length > 0 && onChange(elements.slice(0, -1))}
            className="p-1.5 rounded border border-he-border bg-white hover:bg-slate-50 text-he-text-secondary"
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChange([])}
            className="p-1.5 rounded border border-he-border bg-white hover:bg-red-50 text-he-red"
            title="Clear Board"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* SVG Interactive Whiteboard */}
      <div className="flex-1 relative overflow-hidden bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] [background-size:18px_18px]">
        <svg
          ref={svgRef}
          onMouseDown={handleSvgMouseDown}
          onMouseMove={handleSvgMouseMove}
          onMouseUp={handleSvgMouseUp}
          className="w-full h-full cursor-crosshair select-none"
        >
          <defs>
            <marker
              id="fc-arrowhead"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 8 3.5, 0 7" fill="#2C3454" />
            </marker>
          </defs>

          {elements.map((el) => {
            if (el.type === "box") {
              const x = el.x || 40;
              const y = el.y || 40;
              const w = el.w || 130;
              const h = el.h || 58;
              return (
                <g
                  key={el.id}
                  onMouseDown={(e) => startDragNode(e, el)}
                  className={tool === "select" ? "cursor-move" : ""}
                >
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={6}
                    fill="#FFFFFF"
                    stroke="#2F5BEA"
                    strokeWidth={1.8}
                  />
                  <text
                    x={x + w / 2}
                    y={y + h / 2}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={12}
                    fontWeight={600}
                    fill="#1E293B"
                  >
                    {(el.label || "").split("\n")[0]}
                  </text>
                </g>
              );
            }

            if (el.type === "cylinder") {
              const x = el.x || 60;
              const y = el.y || 60;
              const w = el.w || 130;
              const h = el.h || 68;
              const ry = 10;
              return (
                <g
                  key={el.id}
                  onMouseDown={(e) => startDragNode(e, el)}
                  className={tool === "select" ? "cursor-move" : ""}
                >
                  <path
                    d={`M ${x} ${y + ry} L ${x} ${y + h - ry} A ${w / 2} ${ry} 0 0 0 ${
                      x + w
                    } ${y + h - ry} L ${x + w} ${y + ry} Z`}
                    fill="#F8FAFC"
                    stroke="#1BA94C"
                    strokeWidth={1.8}
                  />
                  <ellipse
                    cx={x + w / 2}
                    cy={y + ry}
                    rx={w / 2}
                    ry={ry}
                    fill="#ECFDF5"
                    stroke="#1BA94C"
                    strokeWidth={1.8}
                  />
                  <text
                    x={x + w / 2}
                    y={y + h / 2 + 4}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={12}
                    fontWeight={600}
                    fill="#1E293B"
                  >
                    {(el.label || "").split("\n")[0]}
                  </text>
                </g>
              );
            }

            if (el.type === "arrow") {
              const x1 = el.x1 || 0;
              const y1 = el.y1 || 0;
              const x2 = el.x2 || 60;
              const y2 = el.y2 || 60;
              return (
                <g key={el.id}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#2C3454"
                    strokeWidth={2}
                    markerEnd="url(#fc-arrowhead)"
                  />
                  {el.label && (
                    <text
                      x={(x1 + x2) / 2}
                      y={(y1 + y2) / 2 - 6}
                      textAnchor="middle"
                      fontSize={10.5}
                      fontFamily="monospace"
                      fill="#475569"
                    >
                      {el.label}
                    </text>
                  )}
                </g>
              );
            }

            if (el.type === "text") {
              return (
                <text
                  key={el.id}
                  x={el.x || 40}
                  y={el.y || 40}
                  onMouseDown={(e) => startDragNode(e, el)}
                  fontSize={13}
                  fontWeight={600}
                  fill="#1E293B"
                  className={tool === "select" ? "cursor-move" : ""}
                >
                  {el.label}
                </text>
              );
            }

            if (el.type === "freehand" && el.points?.length) {
              const d = el.points
                .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`)
                .join(" ");
              return (
                <path
                  key={el.id}
                  d={d}
                  fill="none"
                  stroke="#2F5BEA"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            }

            return null;
          })}

          {freehandPts && freehandPts.length > 1 && (
            <path
              d={freehandPts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")}
              fill="none"
              stroke="#2F5BEA"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
