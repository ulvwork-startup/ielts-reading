"use client";

import { CartesianGrid, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useSyncExternalStore } from "react";
import type { BandPoint } from "@/db/dashboard";

const REDUCE = "(prefers-reduced-motion: reduce)";
/** Charts draw in once, unless the user asked for less motion. */
function useAnimate() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(REDUCE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => !window.matchMedia(REDUCE).matches,
    () => false,
  );
}

const ACCENT = "var(--accent)";
const MUTED = "var(--muted)";
const LINE = "var(--border)";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** One series: estimated band over time. Placement results are circles, mock tests squares. */
export function BandTrend({ points, target }: { points: BandPoint[]; target: number | null }) {
  const animate = useAnimate();
  const data = points.map((p, i) => ({ ...p, i, label: fmtDate(p.date) }));
  // Usually bands 3–9; extend down when a result is lower so no point falls off the chart.
  const low = Math.min(3, Math.floor(Math.min(...points.map((p) => p.band))));
  const ticks = Array.from({ length: 9 - low + 1 }, (_, k) => low + k);
  return (
    <div className="h-56" data-testid="band-trend" aria-label={`Estimated band over time: ${points.map((p) => `${p.band} (${p.source})`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: -16 }}>
          <CartesianGrid stroke={LINE} strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: MUTED, fontSize: 12 }} tickLine={false} axisLine={{ stroke: LINE }} />
          <YAxis domain={[low, 9]} ticks={ticks} tick={{ fill: MUTED, fontSize: 12 }} tickLine={false} axisLine={false} />
          {target !== null && (
            <ReferenceLine y={target} stroke={MUTED} strokeDasharray="4 4" label={{ value: `Target ${target.toFixed(1)}`, fill: MUTED, fontSize: 12, position: "insideTopRight" }} />
          )}
          <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 13, boxShadow: "var(--shadow-float)", color: "var(--text)" }}
            formatter={(v, _n, item) => [`Band ${Number(v).toFixed(1)}`, (item.payload as BandPoint).source === "mock" ? "Mock test" : "Placement test"]}
            labelFormatter={(l) => String(l)}
          />
          <Line
            type="linear"
            dataKey="band"
            stroke={ACCENT}
            strokeWidth={2.5}
            isAnimationActive={animate}
            animationDuration={900}
            animationEasing="ease-out"
            dot={(props) => {
              const { cx, cy, payload, index } = props as { cx: number; cy: number; payload: BandPoint; index: number };
              return payload.source === "mock" ? (
                <rect key={index} className="trend-dot" x={cx - 5} y={cy - 5} width={10} height={10} rx={2} fill={ACCENT} stroke="var(--surface)" strokeWidth={2} />
              ) : (
                <circle key={index} className="trend-dot" cx={cx} cy={cy} r={5} fill={ACCENT} stroke="var(--surface)" strokeWidth={2} />
              );
            }}
            activeDot={{ r: 7 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SkillRadar({ data }: { data: { label: string; value: number; attempts: number }[] }) {
  const animate = useAnimate();
  return (
    <div className="h-72" data-testid="skill-radar" aria-label={`Sub-skill mastery: ${data.map((d) => `${d.label} ${d.attempts ? `${d.value}%` : "no data"}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="62%" margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
          <PolarGrid stroke={LINE} />
          <PolarAngleAxis dataKey="label" tick={{ fill: MUTED, fontSize: 12 }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Tooltip
            contentStyle={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, fontSize: 13, boxShadow: "var(--shadow-float)", color: "var(--text)" }}
            formatter={(v, _n, item) => [(item.payload as { attempts: number }).attempts ? `${v}% (${(item.payload as { attempts: number }).attempts} answers)` : "No answers yet", "Mastery"]}
          />
          <Radar dataKey="value" stroke={ACCENT} fill={ACCENT} fillOpacity={0.16} strokeWidth={2} isAnimationActive={animate} animationDuration={900} animationEasing="ease-out" />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
