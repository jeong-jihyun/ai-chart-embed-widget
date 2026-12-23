"use client";
import { useEffect, useState } from "react";
import { Chart } from "./Chart";
import type { ChartModel } from "@/lib/core.ts";
import { fetchStats, type ViewStats } from "@/lib/supabase.ts";

export function Stats({ code }: { code: string }) {
  const [s, setS] = useState<ViewStats | null | "error">(null);
  const [n, setN] = useState(0);
  useEffect(() => { let on = true; fetchStats(code).then((r) => on && setS(r ?? "error")).catch(() => on && setS("error")); return () => { on = false; }; }, [code, n]);
  if (!s) return null;
  if (s === "error") return <p className="muted small">조회 수를 불러오지 못했어요. <button className="link" onClick={() => setN(n + 1)}>다시 불러오기</button></p>;
  const labels = s.days.map((d) => `${+d.day.slice(5, 7)}/${+d.day.slice(8)}`), values = s.days.map((d) => d.n), series = [{ name: "조회", values }];
  const model: ChartModel = { xName: "날짜", xType: "date", labels, series, hiddenSeries: [], totalRows: [], duplicateLabels: 0, sorted: false, missingCells: 0, scaleGap: false, wide: series, splitBy: null, split: false };
  return (
    <div className="card panel stats">
      <p className="live"><b>조회 {s.total.toLocaleString("ko-KR")}</b><small>오늘 {values[values.length - 1].toLocaleString("ko-KR")}</small></p>
      {s.total === 0 ? <p className="muted small">아직 열린 적이 없어요. 내가 이 화면에서 연 것은 세지 않아요.</p> : <>
        <div><span className="label">최근 14일</span><Chart model={model} type="bar" title="최근 14일 조회 수" height={150} /></div>
        <div><span className="label">열린 곳</span><ul className="hosts">{s.hosts.map((h) => <li key={h.host}><span>{h.host || "바로 열었거나 알 수 없음"}</span><b>{h.n.toLocaleString("ko-KR")}</b></li>)}</ul></div>
        <p className="muted small">같은 사람이 30분 안에 다시 연 것은 세지 않으려 하지만, 정확한 사람 수는 아니에요.</p>
      </>}
    </div>
  );
}
