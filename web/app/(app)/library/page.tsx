"use client";
import Link from "next/link";
import { useState } from "react";
import { ChartCard } from "@/components/ChartCard";
import { Icon } from "@/components/Icon";
import { useNewChart } from "@/components/Shell";
import { LocalCharts } from "@/components/LocalCharts";
import { useStore } from "@/lib/store";

export default function Library() {
  const { ready, charts, live, user, loading, loadError, reload } = useStore();
  const start = useNewChart();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | "live" | "draft">("all");
  const list = charts.filter((c) => (show === "all" || live.includes(c.id) === (show === "live")) && c.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="stack">
      <div className="row"><h1>보관함</h1><button className="btn primary compact" onClick={() => start()}><Icon name="plus" size={20} />새 차트</button></div>
      <LocalCharts />
      {loading && <p className="muted" role="status">차트를 불러오는 중이에요…</p>}
      {loadError && <div className="note bad" role="alert"><Icon name="info" size={20} /><span>차트를 불러오지 못했어요. 저장한 차트는 그대로 있어요. <button className="link" onClick={() => void reload()}>다시 불러오기</button></span></div>}
      {ready && !loading && !loadError && charts.length === 0 && <div className="card blank"><Icon name="library" size={34} /><p>저장한 차트가 아직 없어요.</p><button className="btn soft" onClick={() => start()}>첫 차트 만들기</button></div>}
      {charts.length > 0 && (
        <>
          <label className="searchbox"><Icon name="search" size={20} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목으로 찾기" aria-label="제목으로 찾기" /></label>
          {user && <div className="chips" role="radiogroup" aria-label="상태">{([["all", "전체", charts.length], ["live", "게시 중", live.length], ["draft", "게시 전", charts.length - live.length]] as const).map(([k, t, n]) => <button key={k} className="chip" role="radio" aria-checked={show === k} onClick={() => setShow(k)}>{t} {n}</button>)}</div>}
          {list.length ? <div className="grid">{list.map((c) => <ChartCard key={c.id} chart={c} removable />)}</div> : <p className="muted">{q.trim() ? `'${q}'에 맞는 차트가 없어요.` : show === "live" ? "게시 중인 차트가 없어요. 차트의 게시 버튼을 눌러 보세요." : "게시 전인 차트가 없어요."}</p>}
        </>
      )}
      {ready && !user && <div className="note"><Icon name="info" size={20} /><span>지금은 이 브라우저에만 저장돼요. <Link className="link inline" href="/login">로그인하면</Link> 휴대폰과 PC에서 같은 차트를 볼 수 있어요.</span></div>}
    </div>
  );
}
