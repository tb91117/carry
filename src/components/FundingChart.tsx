"use client";

import { useEffect, useRef, useState } from "react";
import { pct } from "@/lib/format";

/**
 * Phoenix hourly funding for the last 7 days, as APR. Bars above zero: longs
 * pay shorts; below: shorts pay longs. Dashed lines mark other venues' current APR.
 */
export function FundingChart({
  history,
  refs,
}: {
  history: [number, number][];
  refs: { label: string; aprPct: number }[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the container's real width so text stays at its true pixel size on phones.
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!history.length) return <p className="text-sm text-ink-3">No funding history for this market yet.</p>;

  const W = width;
  const H = width < 500 ? 200 : 220;
  const padL = 44;
  const padR = 8;
  const padT = 10;
  const padB = 22;
  const apr = history.map(([, r]) => r * 24 * 365);
  const all = [...apr, ...refs.map((r) => r.aprPct), 0];
  // Clip extreme spikes so normal hours stay readable; tooltip shows the true value.
  const sorted = [...apr].map(Math.abs).sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  const cap = Math.max(p95 * 1.6, ...refs.map((r) => Math.abs(r.aprPct) * 1.2), 5);
  const max = Math.min(Math.max(...all), cap);
  const min = Math.max(Math.min(...all), -cap);
  const y = (v: number) => padT + ((max - Math.max(min, Math.min(max, v))) / (max - min || 1)) * (H - padT - padB);
  const bw = (W - padL - padR) / apr.length;
  // Round-number gridlines (1, 2, 2.5, 5 × 10^k) inside the visible range.
  const rough = (max - min) / 4 || 1;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rough) ?? 10 * mag;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
  const day = (ts: number) => new Date(ts * 1000).toLocaleDateString(undefined, { weekday: "short" });
  const dayStarts = history.map(([ts], i) => ({ ts, i })).filter(({ ts }) => new Date(ts * 1000).getHours() === 0);
  // Reference labels: keep at least 12px apart so close rates don't overprint each other.
  const refLabels = refs
    .map((r) => ({ ...r, ly: y(r.aprPct) - 3 }))
    .sort((a, b) => a.ly - b.ly)
    .map((r, i, arr) => {
      if (i > 0 && r.ly - arr[i - 1].ly < 13) r.ly = arr[i - 1].ly + 13;
      r.ly = Math.max(padT + 9, Math.min(H - padB - 2, r.ly));
      return r;
    });

  return (
    <div className="relative" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Phoenix hourly funding, last 7 days, as APR">
        {ticks.map((t, ti) => (
          <g key={`${t}-${ti}`}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth={1} />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--text-muted)">
              {t}%
            </text>
          </g>
        ))}
        <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="var(--text-muted)" strokeWidth={1} />
        {apr.map((v, i) => {
          const top = Math.min(y(v), y(0));
          const h = Math.max(1, Math.abs(y(v) - y(0)));
          return (
            <rect
              key={i}
              x={padL + i * bw + 0.5}
              y={top}
              width={Math.max(1, bw - 1)}
              height={h}
              fill={v >= 0 ? "var(--series-short)" : "var(--series-long)"}
              opacity={hover == null || hover === i ? 1 : 0.55}
            />
          );
        })}
        {refLabels.map((r) => (
          <g key={r.label}>
            <line x1={padL} x2={W - padR} y1={y(r.aprPct)} y2={y(r.aprPct)} stroke="var(--accent)" strokeDasharray="4 4" strokeWidth={1} />
            <text
              x={W - padR - 2}
              y={r.ly}
              textAnchor="end"
              fontSize={11}
              fill="var(--text-secondary, var(--text-muted))"
              stroke="var(--surface-1, var(--bg))"
              strokeWidth={3}
              paintOrder="stroke"
            >
              {r.label} now {pct(r.aprPct, 1)}
            </text>
          </g>
        ))}
        {dayStarts.map(({ ts, i }) => (
          <text key={ts} x={padL + i * bw} y={H - 6} fontSize={11} fill="var(--text-muted)">
            {day(ts)}
          </text>
        ))}
        {/* Hit targets wider than the bars */}
        {apr.map((_, i) => (
          <rect
            key={`h${i}`}
            x={padL + i * bw}
            y={padT}
            width={bw}
            height={H - padT - padB}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {hover != null && (
        <div className="absolute top-1 left-14 rounded-md border border-border bg-surface-2 px-2 py-1 text-xs pointer-events-none">
          {new Date(history[hover][0] * 1000).toLocaleString()} · {pct(apr[hover], 1)} APR (
          {history[hover][1].toFixed(4)}% that hour) · {apr[hover] >= 0 ? "longs paid shorts" : "shorts paid longs"}
        </div>
      )}
      <div className="flex flex-wrap gap-4 text-xs text-ink-2 mt-1">
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: "var(--series-short)" }} /> Longs pay shorts
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: "var(--series-long)" }} /> Shorts pay longs
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-4 border-t border-dashed" style={{ borderColor: "var(--accent)" }} /> Other venue, current
        </span>
      </div>
    </div>
  );
}
