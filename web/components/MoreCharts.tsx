"use client";
// 누적 막대, 100% 막대, 영역, 누적 영역, 산점도, 히스토그램, 트리맵, 히트맵, 방사형
import { useId, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { fitProblem, fmtFull, histBins, treemapTiles, type ChartModel, type ChartType } from "@/lib/core.ts";
import { clip, clipMid, color, textW, ticks } from "@/lib/draw.ts";

export type MoreType = Exclude<ChartType, "bar" | "line" | "donut" | "table">;
type P = { model: ChartModel; type: MoreType; w: number; h: number; fmt: (n: number) => string; label: string; mini: boolean };
type TipRow = { c?: string; name: string; value: string };
type Tip = { left: number; top: number; title: string; rows: TipRow[] };

export function MoreChart(p: P) {
  const bad = fitProblem(p.model, p.type);
  if (bad?.hard) return p.mini ? null : <p className="muted pad">{bad.reason}</p>;
  switch (p.type) {
    case "stack": case "stack100": return <Stacked {...p} />;
    case "area": case "stackarea": return <Area {...p} />;
    case "scatter": return <Scatter {...p} />;
    case "hist": return <Hist {...p} />;
    case "treemap": return <Treemap {...p} />;
    case "heatmap": return <Heatmap {...p} />;
    case "radar": return <Radar {...p} />;
  }
}

function Legend({ names }: { names: string[] }) {
  return names.length < 2 ? null : <ul className="legend">{names.map((s, i) => <li key={s}><i style={{ background: color(i) }} />{s}</li>)}</ul>;
}

/** 그림 + 손가락·마우스·화살표 키로 값 보기 */
function Frame({ w, h, label, mini, n, tip, locate, legend, foot, children }: {
  w: number; h: number; label: string; mini: boolean; n: number; tip: (i: number) => Tip; locate: (x: number, y: number) => number | null; legend?: string[]; foot?: string; children: (at: number | null) => ReactNode;
}) {
  const [at, setAt] = useState<number | null>(null);
  const uid = useId();
  if (mini) return <svg width={w} height={h} role="img" aria-label={label}>{children(null)}</svg>;
  const move = (e: PointerEvent<SVGSVGElement>) => { const b = e.currentTarget.getBoundingClientRect(), i = locate(e.clientX - b.left, e.clientY - b.top); setAt(i === null || i < 0 || i >= n ? null : i); };
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); setAt(at === null ? 0 : Math.max(0, Math.min(n - 1, at + d))); }
    if (e.key === "Escape") setAt(null);
  };
  const t = at === null ? null : tip(at);
  return (
    <>
      {legend && <Legend names={legend} />}
      <div className="plot" tabIndex={0} role="group" aria-label={`${label} 화살표 키로 값을 볼 수 있어요.`} aria-describedby={uid} onKeyDown={keys} onBlur={() => setAt(null)}>
        <svg width={w} height={h} aria-hidden="true" onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}>{children(at)}</svg>
        {t && (
          <div className="tip" style={{ left: Math.max(90, Math.min(w - 90, t.left)), top: t.top }}>
            <b>{t.title}</b>
            {t.rows.map((r, i) => <p key={i}>{r.c && <i style={{ background: r.c }} />}<span>{r.name}</span><strong>{r.value}</strong></p>)}
          </div>
        )}
        <span id={uid} className="sr" aria-live="polite">{t && `${t.title}: ${t.rows.map((r) => `${r.name} ${r.value}`).join(", ")}`}</span>
      </div>
      {foot && <p className="axis-note">{foot}</p>}
    </>
  );
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const longestOf = (labels: string[], size = 13) => labels.slice(0, 200).reduce((n, l) => Math.max(n, textW(l, size)), 0);

/* 세로 눈금선과 글자 */
function YGrid({ yt, Y, left, right, w, fmt }: { yt: number[]; Y: (v: number) => number; left: number; right: number; w: number; fmt: (n: number) => string }) {
  return <>{yt.map((t) => <g key={t}><line x1={left} x2={w - right} y1={Y(t)} y2={Y(t)} className={t === yt[0] ? "base" : "grid"} /><text x={left - 8} y={Y(t) + 4} textAnchor="end" className="tick">{fmt(t)}</text></g>)}</>;
}
function XLabels({ labels, X, slot, y, w }: { labels: string[]; X: (i: number) => number; slot: number; y: number; w: number }) {
  const every = Math.max(1, Math.ceil((Math.min(longestOf(labels, 12), 90) + 14) / slot));
  return <>{labels.map((l, i) => i % every === 0 && <text key={i} x={X(i)} y={y} textAnchor={textW(l, 12) / 2 > X(i) ? "start" : X(i) + textW(l, 12) / 2 > w ? "end" : "middle"} className="tick">{clip(l, 90, 12)}</text>)}</>;
}

function Stacked({ model: m, type, w, h, fmt, label, mini }: P) {
  const full = type === "stack100", n = m.labels.length;
  const totals = m.labels.map((_, i) => sum(m.series.map((s) => s.values[i] ?? 0)));
  const share = (v: number, i: number) => (full ? (totals[i] ? v / totals[i] : 0) : v);
  const f = full ? (v: number) => `${Math.round(v * 100)}%` : fmt;
  const yt = full ? [0, 0.25, 0.5, 0.75, 1] : ticks(0, totals.reduce((a, b) => Math.max(a, b), 0), mini ? 2 : 4), top1 = yt[yt.length - 1];
  const tipRows = (i: number): TipRow[] => [...m.series.map((s, j) => ({ c: color(j), name: s.name, value: s.values[i] === null ? "값 없음" : `${fmtFull(s.values[i]!)}${totals[i] ? ` (${pct(s.values[i]! / totals[i])})` : ""}` })), { name: "합계", value: fmtFull(Number(totals[i].toPrecision(15))) }];
  const seg = (i: number, rect: (from: number, to: number, j: number) => ReactNode) => { let acc = 0; return m.series.map((s, j) => { const v = share(s.values[i] ?? 0, i), a = acc; acc += v; return v > 0 ? rect(a, acc, j) : null; }); };
  const axisW = yt.reduce((a, t) => Math.max(a, textW(f(t), 12)), 0) + 10, longest = longestOf(m.labels);
  const names = m.series.map((s) => s.name);

  if (m.xType !== "date" && !mini && (n > 14 || longest > (w - axisW) / n - 6)) {
    const row = 34, lw = Math.min(longest + 12, w * 0.4), vw = full ? 8 : totals.reduce((a, t) => Math.max(a, textW(fmt(t), 12)), 0) + 12;
    const X = (v: number) => lw + (v / top1) * (w - lw - vw), H = n * row + 8;
    return (
      <Frame {...{ w, h: H, label, mini, n, legend: names }} locate={(_, y) => Math.floor((y - 4) / row)} tip={(i) => ({ left: w / 2, top: 4 + i * row, title: m.labels[i], rows: tipRows(i) })}>
        {(at) => <>
          {at !== null && <rect x="0" y={4 + at * row} width={w} height={row} rx="6" className="hover" />}
          {m.labels.map((l, i) => <g key={i}>
            <text x="4" y={4 + i * row + row / 2 + 4.5} className="cat">{clipMid(l, lw - 10)}</text>
            {seg(i, (a, b, j) => <rect key={j} x={X(a)} y={4 + i * row + 7} width={X(b) - X(a)} height={row - 14} rx="2" fill={color(j)} className="seg" />)}
            {!full && <text x={X(totals[i]) + 6} y={4 + i * row + row / 2 + 4} className="val">{fmt(totals[i])}</text>}
          </g>)}
          <line x1={lw} x2={lw} y1="4" y2={H - 4} className="base" />
        </>}
      </Frame>
    );
  }
  const left = mini ? 4 : axisW, right = 6, top = mini ? 8 : 22, bottom = mini ? 6 : 28, band = (w - left - right) / n, ph = h - top - bottom;
  const Y = (v: number) => top + (1 - v / top1) * ph, X = (i: number) => left + band * (i + 0.5), bw = Math.max(0.6, Math.min(44, band * 0.7));
  return (
    <Frame {...{ w, h, label, mini, n, legend: names }} locate={(x) => Math.floor((x - left) / band)} tip={(i) => ({ left: X(i), top, title: m.labels[i], rows: tipRows(i) })}>
      {(at) => <>
        {!mini && <YGrid {...{ yt, Y, left, right, w, fmt: f }} />}
        {!mini && <XLabels labels={m.labels} X={X} slot={band} y={h - 8} w={w} />}
        {at !== null && <rect x={left + band * at} y={top} width={band} height={ph} rx="6" className="hover" />}
        {m.labels.map((_, i) => <g key={i}>{seg(i, (a, b, j) => <rect key={j} x={X(i) - bw / 2} y={Y(b)} width={bw} height={Y(a) - Y(b)} rx={bw > 8 ? 2 : 0} fill={color(j)} className={bw > 5 ? "seg" : ""} />)}</g>)}
      </>}
    </Frame>
  );
}

function Area({ model: m, type, w, h, fmt, label, mini }: P) {
  const stacked = type === "stackarea", n = m.labels.length;
  const totals = m.labels.map((_, i) => sum(m.series.map((s) => s.values[i] ?? 0)));
  const max = stacked ? totals.reduce((a, b) => Math.max(a, b), 0) : m.series.reduce((a, s) => s.values.reduce<number>((x, v) => Math.max(x, v ?? 0), a), 0);
  const yt = ticks(0, max, mini ? 2 : 4), top1 = yt[yt.length - 1];
  const left = mini ? 4 : yt.reduce((a, t) => Math.max(a, textW(fmt(t), 12)), 0) + 10, right = mini ? 4 : 12, top = mini ? 8 : 22, bottom = mini ? 6 : 28;
  const slot = (w - left - right - 8) / Math.max(1, n - 1), X = (i: number) => (n === 1 ? (left + w - right) / 2 : left + 4 + i * slot), Y = (v: number) => top + (1 - v / top1) * (h - top - bottom);
  const acc = m.labels.map(() => 0);
  const layers = m.series.map((s) => {
    // 빈 칸은 겹친 영역에서는 끊고, 쌓을 때는 0으로 둔다(경고로 알림)
    const runs: { i: number; a: number; b: number }[][] = [[]];
    s.values.forEach((v, i) => { if (v === null && !stacked) { runs.push([]); return; } const a = stacked ? acc[i] : 0, b = a + (v ?? 0); if (stacked) acc[i] = b; runs[runs.length - 1].push({ i, a, b }); });
    return runs.filter((r) => r.length);
  });
  const pt = (i: number, v: number) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
  return (
    <Frame {...{ w, h, label, mini, n, legend: m.series.map((s) => s.name) }} locate={(x) => Math.max(0, Math.min(n - 1, Math.round((x - left - 4) / slot)))}
      tip={(i) => ({ left: X(i), top, title: m.labels[i], rows: [...m.series.map((s, j) => ({ c: color(j), name: s.name, value: s.values[i] === null ? "값 없음" : fmtFull(s.values[i]!) })), ...(stacked ? [{ name: "합계", value: fmtFull(Number(totals[i].toPrecision(15))) }] : [])] })}>
      {(at) => <>
        {!mini && <YGrid {...{ yt, Y, left, right, w, fmt }} />}
        {!mini && <XLabels labels={m.labels} X={X} slot={slot} y={h - 8} w={w} />}
        {layers.map((runs, j) => runs.map((r, k) => <g key={`${j}-${k}`}>
          <path d={`M${r.map((p) => pt(p.i, p.b)).join("L")}L${[...r].reverse().map((p) => pt(p.i, p.a)).join("L")}Z`} fill={color(j)} fillOpacity={stacked ? 0.82 : 0.24} className={stacked ? "seg" : ""} />
          <path d={`M${r.map((p) => pt(p.i, p.b)).join("L")}`} fill="none" stroke={color(j)} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {r.length === 1 && <circle cx={X(r[0].i)} cy={Y(r[0].b)} r="4" fill={color(j)} />}
        </g>))}
        {at !== null && <line x1={X(at)} x2={X(at)} y1={top} y2={h - bottom} className="cross" />}
        {at !== null && layers.map((runs, j) => { const p = runs.flat().find((q) => q.i === at); return p && <circle key={j} cx={X(at)} cy={Y(p.b)} r="4.500" fill={color(j)} className="ring" />; })}
      </>}
    </Frame>
  );
}

function Scatter({ model: m, w, h, fmt, label, mini }: P) {
  const [sx, sy] = m.series;
  const pts = m.labels.map((l, i) => ({ l, x: sx.values[i], y: sy.values[i] })).filter((p): p is { l: string; x: number; y: number } => p.x !== null && p.y !== null);
  const range = (v: number[]) => { const a = v.reduce((p, q) => Math.min(p, q)), b = v.reduce((p, q) => Math.max(p, q)); return a >= 0 && a < b * 0.4 ? [0, b] : [a, b]; };
  const [x0, x1] = range(pts.map((p) => p.x)), [y0, y1] = range(pts.map((p) => p.y));
  const xt = ticks(x0, x1, mini ? 2 : w < 420 ? 3 : 5), yt = ticks(y0, y1, mini ? 2 : 4), xl = xt[0], xh = xt[xt.length - 1], yl = yt[0], yh = yt[yt.length - 1];
  const left = mini ? 6 : yt.reduce((a, t) => Math.max(a, textW(fmt(t), 12)), 0) + 10, right = mini ? 6 : 18, top = mini ? 8 : 34, bottom = mini ? 8 : 48;
  const X = (v: number) => left + ((v - xl) / (xh - xl)) * (w - left - right), Y = (v: number) => top + (1 - (v - yl) / (yh - yl)) * (h - top - bottom);
  const r = pts.length > 400 ? 3 : 4.5, zero = [xl !== 0 && `가로축은 ${fmt(xl)}부터`, yl !== 0 && `세로축은 ${fmt(yl)}부터`].filter(Boolean).join(", ");
  return (
    <Frame {...{ w, h, label, mini, n: pts.length }} foot={zero ? `${zero} 시작해요` : undefined}
      locate={(x, y) => { let best = 26 ** 2, at: number | null = null; pts.forEach((p, i) => { const d = (X(p.x) - x) ** 2 + (Y(p.y) - y) ** 2; if (d < best) { best = d; at = i; } }); return at; }}
      tip={(i) => ({ left: X(pts[i].x), top: Y(pts[i].y) - 14, title: pts[i].l, rows: [{ name: sx.name, value: fmtFull(pts[i].x) }, { name: sy.name, value: fmtFull(pts[i].y) }] })}>
      {(at) => <>
        {!mini && <YGrid {...{ yt, Y, left, right, w, fmt }} />}
        {!mini && xt.map((t) => <text key={t} x={X(t)} y={h - 28} textAnchor="middle" className="tick">{fmt(t)}</text>)}
        {!mini && <><text x="0" y="14" className="cat">{clip(`↑ ${sy.name}`, w * 0.6)}</text><text x={w - right} y={h - 7} textAnchor="end" className="cat">{clip(`${sx.name} →`, w * 0.6)}</text></>}
        {pts.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={at === i ? r + 2 : r} fill={color(0)} fillOpacity={pts.length > 100 && at !== i ? 0.55 : 0.85} className="ring thin" />)}
      </>}
    </Frame>
  );
}

function Hist({ model: m, w, h, fmt, label, mini }: P) {
  const s = m.series[0], bins = histBins(s.values), n = bins.length;
  const yt = ticks(0, bins.reduce((a, b) => Math.max(a, b.count), 0), mini ? 2 : 4).filter((t) => Number.isInteger(t)), top1 = yt[yt.length - 1];
  const left = mini ? 4 : yt.reduce((a, t) => Math.max(a, textW(fmt(t), 12)), 0) + 10, right = mini ? 4 : 18, top = mini ? 8 : 34, bottom = mini ? 6 : 48;
  const band = (w - left - right) / n, Y = (v: number) => top + (1 - v / top1) * (h - top - bottom);
  const edges = [...bins.map((b) => b.from), bins[n - 1].to], every = Math.max(1, Math.ceil((edges.reduce((a, e) => Math.max(a, textW(fmt(e), 12)), 0) + 12) / band));
  const total = sum(bins.map((b) => b.count));
  return (
    <Frame {...{ w, h, label, mini, n }} locate={(x) => Math.floor((x - left) / band)}
      tip={(i) => ({ left: left + band * (i + 0.5), top, title: `${fmtFull(bins[i].from)} 이상 ${fmtFull(bins[i].to)} ${i === n - 1 ? "이하" : "미만"}`, rows: [{ c: color(0), name: "개수", value: `${fmtFull(bins[i].count)} (${pct(bins[i].count / total)})` }] })}>
      {(at) => <>
        {!mini && <YGrid {...{ yt, Y, left, right, w, fmt }} />}
        {!mini && edges.map((e, i) => i % every === 0 && <text key={i} x={left + band * i} y={h - 28} textAnchor="middle" className="tick">{fmt(e)}</text>)}
        {!mini && <><text x="0" y="14" className="cat">↑ 개수</text><text x={w - right} y={h - 7} textAnchor="end" className="cat">{clip(`${s.name} →`, w * 0.7)}</text></>}
        {bins.map((b, i) => b.count > 0 && <rect key={i} x={left + band * i + 1} y={Y(b.count)} width={Math.max(1, band - 2)} height={Y(0) - Y(b.count)} rx="2" fill={color(0)} opacity={at === null || at === i ? 1 : 0.5} />)}
      </>}
    </Frame>
  );
}

function Treemap({ model: m, w, h, fmt, label, mini }: P) {
  const tiles = treemapTiles(m, w, h), total = sum(tiles.map((t) => t.value));
  return (
    <Frame {...{ w, h, label, mini, n: tiles.length }} locate={(x, y) => tiles.findIndex((t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h)}
      tip={(i) => ({ left: tiles[i].x + tiles[i].w / 2, top: Math.max(40, tiles[i].y + 20), title: tiles[i].label + (tiles[i].folded ? ` (${tiles[i].folded}개 묶음)` : ""), rows: [{ name: m.series[0].name, value: fmtFull(tiles[i].value) }, { name: "비율", value: pct(tiles[i].value / total) }] })}>
      {(at) => tiles.map((t, i) => {
        const room = t.w - 16, big = t.w > 54 && t.h > 30, two = big && t.h > 54;
        return (
          <g key={i} opacity={at === null || at === i ? 1 : 0.55}>
            <rect x={t.x} y={t.y} width={t.w} height={t.h} rx="4" fill={t.folded ? "var(--c-rest)" : color(0)} className="seg" />
            {big && !mini && <text x={t.x + 9} y={t.y + 21} className="on">{clip(t.label, room)}</text>}
            {two && !mini && textW(`${fmt(t.value)} · ${pct(t.value / total)}`, 12) < room && <text x={t.x + 9} y={t.y + 40} className="on small">{fmt(t.value)} · {pct(t.value / total)}</text>}
            {two && !mini && textW(`${fmt(t.value)} · ${pct(t.value / total)}`, 12) >= room && textW(pct(t.value / total), 12) < room && <text x={t.x + 9} y={t.y + 40} className="on small">{pct(t.value / total)}</text>}
          </g>
        );
      })}
    </Frame>
  );
}

function Heatmap({ model: m, w, fmt, label, mini, h }: P) {
  const cols = m.wide, rows = m.labels, vals = cols.flatMap((c) => c.values.filter((v): v is number => v !== null));
  const min = vals.reduce((a, b) => Math.min(a, b), Infinity), max = vals.reduce((a, b) => Math.max(a, b), -Infinity);
  const lw = mini ? 0 : Math.min(longestOf(rows) + 12, w * 0.3), cw = (w - lw) / cols.length, head = mini ? 0 : 26;
  const rh = mini ? (h - 4) / rows.length : Math.max(26, Math.min(40, 300 / rows.length)), H = mini ? h : head + rows.length * rh + 44;
  const level = (v: number) => (max === min ? 60 : 8 + ((v - min) / (max - min)) * 92);
  const every = Math.max(1, Math.ceil((Math.min(longestOf(cols.map((c) => c.name), 12), 80) + 6) / cw));
  const roomy = !mini && vals.reduce((a, v) => Math.max(a, textW(fmt(v), 12)), 0) + 6 < cw;
  const y0 = H - 22, gw = Math.min(180, w * 0.4), gx = lw + textW(fmt(min), 12) + 8;
  return (
    <Frame {...{ w, h: H, label, mini, n: rows.length * cols.length }} locate={(x, y) => { const c = Math.floor((x - lw) / cw), r = Math.floor((y - head) / rh); return c < 0 || c >= cols.length || r < 0 || r >= rows.length ? null : r * cols.length + c; }}
      tip={(i) => { const r = Math.floor(i / cols.length), c = i % cols.length, v = cols[c].values[r]; return { left: lw + cw * (c + 0.5), top: head + rh * r, title: rows[r], rows: [{ name: cols[c].name, value: v === null ? "값 없음" : fmtFull(v) }] }; }}>
      {(at) => <>
        {!mini && cols.map((c, j) => j % every === 0 && <text key={j} x={lw + cw * (j + 0.5)} y={17} textAnchor="middle" className="tick">{clip(c.name, cw * every - 4, 12)}</text>)}
        {rows.map((l, r) => <g key={r}>
          {!mini && <text x="0" y={head + rh * r + rh / 2 + 4.5} className="cat">{clipMid(l, lw - 8)}</text>}
          {cols.map((c, j) => { const v = c.values[r], p = v === null ? 0 : level(v); return <g key={j}>
            <rect x={lw + cw * j + 1} y={head + rh * r + 1} width={Math.max(1, cw - 2)} height={rh - 2} rx="3" fill={v === null ? "none" : `color-mix(in srgb, ${color(0)} ${p.toFixed(0)}%, var(--card))`} className={v === null ? "nothing" : at === r * cols.length + j ? "picked" : ""} />
            {roomy && <text x={lw + cw * (j + 0.5)} y={head + rh * r + rh / 2 + 4} textAnchor="middle" className={v === null ? "none" : p > 80 ? "on small" : "val"}>{v === null ? "–" : fmt(v)}</text>}
          </g>; })}
        </g>)}
        {!mini && <g>
          <text x={gx - 8} y={y0 + 10} textAnchor="end" className="tick">{fmt(min)}</text>
          {Array.from({ length: 10 }, (_, i) => <rect key={i} x={gx + (gw / 10) * i} y={y0} width={gw / 10 + 0.5} height="12" fill={`color-mix(in srgb, ${color(0)} ${8 + i * 10}%, var(--card))`} />)}
          <text x={gx + gw + 8} y={y0 + 10} className="tick">{fmt(max)}</text>
        </g>}
      </>}
    </Frame>
  );
}

function Radar({ model: m, w, h, fmt, label, mini }: P) {
  const n = m.labels.length, max = m.series.reduce((a, s) => s.values.reduce<number>((x, v) => Math.max(x, v ?? 0), a), 0), yt = ticks(0, max, 4), top1 = yt[yt.length - 1];
  const H = mini ? h : Math.max(h, 340), side = mini ? 0 : Math.min(longestOf(m.labels), 84) + 8, cx = w / 2, cy = H / 2, R = Math.max(30, Math.min(w / 2 - side, H / 2 - (mini ? 6 : 30)));
  const at0 = (i: number, v: number) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2, r = (v / top1) * R; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const; };
  const ring = (v: number) => m.labels.map((_, i) => at0(i, v).map((x) => x.toFixed(1)).join(",")).join(" ");
  return (
    <Frame {...{ w, h: H, label, mini, n, legend: m.series.map((s) => s.name) }}
      locate={(x, y) => { if (Math.hypot(x - cx, y - cy) > R + 40) return null; const a = (Math.atan2(y - cy, x - cx) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2); return Math.round((a / (Math.PI * 2)) * n) % n; }}
      tip={(i) => { const [x, y] = at0(i, top1); return { left: x, top: Math.max(60, y), title: m.labels[i], rows: m.series.map((s, j) => ({ c: color(j), name: s.name, value: s.values[i] === null ? "값 없음" : fmtFull(s.values[i]!) })) }; }}>
      {(at) => <>
        {yt.slice(1).map((t) => <polygon key={t} points={ring(t)} fill="none" className="grid" />)}
        {m.labels.map((l, i) => { const [x, y] = at0(i, top1), [tx, ty] = at0(i, top1 * (1 + 12 / R)), dx = tx - cx; return <g key={i}>
          <line x1={cx} y1={cy} x2={x} y2={y} className={at === i ? "cross" : "grid"} />
          {!mini && <text x={tx} y={ty + (Math.abs(dx) < 4 ? (ty < cy ? -2 : 12) : 4.5)} textAnchor={Math.abs(dx) < 4 ? "middle" : dx > 0 ? "start" : "end"} className="cat">{clipMid(l, 84)}</text>}
        </g>; })}
        {m.series.map((s, j) => { const p = s.values.map((v, i) => (v === null ? null : at0(i, v))); return <g key={j}>
          <polygon points={p.filter((q) => q !== null).map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ")} fill={color(j)} fillOpacity="0.14" stroke={color(j)} strokeWidth="2" strokeLinejoin="round" />
          {!mini && p.map((q, i) => q && <circle key={i} cx={q[0]} cy={q[1]} r={at === i ? 5 : 3.5} fill={color(j)} className="ring" />)}
        </g>; })}
        {!mini && yt.slice(1).map((t, i) => (i % 2 === 1 || yt.length < 4) && <text key={t} x={cx + 5} y={at0(0, t)[1] + 12} className="tick">{fmt(t)}</text>)}
      </>}
    </Frame>
  );
}
