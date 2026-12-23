"use client";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { DataTable } from "@/components/Chart";
import { Icon } from "@/components/Icon";
import { Stepper } from "@/components/Shell";
import type { Role } from "@/lib/core.ts";
import { SAMPLES } from "@/lib/samples.ts";
import { EMPTY, useStore } from "@/lib/store";
import { analyze } from "@/lib/useChart";
import { readXlsx, type Sheet } from "@/lib/xlsx";

const RESET = { axis: "auto", fold: false, dismissed: {} } as const;
const ROLE: Record<Role, string> = { date: "날짜", number: "숫자", category: "항목 이름", skip: "쓰지 않음" };

export default function Create() {
  const { ready, draft, setDraft, toast } = useStore();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null), area = useRef<HTMLTextAreaElement>(null);
  const [drag, setDrag] = useState(false);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const text = useDeferredValue(draft.text);
  const a = useMemo(() => analyze({ text, roles: draft.roles, dropTotal: draft.dropTotal, mergeDuplicates: draft.mergeDuplicates, split: draft.split }), [text, draft.roles, draft.dropTotal, draft.mergeDuplicates, draft.split]);

  const load = (t: string, title?: string) => {
    const prev = draft;
    setDraft({ text: t, roles: null, type: null, dropTotal: true, mergeDuplicates: true, split: true, ...RESET, ...(title ? { title } : {}) });
    if (prev.text.trim() && prev.text !== t) toast("새 표로 바꿨어요", { label: "되돌리기", run: () => setDraft(prev) });
  };
  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) load(t); else toast("복사해 둔 내용이 없어요");
    } catch { area.current?.focus(); toast("아래 칸을 길게 눌러 붙여넣어 주세요"); }
  };
  const open = async (f?: File) => {
    if (!f) return;
    if (/\.(numbers|ods|pdf|hwpx?)$/i.test(f.name)) return toast("이 파일은 열어서 표를 복사해 붙여넣어 주세요");
    if (f.size > 3_000_000) return toast("3MB보다 작은 파일을 골라 주세요");
    const buf = await f.arrayBuffer(), name = f.name.replace(/\.[^.]+$/, "").replace(/_/g, " ").slice(0, 80);
    setSheets([]);
    if (/\.xls[xm]?$/i.test(f.name)) {
      try {
        const list = await readXlsx(buf);
        load(list[0].text, name);
        if (list.length > 1) setSheets(list);
      } catch (e) { toast(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : "엑셀 파일을 읽지 못했어요. 표를 복사해 붙여넣어 주세요"); }
      return;
    }
    let t: string;
    try { t = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { t = new TextDecoder("euc-kr").decode(buf); } // 엑셀 한글 CSV
    load(t, name);
  };
  const setRole = (i: number, r: Role) => { if (a.error === null) setDraft({ roles: a.roles.map((x, j) => (j === i ? r : x)), type: null }); };

  const m = a.error === null ? a.model : null;
  const empty = !draft.text.trim();
  const stale = text !== draft.text;
  const missing = a.error === null ? a.columns.reduce((n, c, i) => n + (a.roles[i] === "skip" ? 0 : c.missing), 0) : 0;

  if (!ready) return <div className="stack"><Stepper now={0} /></div>;
  return (
    <div className="stack">
      <Stepper now={0} />
      <div className="two">
        <section className="stack-s">
          <h1>표 붙여넣기</h1>
          <p className="lead">엑셀, CSV, JSON, XML을 읽어요. 최대 5,000행까지 쓸 수 있어요.</p>
          <div className="tools">
            <button className="btn soft" onClick={paste}><Icon name="paste" />복사한 표 붙여넣기</button>
            <button className="btn soft" onClick={() => file.current?.click()}><Icon name="file" />파일 열기</button>
            <input ref={file} type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt,.json,.ndjson,.xml,text/csv,application/json,text/xml,application/xml" hidden onChange={(e) => { open(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
          {sheets.length > 0 && (
            <label className="card setting"><Icon name="table" /><span><b>시트 고르기</b><small>이 파일에 표가 {sheets.length}개 있어요</small></span>
              <select value={Math.max(0, sheets.findIndex((s) => s.text === draft.text))} onChange={(e) => { const s = sheets[Number(e.target.value)]; setDraft({ text: s.text, roles: null, type: null, dropTotal: true, mergeDuplicates: true, split: true, ...RESET }); }}>
                {sheets.map((s, i) => <option key={i} value={i}>{s.name} ({s.rows}행)</option>)}
              </select>
            </label>
          )}
          <div className={drag ? "drop on" : "drop"} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); open(e.dataTransfer.files[0]); }}>
            <textarea ref={area} aria-label="표 데이터" value={draft.text} spellCheck={false} wrap="off"
              placeholder={"월\t신규 가입\t탈퇴\n2026-01\t320\t84\n2026-02\t355\t91"}
              onChange={(e) => setDraft({ text: e.target.value, roles: null, type: null, ...RESET })} />
          </div>
          <div className="chips">
            <span>예시</span>
            {SAMPLES.map((s) => <button key={s.id} className="chip" onClick={() => load(s.text, s.title)}>{s.name}</button>)}
            {!empty && <button className="chip plain" onClick={() => { const p = draft; setDraft(EMPTY); toast("표를 비웠어요", { label: "되돌리기", run: () => setDraft(p) }); }}>비우기</button>}
          </div>
        </section>

        <section className="stack-s" aria-live="polite">
          <h2 className="h1ish">표 검사</h2>
          {empty ? (
            <div className="card blank"><Icon name="table" size={34} /><p>표를 넣으면 행과 열을 읽어<br />날짜·숫자·항목을 가려내요.</p></div>
          ) : a.error !== null ? (
            <p className="note bad" role="alert"><Icon name="warn" /><span>{a.error}</span></p>
          ) : (
            <>
              <dl className="card facts">
                <div><dt>행</dt><dd>{a.table.rows.length.toLocaleString("ko-KR")}</dd></div>
                <div><dt>열</dt><dd>{a.columns.length}</dd></div>
                <div><dt>빈 칸</dt><dd>{missing.toLocaleString("ko-KR")}</dd></div>
              </dl>
              {a.table.raggedRows > 0 && <p className="note bad"><Icon name="warn" /><span>칸 수가 다른 행이 {a.table.raggedRows}개 있어요. 쉼표가 든 숫자는 "1,200"처럼 따옴표로 감싸거나, 엑셀에서 표를 바로 복사해 주세요.</span></p>}
              {a.table.headerGuessed && <p className="note"><Icon name="info" /><span>첫 줄이 모두 숫자라 열 이름을 대신 붙였어요.</span></p>}
              <ul className="card cols">
                {a.columns.map((c, i) => (
                  <li key={i}>
                    <span className="col-name"><b>{c.name}</b>
                      <small>{[c.sample && `예: ${c.sample}`, c.missing > 0 && `빈 칸 ${c.missing}`, c.unreadable > 0 && a.roles[i] === c.type && `못 읽은 칸 ${c.unreadable}`].filter(Boolean).join(" · ") || "모두 빈 칸"}</small></span>
                    <select aria-label={`${c.name} 열 종류`} value={a.roles[i]} onChange={(e) => setRole(i, e.target.value as Role)}>
                      {(Object.keys(ROLE) as Role[]).map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
              {!m && <p className="note bad" role="alert"><Icon name="warn" /><span>숫자로 읽을 수 있는 열이 없어요. 숫자 열이 있다면 위에서 '숫자'로 바꿔 주세요.</span></p>}
              {m && (m.totalRows.length > 0 || m.duplicateLabels > 0 || m.splitBy) && (
                <div className="card toggles">
                  {m.totalRows.length > 0 && <Toggle on={draft.dropTotal} set={(v) => setDraft({ dropTotal: v, type: null })} title={`'${m.totalRows[0]}' 행 빼고 그리기`} sub="합계를 함께 그리면 나머지가 작아 보여요" />}
                  {m.splitBy && <Toggle on={draft.split} set={(v) => setDraft({ split: v, type: null })} title={`'${m.splitBy}'별로 나눠 그리기`} sub={m.split ? `${m.wide.length}가지로 나눠요${a.roles.filter((r) => r === "number").length > 1 ? ". 숫자는 첫 번째 열만 써요" : ""}` : "끄면 모두 더해서 그려요"} />}
                  {m.duplicateLabels > 0 && !m.split && <Toggle on={draft.mergeDuplicates} set={(v) => setDraft({ mergeDuplicates: v, type: null })} title="같은 이름은 합쳐서 그리기" sub={`여러 번 나온 항목이 ${m.duplicateLabels}개예요. 비율이나 평균이라면 꺼 주세요`} />}
                </div>
              )}
              {m && m.sorted && <p className="note"><Icon name="info" /><span>날짜가 섞여 있어 이른 날짜부터 다시 놓았어요.</span></p>}
              {m && m.hiddenSeries.length > 0 && !m.split && <p className="note"><Icon name="info" /><span>숫자 열은 6개까지 그려요. 빠진 열: {m.hiddenSeries.join(", ")}. 다른 열을 '쓰지 않음'으로 바꾸면 대신 들어가요.</span></p>}
              {m && m.scaleGap && <p className="note"><Icon name="info" /><span>열끼리 숫자 크기가 많이 달라 작은 쪽이 납작해 보일 수 있어요. 한쪽을 '쓰지 않음'으로 바꿔 따로 그려 보세요.</span></p>}
              {m && <details className="card fold"><summary>읽은 표 보기</summary><DataTable model={m} limit={20} /></details>}
            </>
          )}
        </section>
      </div>
      <div className="cta-bar">
        <button className="btn primary" disabled={!m || stale} onClick={() => router.push("/create/recommend")}>추천 차트 보기<Icon name="next" size={20} /></button>
      </div>
    </div>
  );
}

function Toggle({ on, set, title, sub }: { on: boolean; set: (v: boolean) => void; title: string; sub: string }) {
  return <button className="toggle" role="switch" aria-checked={on} onClick={() => set(!on)}><span><b>{title}</b><small>{sub}</small></span><i /></button>;
}
