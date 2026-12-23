"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { Chart, DataTable } from "@/components/Chart";
import { Icon } from "@/components/Icon";
import { Stepper } from "@/components/Shell";
import { CHART_NAME, summarize } from "@/lib/core.ts";
import { useStore } from "@/lib/store";
import { analyze, autoTitle } from "@/lib/useChart";

const STATUS = { recommended: "추천", possible: "가능", avoid: "비추천" };

export default function Recommend() {
  const { ready, draft, setDraft, settings } = useStore();
  const router = useRouter();
  const a = useMemo(() => analyze(draft), [draft.text, draft.roles, draft.dropTotal, draft.mergeDuplicates, draft.split]); // eslint-disable-line
  if (!ready) return <div className="stack"><Stepper now={1} /></div>;
  if (a.error !== null || !a.model) {
    return (
      <div className="stack"><Stepper now={1} />
        <div className="card blank"><Icon name="table" size={34} /><p>먼저 표를 넣어 주세요.</p><Link className="btn primary" href="/create">표 붙여넣기</Link></div>
      </div>
    );
  }
  const m = a.model, best = a.suggestions[0];
  const type = draft.type ?? best.type, picked = a.suggestions.find((s) => s.type === type)!;
  const good = a.suggestions.filter((s) => s.status !== "avoid" || s.type === type), bad = a.suggestions.filter((s) => !good.includes(s));
  const title = draft.title.trim() || autoTitle(m);
  return (
    <div className="stack">
      <Stepper now={1} />
      <h1>추천 차트</h1>
      <div className="two rec">
        <section className="stack-s">
          <div className="picks" role="radiogroup" aria-label="차트 종류">
            {good.map((s) => (
              <button key={s.type} role="radio" aria-checked={s.type === type} className="pick" onClick={() => setDraft({ type: s.type, axis: "auto", fold: false, dismissed: {} })}>
                <span className="tile"><Icon name={s.type} /></span>
                <span className="pick-text"><b>{CHART_NAME[s.type]}<em className={`pill ${s.status}`}>{STATUS[s.status]}</em></b><small>{s.reason}</small></span>
              </button>
            ))}
          </div>
          <details className="card fold"><summary>이 표에 맞지 않는 차트 {bad.length}개</summary><div className="picks flat" role="radiogroup" aria-label="맞지 않는 차트">
            {bad.map((s) => (
              <button key={s.type} role="radio" aria-checked={s.type === type} className="pick" onClick={() => setDraft({ type: s.type, axis: "auto", fold: false, dismissed: {} })}>
                <span className="tile"><Icon name={s.type} /></span>
                <span className="pick-text"><b>{CHART_NAME[s.type]}<em className={`pill ${s.status}`}>{STATUS[s.status]}</em></b><small>{s.reason}</small></span>
              </button>
            ))}
          </div></details>
          <p className="muted small">열의 종류와 개수만 보고 추천해요. 내용에 맞는지는 직접 확인해 주세요.</p>
        </section>
        <section className="stack-s first">
          <div className="card preview">
            <h2>{title}</h2>
            {picked.status === "avoid" && <p className="note warn"><Icon name="warn" /><span>{picked.reason}</span></p>}
            <Chart model={m} raw={a.raw} type={type} title={title} numbers={settings.numbers} height={320} palette={draft.palette} fold />
            {type !== "table" && <details className="fold flat"><summary>숫자를 표로 보기</summary><DataTable model={m} limit={20} /></details>}
            <p className="sr">{summarize(m)}</p>
          </div>
        </section>
      </div>
      <div className="cta-bar">
        <Link href="/create" className="btn ghost"><Icon name="back" size={20} />표 고치기</Link>
        <button className="btn primary" onClick={() => { setDraft({ type }); router.push("/create/edit"); }}>이 차트로 편집하기<Icon name="next" size={20} /></button>
      </div>
    </div>
  );
}
