"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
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
  const { setDraft, remove, restore, toast, user, info } = useStore();
  const [ask, setAsk] = useState(false);
  const pub = info[chart.id], on = !!pub;
  const drop = async () => {
    setAsk(false);
    if (await remove(chart.id)) toast("차트를 지웠어요", { label: "되돌리기", run: () => void restore(chart) }); else toast("지우지 못했어요. 다시 눌러 주세요");
  };
  const router = useRouter();
  const a = useMemo(() => analyze(chart), [chart]);
  const model = a.error === null ? a.model : null;
  const warns = model ? findWarnings(model, chart, a.error === null ? a.raw : undefined).filter((w) => !chart.dismissed[w.code]) : [];
  const { updatedAt: _u, ...draft } = chart;
  return (
    <article className="card chart-card">
      <button className="open" onClick={() => { setDraft(draft); router.push("/create/edit"); }}>
        <div className="thumb" aria-hidden="true">{model && <Chart model={model} raw={a.error === null ? a.raw : undefined} type={chart.type} title={chart.title} height={110} mini axis={chart.axis} fold={chart.fold} palette={chart.palette} />}</div>
        {warns.length > 0 && <span className="badge"><Icon name="warn" size={15} />확인 {warns.length}</span>}
        <span className="chart-meta"><b>{chart.title}<span className="sr"> 열기</span></b><small>{CHART_NAME[chart.type]} · {ago(chart.updatedAt)}{on && <em className="on-air"> · {pub.scope === "private" ? "나만 보기" : `게시 중 · 조회 ${pub.views.toLocaleString("ko-KR")}`}</em>}</small></span>
      </button>
      {removable && !ask && <div className="card-tools">
        {user && <Link className="btn" href={`/publish/${chart.id}`} aria-label={`${chart.title} ${on ? "게시 관리" : "게시"}`}>{on ? "게시 관리" : "게시"}</Link>}
        <button className="icon-btn" aria-label={`${chart.title} 삭제`} onClick={() => (on ? setAsk(true) : void drop())}><Icon name="trash" size={20} /></button>
      </div>}
      {ask && <div className="card-ask" role="alert"><p>게시 중인 차트예요. 지우면 붙여 둔 곳에서도 사라지고 조회 수도 지워져요.</p><div className="tools"><button className="btn danger" onClick={() => void drop()}>지우기</button><button className="btn" onClick={() => setAsk(false)}>취소</button></div></div>}
    </article>
  );
}
