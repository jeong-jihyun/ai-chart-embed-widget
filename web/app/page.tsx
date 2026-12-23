"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Chart } from "@/components/Chart";
import { ChartCard } from "@/components/ChartCard";
import { Icon } from "@/components/Icon";
import { useNewChart } from "@/components/Shell";
import { SAMPLES } from "@/lib/samples.ts";
import { EMPTY, useStore } from "@/lib/store";
import { analyze } from "@/lib/useChart";

export default function Home() {
  const { ready, charts, draft, settings } = useStore();
  const start = useNewChart();
  const demo = useMemo(() => analyze({ ...EMPTY, text: SAMPLES[0].text }), []);
  const resume = ready && draft.text.trim() !== "";
  return (
    <div className="stack">
      <section className="hero">
        <div>
          <h1>표를 붙이면<br />차트가 돼요</h1>
          <p>엑셀 표나 CSV, JSON, XML을 붙여넣으세요. 어울리는 차트를 이유와 함께 추천해 드려요.</p>
          <div className="hero-actions">
            <button className="btn accent" onClick={() => start()}><Icon name="plus" />새 차트 만들기</button>
            {resume && <Link href="/create" className="btn on-dark">만들던 표 이어하기</Link>}
          </div>
        </div>
        <figure className="hero-chart">
          <figcaption>예시 · 월별 가입·탈퇴</figcaption>
          {demo.error === null && demo.model && <Chart model={demo.model} type="line" title="예시 월별 가입·탈퇴" height={210} numbers={settings.numbers} />}
        </figure>
      </section>

      {ready && charts.length > 0 && (
        <section>
          <div className="row"><h2>최근 작업</h2><Link href="/library" className="more">모두 보기 ({charts.length})<Icon name="next" size={18} /></Link></div>
          <div className="grid">{charts.slice(0, 3).map((c) => <ChartCard key={c.id} chart={c} />)}</div>
        </section>
      )}

      <section>
        <h2>예시로 먼저 해 보기</h2>
        <div className="grid">
          {SAMPLES.map((s, i) => (
            <button key={s.id} className="card sample" onClick={() => start({ text: s.text, title: s.title })}>
              <span className="tile"><Icon name={["line", "bar", "donut"][i]} /></span>
              <span><b>{s.name}</b><small>{s.hint}</small></span><Icon name="next" size={18} />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
