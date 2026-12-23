"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { Chart } from "@/components/Chart";
import { Icon } from "@/components/Icon";
import { findWarnings, type Role } from "@/lib/core.ts";
import { makeEmbed } from "@/lib/embed.ts";
import { FILE_TYPES, readTableFile } from "@/lib/readFile.ts";
import { useStore } from "@/lib/store";
import { fetchEmbed, putEmbed } from "@/lib/supabase.ts";
import { analyze } from "@/lib/useChart";
import type { Sheet } from "@/lib/xlsx.ts";

/** 모양·제목·붙인 코드는 그대로 두고 표만 바꾼다 */
export default function Replace() {
  const { id } = useParams<{ id: string }>();
  const { ready, charts, live, loading, settings, update, toast, user } = useStore();
  const router = useRouter();
  const chart = charts.find((c) => c.id === id), on = !!user && live.includes(id);
  const file = useRef<HTMLInputElement>(null), area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [words, setWords] = useState<{ title?: string; note?: string }>({});
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [busy, setBusy] = useState(false);
  const now = useDeferredValue(text);

  const old = useMemo(() => (chart ? analyze(chart) : null), [chart]);
  const next = useMemo(() => {
    if (!chart || !now.trim()) return null;
    const auto = analyze({ ...chart, text: now, roles: null });
    if (auto.error !== null || !chart.roles || !old || old.error !== null) return { roles: null, a: auto };
    // 내가 고른 열 종류는 이름이 같은 열에 그대로 옮긴다
    const roles: Role[] = auto.columns.map((c, i) => { const j = old.columns.findIndex((o) => o.name === c.name); return j >= 0 ? old.roles[j] : auto.roles[i]; });
    return { roles, a: analyze({ ...chart, text: now, roles }) };
  }, [chart, now, old]);

  if (!ready || loading) return <div className="stack"><h1>데이터만 바꾸기</h1><p className="muted" role="status">불러오는 중이에요…</p></div>;
  if (!chart || !old) return <div className="stack"><h1>데이터만 바꾸기</h1><div className="card blank"><Icon name="library" size={34} /><p>이 차트를 찾지 못했어요.</p><Link className="btn" href="/library">보관함으로</Link></div></div>;

  const a = next?.a, model = a && a.error === null ? a.model : null, raw = a && a.error === null ? a.raw : undefined;
  const title = words.title ?? chart.title, note = words.note ?? chart.note;
  const before = old.error === null ? old.columns.filter((_, i) => old.roles[i] !== "skip").map((c) => c.name) : [], after = a && a.error === null ? a.columns.map((c) => c.name) : [];
  const lost = before.filter((c) => !after.includes(c)), added = old.error === null ? after.filter((c) => !old.columns.some((o) => o.name === c)) : [];
  const warns = model ? findWarnings(model, chart, raw) : [];
  const sameText = text.trim() === chart.text.trim();
  const paste = async () => { try { const t = await navigator.clipboard.readText(); if (t.trim()) { setText(t); setSheets([]); } else toast("복사해 둔 내용이 없어요"); } catch { area.current?.focus(); toast("아래 칸을 길게 눌러 붙여넣어 주세요"); } };
  const open = async (f?: File) => { if (!f) return; const r = await readTableFile(f); if ("error" in r) { toast(r.error); return; } setText(r.text); setSheets(r.sheets); };
  const go = async () => {
    if (!model) return;
    setBusy(true);
    const c = { ...chart, text, roles: next!.roles, title: title.trim() || chart.title, note, dismissed: {}, updatedAt: Date.now() }; // 표가 바뀌었으니 경고는 처음부터 다시 본다
    const err = await update(c);
    if (err) { setBusy(false); toast(err === "full" ? "저장할 수 있는 양을 넘었어요" : err === "login" ? "로그인이 풀렸어요. 다시 로그인해 주세요" : "바꾸지 못했어요. 다시 눌러 주세요"); return; }
    if (on) {
      const e = await fetchEmbed(id).catch(() => null);
      const r = e?.embed ? await putEmbed(id, makeEmbed({ ...c, model, raw, numbers: settings.numbers }, e.embed.data), e.embed.code, { scope: e.embed.scope, domains: e.embed.domains }, true).catch(() => null) : null;
      toast(r?.embed ? "붙인 곳에도 새 데이터가 보여요" : "차트는 바꿨지만 붙인 곳에는 반영하지 못했어요. 다시 게시를 눌러 주세요");
      router.push(`/publish/${id}`);
    } else { toast("새 데이터로 바꿨어요"); router.push("/library"); }
  };

  return (
    <div className="stack">
      <h1>데이터만 바꾸기</h1>
      <p className="lead" style={{ marginTop: -14 }}>차트 모양{on ? "과 붙여 둔 코드는" : "은"} 그대로 두고 표만 새것으로 바꿔요.</p>
      <div className="two edit rec">
        <section className="stack-s">
          <div className="tools">
            <button className="btn" onClick={paste}><Icon name="paste" />복사한 표 붙여넣기</button>
            <button className="btn" onClick={() => file.current?.click()}><Icon name="file" />파일 열기</button>
            <input ref={file} type="file" accept={FILE_TYPES} hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
          {sheets.length > 0 && <label className="card setting"><Icon name="table" /><span><b>시트 고르기</b><small>이 파일에 표가 {sheets.length}개 있어요</small></span><select value={Math.max(0, sheets.findIndex((s) => s.text === text))} onChange={(e) => setText(sheets[+e.target.value].text)}>{sheets.map((s, i) => <option key={i} value={i}>{s.name} ({s.rows}행)</option>)}</select></label>}
          <div className="drop short"><textarea ref={area} aria-label="새 표 데이터" value={text} spellCheck={false} wrap="off" placeholder={chart.text.split("\n").slice(0, 5).join("\n")} onChange={(e) => { setText(e.target.value); setSheets([]); }} /></div>
          {a && a.error !== null && <p className="note bad" role="alert"><Icon name="warn" /><span>{a.error}</span></p>}
          {a && a.error === null && !model && <p className="note bad" role="alert"><Icon name="warn" /><span>숫자로 읽을 수 있는 열이 없어요.</span></p>}
          {model && a && a.error === null && old.error === null && <>
            {sameText ? <p className="note"><Icon name="info" size={20} /><span>지금 쓰는 표와 같아요.</span></p>
              : lost.length ? <p className="note warn" role="alert"><Icon name="warn" size={20} /><span>전에 쓰던 열이 없어요: {lost.join(", ")}. 차트가 달라질 수 있으니 미리보기를 확인해 주세요.</span></p>
              : <p className="note"><Icon name="check" size={20} /><span>{old.table.rows.length.toLocaleString("ko-KR")}행 → {a.table.rows.length.toLocaleString("ko-KR")}행. {added.length ? `새 열: ${added.join(", ")}` : "열은 그대로예요."}</span></p>}
          </>}
        </section>
        <section className="stack-s edit-preview">
          {model ? <>
            <div className="card preview" style={{ paddingBottom: 14 }}><h2>{title}</h2><Chart model={model} raw={raw} type={chart.type} title={title} numbers={settings.numbers} height={280} axis={chart.axis} fold={chart.fold} palette={chart.palette} />{note.trim() && <p className="chart-note">{note.trim()}</p>}</div>
            {warns.length > 0 && <div className="note warn" role="alert"><Icon name="warn" size={20} /><span>확인할 점: {warns.map((w) => w.title).join(", ")}</span></div>}
            <div className="card panel">
              <label className="field"><span>제목 <small>새 표와 맞는지 확인해 주세요</small></span><input value={title} maxLength={80} onChange={(e) => setWords({ ...words, title: e.target.value })} /></label>
              <label><span className="label">설명·출처 <small>날짜가 적혀 있으면 함께 고쳐 주세요</small></span><textarea value={note} maxLength={300} onChange={(e) => setWords({ ...words, note: e.target.value })} /></label>
            </div>
          </> : <div className="card blank"><Icon name={chart.type} size={34} /><p>새 표를 넣으면<br />바뀐 차트를 먼저 보여 드려요.</p></div>}
        </section>
      </div>
      <div className="cta-bar">
        <Link className="btn" href={on ? `/publish/${id}` : "/library"}><Icon name="back" size={20} />취소</Link>
        <button className="btn primary" disabled={!model || sameText || busy || now !== text} onClick={go}>{busy ? "바꾸는 중" : on ? "바꾸고 다시 게시" : "바꾸기"}</button>
      </div>
    </div>
  );
}
