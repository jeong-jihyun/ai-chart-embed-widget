"use client";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Chart } from "./Chart";
import { Icon } from "./Icon";
import { analyze } from "@/lib/useChart";
import { CHART_NAME, findWarnings } from "@/lib/core.ts";
import { useStore, type SavedChart } from "@/lib/store";

const ago = (t: number) => {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  if (m < 1440) return `${Math.floor(m / 60)}시간 전`;
  return new Date(t).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
};

export function ChartCard({ chart, removable = false }: { chart: SavedChart; removable?: boolean }) {
  const { setDraft, remove, restore, toast } = useStore();
  const router = useRouter();
  const a = useMemo(() => analyze(chart), [chart]);
  const model = a.error === null ? a.model : null;
  const warns = model ? findWarnings(model, chart, a.error === null ? a.raw : undefined).filter((w) => !chart.dismissed[w.code]) : [];
  const { updatedAt: _u, ...draft } = chart;
  return (
    <article className="card chart-card">
      <button className="open" onClick={() => { setDraft(draft); router.push("/create/edit"); }} aria-label={`${chart.title} 열기`}>
        <div className="thumb">{model && <Chart model={model} raw={a.error === null ? a.raw : undefined} type={chart.type} title={chart.title} height={110} mini axis={chart.axis} fold={chart.fold} palette={chart.palette} />}</div>
        {warns.length > 0 && <span className="badge"><Icon name="warn" size={15} />확인 {warns.length}</span>}
        <span className="chart-meta"><b>{chart.title}</b><small>{CHART_NAME[chart.type]} · {ago(chart.updatedAt)}</small></span>
      </button>
      {removable && (
        <button className="icon-btn" aria-label={`${chart.title} 삭제`} onClick={async () => { if (await remove(chart.id)) toast("차트를 지웠어요", { label: "되돌리기", run: () => void restore(chart) }); else toast("지우지 못했어요. 다시 눌러 주세요"); }}>
          <Icon name="trash" size={20} />
        </button>
      )}
    </article>
  );
}
