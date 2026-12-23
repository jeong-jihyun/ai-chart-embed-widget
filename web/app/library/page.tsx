"use client";
import { useState } from "react";
import { ChartCard } from "@/components/ChartCard";
import { Icon } from "@/components/Icon";
import { useNewChart } from "@/components/Shell";
import { useStore } from "@/lib/store";

export default function Library() {
  const { ready, charts } = useStore();
  const start = useNewChart();
  const [q, setQ] = useState("");
  const list = charts.filter((c) => c.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="stack">
      <div className="row"><h1>보관함</h1><button className="btn primary compact" onClick={() => start()}><Icon name="plus" size={20} />새 차트</button></div>
      {ready && charts.length === 0 && <div className="card blank"><Icon name="library" size={34} /><p>저장한 차트가 아직 없어요.</p><button className="btn soft" onClick={() => start()}>첫 차트 만들기</button></div>}
      {charts.length > 0 && (
        <>
          <label className="searchbox"><Icon name="search" size={20} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목으로 찾기" aria-label="제목으로 찾기" /></label>
          {list.length ? <div className="grid">{list.map((c) => <ChartCard key={c.id} chart={c} removable />)}</div> : <p className="muted">'{q}'에 맞는 차트가 없어요.</p>}
          <p className="muted small">지금은 이 브라우저에만 저장돼요. 다른 기기에서는 보이지 않아요.</p>
        </>
      )}
    </div>
  );
}
