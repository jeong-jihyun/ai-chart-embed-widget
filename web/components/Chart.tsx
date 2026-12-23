"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { customStart, donutSlices, fmtFull, fmtShort, summarize, type AxisStart, type ChartModel, type ChartType } from "@/lib/core.ts";

const color = (i: number) => (i < 6 ? `var(--c${i + 1})` : "var(--c-rest)");
const textW = (s: string, size = 13) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 0x2000 ? size * 0.96 : size * 0.58), 0);
const clip = (s: string, w: number, size = 13) => {
  if (textW(s, size) <= w) return s;
  let out = "";
  for (const c of s) { if (textW(out + c + "…", size) > w) break; out += c; }
  return out + "…";
};
/** 앞부분이 같은 긴 이름도 구별되게 가운데를 줄인다 */
const clipMid = (s: string, w: number) => {
  if (textW(s) <= w) return s;
  const c = [...s];
  for (let keep = c.length - 1; keep > 2; keep--) {
    const tail = Math.ceil(keep / 2), t = c.slice(0, keep - tail).join("").trimEnd() + "…" + c.slice(-tail).join("").trimStart();
    if (textW(t) <= w) return t;
  }
  return clip(s, w);
};
function ticks(min: number, max: number, count = 4) {
  if (min === max) max = min + 1;
  const raw = (max - min) / count, p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  const lo = Math.floor(min / step + 1e-9), hi = Math.ceil(max / step - 1e-9);
  return Array.from({ length: hi - lo + 1 }, (_, i) => Number(((lo + i) * step).toPrecision(12)));
}
/** 기준선 쪽은 각지고 값 쪽만 둥근 막대 */
function barPath(x: number, y: number, w: number, h: number, dir: "up" | "down" | "right" | "left") {
  const r = Math.min(4, w / 2, h / 2);
  if (dir === "up") return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  if (dir === "down") return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`;
  if (dir === "right") return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`;
  return `M${x + w},${y}H${x + r}Q${x},${y} ${x},${y + r}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w}Z`;
}

type Props = { model: ChartModel; type: ChartType; title?: string; numbers?: "short" | "full"; height?: number; mini?: boolean; axis?: AxisStart; fold?: boolean; palette?: string };

export function Chart({ model, type, title, numbers = "short", height = 300, mini = false, axis = "auto", fold = false, palette = "blue" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fmt = numbers === "full" ? fmtFull : fmtShort;
  const label = `${title || "차트"}. ${summarize(model)}`;
  return (
    <div ref={box} data-palette={palette} className={mini ? "chart mini" : "chart"} style={{ minHeight: type === "table" || mini ? undefined : height }}>
      {type === "table" ? <DataTable model={model} limit={mini ? 3 : 100} />
        : w > 0 && (type === "donut" ? <Donut {...{ model, w, fmt, label, mini, fold }} /> : <Plot {...{ model, type, w, h: height, fmt, label, mini, axis }} />)}
    </div>
  );
}

type Inner = { model: ChartModel; w: number; fmt: (n: number) => string; label: string; mini: boolean };

function Legend({ model }: { model: ChartModel }) {
  if (model.series.length < 2) return null;
  return <ul className="legend">{model.series.map((s, i) => <li key={s.name}><i style={{ background: color(i) }} />{s.name}</li>)}</ul>;
}

function Plot({ model, type, w, h, fmt, label, mini, axis }: Inner & { type: "bar" | "line"; h: number; axis: AxisStart }) {
  const [at, setAt] = useState<number | null>(null);
  const uid = useId();
  const { labels, series } = model, n = labels.length, k = series.length;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (!all.length) return <p className="muted pad">그릴 수 있는 숫자가 없어요</p>;
  const max = Math.max(...minmax(all)), min = Math.min(...minmax(all));
  // 막대는 0에서 시작. 선은 변화폭이 작을 때만 0을 뺀다. 사용자가 시작값을 정하면 그 값에서 시작한다.
  const start = customStart(model, type, axis);
  const fromZero = start === null && (type === "bar" || axis === "zero" || min < 0 || min < max * 0.6);
  let yt = ticks(start ?? (fromZero ? Math.min(0, min) : min), fromZero ? Math.max(0, max) : max, mini ? 2 : 4);
  if (start !== null) yt = [start, ...yt.filter((t) => t > start + (yt[1] - yt[0]) * 0.35)];
  const lo = yt[0], hi = yt[yt.length - 1];
  const zero = Math.max(0, lo); // 막대가 자라기 시작하는 값

  const longest = Math.max(...labels.slice(0, 200).map((l) => textW(l)));
  const axisW = Math.max(...yt.map((t) => textW(fmt(t), 12))) + 10;
  const horizontal = type === "bar" && model.xType !== "date" && !mini && (n > 14 || longest > (w - axisW) / n - 6);
  const move = (i: number) => setAt(Math.max(0, Math.min(n - 1, i)));
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); move(at === null ? 0 : at + d); }
    if (e.key === "Escape") setAt(null);
  };

  let body, H = h, tip = { left: 0, top: 0 };
  let locate: (e: PointerEvent<SVGSVGElement>) => number;

  if (horizontal) {
    const thick = Math.min(20, k > 3 ? 12 : 18), row = k * thick + (k - 1) * 2 + 14;
    const lw = Math.min(longest + 12, w * 0.4), vw = Math.max(...all.slice(0, 500).map((v) => textW(fmt(v), 12))) + 10;
    const left = lw + (min < 0 ? vw : 0), pw = Math.max(40, w - left - vw);
    const X = (v: number) => left + ((v - lo) / (hi - lo)) * pw;
    H = n * row + 8;
    locate = (e) => Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top - 4) / row);
    if (at !== null) tip = { left: Math.min(w - 90, Math.max(90, left + pw / 2)), top: 4 + at * row };
    body = (
      <>
        {at !== null && <rect x="0" y={4 + at * row} width={w} height={row} rx="8" className="hover" />}
        {labels.map((l, i) => (
          <g key={i}>
            <text x="4" y={4 + i * row + row / 2 + 4.5} className="cat">{clipMid(l, lw - 10)}</text>
            {series.map((s, j) => {
              const v = s.values[i], y = 4 + i * row + 7 + j * (thick + 2);
              if (v === null) return <text key={j} x={X(zero) + 6} y={y + thick / 2 + 4} className="none">값 없음</text>;
              const a = X(v < 0 ? v : zero), b = X(v < 0 ? 0 : Math.max(zero, v));
              return (
                <g key={j}>
                  {b - a > 0.3 && <path d={barPath(a, y, b - a, thick, v >= 0 ? "right" : "left")} fill={color(j)} />}
                  <text x={v >= 0 ? b + 6 : a - 6} y={y + thick / 2 + 4} textAnchor={v >= 0 ? "start" : "end"} className="val">{fmt(v)}</text>
                </g>
              );
            })}
          </g>
        ))}
        <line x1={X(zero)} x2={X(zero)} y1="4" y2={H - 4} className="base" />
      </>
    );
  } else {
    const left = mini ? 4 : axisW, top = mini ? 8 : 22, bottom = mini ? 6 : 28;
    // 선 끝에 마지막 값을 적는다 (4개 이하, 서로 겹치지 않을 때만)
    const ends = type === "line" && !mini && k <= 4
      ? series.map((s, j) => { let i = n - 1; while (i >= 0 && s.values[i] === null) i--; return { j, i, v: i >= 0 ? s.values[i]! : null }; }).filter((e) => e.v !== null)
      : [];
    const right = ends.length ? Math.max(...ends.map((e) => textW(fmt(e.v!), 12))) + 14 : 6;
    const pw = w - left - right, ph = H - top - bottom;
    const Y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * ph;
    const band = pw / n;
    const X = (i: number) => (type === "bar" ? left + band * (i + 0.5) : n === 1 ? left + pw / 2 : left + 8 + (i / (n - 1)) * (pw - 16));
    const slot = type === "bar" ? band : (pw - 16) / Math.max(1, n - 1);
    const every = Math.max(1, Math.ceil((Math.min(longest, 90) + 10) / slot));
    locate = (e) => { const x = e.clientX - e.currentTarget.getBoundingClientRect().left; return type === "bar" ? Math.floor((x - left) / band) : Math.round((x - left - 8) / slot); };
    if (at !== null) tip = { left: Math.min(w - 90, Math.max(90, X(at))), top };
    const inner = Math.min(band * 0.78, k * 24 + (k - 1) * 2), gap = inner / k > 5 ? 2 : 0, bw = Math.max(0.6, (inner - gap * (k - 1)) / k);
    const path = (vals: (number | null)[]) => { let d = "", pen = false; vals.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; }); return d; };
    const used: number[] = [];
    body = (
      <>
        {!mini && yt.map((t) => (
          <g key={t}><line x1={left} x2={w - right} y1={Y(t)} y2={Y(t)} className={t === zero ? "base" : "grid"} />
            <text x={left - 8} y={Y(t) + 4} textAnchor="end" className="tick">{fmt(t)}</text></g>
        ))}
        {!mini && labels.map((l, i) => i % every === 0 && (n - 1 - i >= 0) && (
          <text key={i} x={X(i)} y={H - 8} textAnchor={type === "line" && i === 0 && textW(l) / 2 > X(0) ? "start" : "middle"} className="tick">{clip(l, 90, 12)}</text>
        ))}
        {mini && type === "bar" && <line x1={left} x2={w - right} y1={Y(zero)} y2={Y(zero)} className="base" />}
        {at !== null && type === "bar" && <rect x={left + band * at} y={top} width={band} height={ph} rx="6" className="hover" />}
        {at !== null && type === "line" && <line x1={X(at)} x2={X(at)} y1={top} y2={top + ph} className="cross" />}
        {type === "bar" && series.map((s, j) => (
          <g key={j} fill={color(j)}>{s.values.map((v, i) => {
            if (v === null) return null;
            const y0 = Y(v < 0 ? 0 : Math.max(zero, v)), hh = v < 0 ? Y(v) - Y(0) : Math.max(0, Y(zero) - Y(v));
            return hh > 0.3 && <path key={i} d={barPath(X(i) - inner / 2 + j * (bw + gap), y0, bw, hh, v >= 0 ? "up" : "down")} />;
          })}</g>
        ))}
        {type === "line" && series.map((s, j) => (
          <g key={j}>
            <path d={path(s.values)} fill="none" stroke={color(j)} strokeWidth="2.200" strokeLinejoin="round" strokeLinecap="round" />
            {/* 양옆이 빈 칸인 점은 선이 안 그려지므로 점으로 보인다 */}
            {n <= 400 && s.values.map((v, i) => v !== null && (s.values[i - 1] ?? null) === null && (s.values[i + 1] ?? null) === null && <circle key={i} cx={X(i)} cy={Y(v)} r="4" fill={color(j)} />)}
          </g>
        ))}
        {ends.map((e) => {
          const y = Y(e.v!), clash = used.some((u) => Math.abs(u - y) < 14);
          if (!clash) used.push(y);
          return <g key={e.j}><circle cx={X(e.i)} cy={y} r="4.500" fill={color(e.j)} className="ring" />{!clash && <text x={X(e.i) + 9} y={y + 4} className="val">{fmt(e.v!)}</text>}</g>;
        })}
        {at !== null && type === "line" && series.map((s, j) => s.values[at] !== null && <circle key={j} cx={X(at)} cy={Y(s.values[at]!)} r="5" fill={color(j)} className="ring" />)}
      </>
    );
  }

  if (mini) return <svg width={w} height={H} role="img" aria-label={label}>{body}</svg>;
  return (
    <>
      <Legend model={model} />
      <div className="plot" tabIndex={0} role="group" aria-label={`${label} 화살표 키로 값을 볼 수 있어요.`} aria-describedby={uid} onKeyDown={keys} onBlur={() => setAt(null)}>
        <svg width={w} height={H} aria-hidden="true" onPointerMove={(e) => move(locate(e))} onPointerDown={(e) => move(locate(e))} onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}>{body}</svg>
        {at !== null && (
          <div className="tip" style={{ left: tip.left, top: tip.top }}>
            <b>{labels[at]}</b>
            {series.map((s, j) => <p key={j}><i style={{ background: color(j) }} /><span>{s.name}</span><strong>{s.values[at] === null ? "값 없음" : fmtFull(s.values[at]!)}</strong></p>)}
          </div>
        )}
        <span id={uid} className="sr" aria-live="polite">{at !== null && `${labels[at]}: ${series.map((s) => `${s.name} ${s.values[at] === null ? "값 없음" : fmtFull(s.values[at]!)}`).join(", ")}`}</span>
      </div>
      {!fromZero && <p className="axis-note">세로축은 {fmt(lo)}부터 시작해요</p>}
    </>
  );
}
const minmax = (a: number[]) => { let x = a[0], y = a[0]; for (const v of a) { if (v < x) x = v; if (v > y) y = v; } return [x, y]; };

function Donut({ model, w, fmt, label, mini, fold }: Inner & { fold: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  const slices = donutSlices(model, fold), total = slices.reduce((a, b) => a + b.value, 0);
  if (!total) return <p className="muted pad">그릴 수 있는 숫자가 없어요</p>;
  const size = mini ? 104 : Math.min(240, w), r = size / 2 - 4, ir = r * 0.62, c = size / 2;
  let a0 = -Math.PI / 2;
  const pt = (rad: number, a: number) => `${(c + rad * Math.cos(a)).toFixed(2)},${(c + rad * Math.sin(a)).toFixed(2)}`;
  const arcs = slices.map((s) => {
    const a1 = a0 + Math.min(s.value / total, 0.99999) * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0;
    const d = `M${pt(r, a0)}A${r},${r} 0 ${big} 1 ${pt(r, a1)}L${pt(ir, a1)}A${ir},${ir} 0 ${big} 0 ${pt(ir, a0)}Z`;
    a0 = a1; return d;
  });
  const pct = (v: number) => `${((v / total) * 100).toFixed(1)}%`;
  const show = at === null ? null : slices[at];
  const svg = (
    <svg width={size} height={size} role="img" aria-label={label}>
      {arcs.map((d, i) => <path key={i} d={d} fill={color(i)} className="slice" opacity={at === null || at === i ? 1 : 0.35} onPointerEnter={() => setAt(i)} onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)} />)}
      {!mini && <><text x={c} y={c - 6} textAnchor="middle" className="tick">{show ? clip(show.label, ir * 1.7, 12) : "합계"}</text><text x={c} y={c + 18} textAnchor="middle" className="total">{fmt(show ? show.value : total)}</text></>}
    </svg>
  );
  if (mini) return <div className="donut-mini">{svg}</div>;
  return (
    <div className="donut">
      {svg}
      <ul>{slices.map((s, i) => (
        <li key={i} className={at === i ? "on" : ""} onPointerEnter={() => setAt(i)} onPointerLeave={() => setAt(null)}>
          <i style={{ background: color(i) }} /><span>{s.label}{s.folded ? ` (${s.folded}개 묶음)` : ""}</span><em>{fmt(s.value)}</em><b>{pct(s.value)}</b>
        </li>))}</ul>
    </div>
  );
}

export function DataTable({ model, limit = 100 }: { model: ChartModel; limit?: number }) {
  const [all, setAll] = useState(false);
  const n = model.labels.length, show = all ? n : Math.min(limit, n);
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="데이터 표">
      <table>
        <thead><tr><th scope="col">{model.xName}</th>{model.series.map((s) => <th key={s.name} scope="col" className="num">{s.name}</th>)}</tr></thead>
        <tbody>{model.labels.slice(0, show).map((l, i) => (
          <tr key={i}><th scope="row">{l}</th>{model.series.map((s, j) => <td key={j} className="num">{s.values[i] === null ? <span className="muted">값 없음</span> : fmtFull(s.values[i]!)}</td>)}</tr>
        ))}</tbody>
      </table>
      {limit >= 20 && show < n && <button className="btn ghost wide" onClick={() => setAll(true)}>나머지 {(n - show).toLocaleString("ko-KR")}행 더 보기</button>}
    </div>
  );
}
