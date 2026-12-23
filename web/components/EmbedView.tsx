"use client";
import { useEffect, useRef, useState } from "react";
import { Chart, DataTable } from "./Chart";
import type { EmbedData } from "@/lib/embed.ts";

/** 독자가 보는 차트. 게시 화면의 미리보기와 붙인 곳에서 같은 것을 쓴다. fill 이면 창 높이에 맞춰 차트를 키운다. */
export function EmbedView({ d, fill = false, home = "/" }: { d: EmbedData; fill?: boolean; home?: string }) {
  const box = useRef<HTMLElement>(null);
  const [h, setH] = useState(300);
  useEffect(() => {
    if (!fill) return;
    const fit = () => {
      const el = box.current, c = el?.querySelector<HTMLElement>(".chart svg"); if (!el || !c) return;
      const rest = el.offsetHeight - c.getBoundingClientRect().height;
      setH(Math.round(Math.max(220, Math.min(window.innerHeight - rest, 460))));
    };
    const t = setTimeout(fit, 60);
    addEventListener("resize", fit);
    return () => { clearTimeout(t); removeEventListener("resize", fit); };
  }, [fill]);
  return (
    <article ref={box} className="embed" data-theme={d.theme}>
      {fill ? <h1>{d.title}</h1> : <h3>{d.title}</h3>}
      <Chart model={d.model} type={d.type} title={d.title} numbers={d.numbers} height={h} axis={d.axis} fold={d.fold} palette={d.palette} />
      {d.note && <p className="chart-note">{d.note}</p>}
      {d.table && <details className="fold"><summary>숫자를 표로 보기</summary><DataTable model={d.model} limit={50} /></details>}
      {d.mark && <a className="mark" href={home} target="_blank" rel="noopener">한눈으로 만든 차트</a>}
    </article>
  );
}
