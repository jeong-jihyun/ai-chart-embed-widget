"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Chart, DataTable } from "@/components/Chart";
import { Icon } from "@/components/Icon";
import { Stepper } from "@/components/Shell";
import { CHART_NAME, CHART_TYPES, acceptTitle, customStart, draftTitleFromNumbers, findWarnings, fitProblem, fmtFull, parseNumber, seriesRange, summarize, type ChartType, type Look, type Warning } from "@/lib/core.ts";
import { chartToPng, download } from "@/lib/png";
import { useStore, type Palette } from "@/lib/store";
import { analyze, autoTitle } from "@/lib/useChart";

const PALETTES: [Palette, string][] = [["blue", "파랑"], ["orange", "주황"], ["purple", "보라"], ["pink", "분홍"]];
const TABS = ["글", "모양", "세로축"] as const;

export default function Edit() {
  const { ready, draft, setDraft, save, settings, toast, user } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]>("글");
  const [busy, setBusy] = useState<"" | "save" | "png">("");
  const [saved, setSaved] = useState(false);
  const [stage, setStage] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const a = useMemo(() => analyze(draft), [draft.text, draft.roles, draft.dropTotal, draft.mergeDuplicates, draft.split]); // eslint-disable-line
  const m = a.error === null ? a.model : null, raw = a.error === null ? a.raw : undefined;
  const type: ChartType = draft.type ?? a.suggestions?.[0]?.type ?? "bar";
  const title = draft.title.trim() || (m ? autoTitle(m) : "");

  // PNG: 화면 밖에 밝은 색으로 한 번 그린 뒤 그림으로 바꾼다
  useEffect(() => {
    if (!stage || !m) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const blob = await chartToPng({ stage: stageRef.current!, model: m, type, title, note: draft.note, fold: draft.fold, numbers: settings.numbers });
        if (!live) return;
        download(blob, `${title.replace(/[\\/:*?"<>|\n]/g, " ").trim().slice(0, 60) || "차트"}.png`);
        toast("이미지를 내려받았어요");
      } catch { if (live) toast("이미지를 만들지 못했어요. 다시 눌러 주세요"); }
      if (live) { setStage(false); setBusy(""); }
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [stage]); // eslint-disable-line

  if (!ready || saved) return <div className="stack"><Stepper now={2} /></div>;
  if (!m) {
    return (
      <div className="stack"><Stepper now={2} />
        <div className="card blank"><Icon name="table" size={34} /><p>먼저 표를 넣어 주세요.</p><Link className="btn primary" href="/create">표 붙여넣기</Link></div>
      </div>
    );
  }
  const look: Look = { type, axis: draft.axis, fold: draft.fold };
  const warns = findWarnings(m, look, raw);
  const open = warns.filter((w) => !draft.dismissed[w.code]), kept = warns.filter((w) => draft.dismissed[w.code]);
  const fix = (w: Warning) => { const before = { type, axis: draft.axis, fold: draft.fold }; setDraft(w.fix); toast("고쳤어요", { label: "되돌리기", run: () => setDraft(before) }); };
  const chart = <Chart model={m} raw={raw} type={type} title={title} numbers={settings.numbers} height={320} axis={draft.axis} fold={draft.fold} palette={draft.palette} />;
  const done = async (publish = false) => {
    if (publish && !user) { toast("로그인하면 게시할 수 있어요. 만들던 차트는 그대로 있어요"); router.push("/login"); return; }
    setBusy("save");
    const { id, error: err } = await save({ ...draft, title, type });
    if (!err) {
      setSaved(true);
      if (publish) { router.push(`/publish/${id}`); return; }
      router.push("/library");
      if (user) toast("내 계정에 저장했어요"); else toast("이 브라우저에 저장했어요", { label: "로그인", run: () => router.push("/login") });
      return;
    }
    setBusy("");
    toast(err === "full" ? (user ? "저장할 수 있는 양을 넘었어요. 보관함에서 안 쓰는 차트를 지워 주세요" : "저장 공간이 부족해요. 보관함에서 안 쓰는 차트를 지워 주세요")
      : err === "login" ? "로그인이 풀렸어요. 다시 로그인해 주세요. 만들던 차트는 그대로 있어요" : "저장하지 못했어요. 차트는 그대로 있으니 다시 눌러 주세요",
      err === "login" ? { label: "로그인", run: () => router.push("/login") } : undefined);
  };

  return (
    <div className="stack">
      <Stepper now={2} />
      <h1>차트 편집</h1>
      <div className="two edit rec">
        <section className="stack-s edit-preview">
          <div className="card preview">
            <h2>{title}</h2>
            {chart}
            {draft.note.trim() && <p className="chart-note">{draft.note.trim()}</p>}
            {type !== "table" ? <details className="fold flat"><summary>숫자를 표로 보기</summary><DataTable model={m} limit={20} /></details> : <span />}
            <p className="sr">{summarize(m)}</p>
          </div>
        </section>
        <section className="stack-s">
          {open.map((w) => <WarnBox key={w.code} w={w} onFix={() => fix(w)} onKeep={(why) => setDraft({ dismissed: { ...draft.dismissed, [w.code]: why } })} />)}
          {kept.map((w) => (
            <p key={w.code} className="kept"><span>{w.title} · 그대로 둠: {draft.dismissed[w.code]}</span>
              <button className="link" onClick={() => { const { [w.code]: _, ...rest } = draft.dismissed; setDraft({ dismissed: rest }); }}>다시 보기</button></p>
          ))}
          <div className="card">
            <div className="tabset" role="tablist" aria-label="편집 항목">
              {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}
            </div>
            <div className="panel" role="tabpanel" aria-label={tab}>
              {tab === "글" && <TextTab key={draft.text.length} facts={draftTitleFromNumbers(m)} auto={autoTitle(m)} />}
              {tab === "모양" && (
                <>
                  <div><span className="label" id="kind">차트 종류</span>
                    <div className="kinds" role="radiogroup" aria-labelledby="kind">
                      {CHART_TYPES.map((t) => (
                        <button key={t} role="radio" aria-checked={t === type} className={fitProblem(m, t, raw) ? "unfit" : ""} onClick={() => setDraft({ type: t })}><Icon name={t} />{CHART_NAME[t].replace(" 차트", "")}</button>
                      ))}
                    </div>
                    <p className="muted small" style={{ marginTop: 8 }}>흐린 차트는 이 표에 잘 맞지 않아요.</p>
                  </div>
                  <div><span className="label" id="pal">색</span>
                    <div className="kinds" role="radiogroup" aria-labelledby="pal">
                      {PALETTES.map(([p, name]) => (
                        <button key={p} role="radio" aria-checked={p === draft.palette} className="swatch" onClick={() => setDraft({ palette: p })}>
                          <span data-palette={p}>{[1, 2, 3, 4].map((i) => <i key={i} style={{ background: `var(--c${i})` }} />)}</span>{name}
                        </button>
                      ))}
                    </div>
                  </div>
                  {type === "donut" && <button className="toggle" style={{ padding: 0 }} role="switch" aria-checked={draft.fold} onClick={() => setDraft({ fold: !draft.fold })}><span><b>작은 조각을 &apos;기타&apos;로 묶기</b><small>7개를 넘을 때 큰 것 6개만 남겨요</small></span><i /></button>}
                </>
              )}
              {tab === "세로축" && <AxisTab key={type} type={type} look={look} />}
            </div>
          </div>
          <button className="btn wide" style={{ margin: 0 }} disabled={busy === "png"} onClick={() => { setBusy("png"); setStage(true); }}><Icon name="image" />{busy === "png" ? "이미지 만드는 중" : "PNG 이미지로 내려받기"}</button>
        </section>
      </div>
      {stage && <div className="png-stage" ref={stageRef} data-theme="light" aria-hidden="true"><div style={{ width: type === "donut" ? 260 : 736 }}><Chart model={m} raw={raw} type={type} numbers={settings.numbers} height={380} axis={draft.axis} fold={draft.fold} palette={draft.palette} /></div></div>}
      <div className="cta-bar">
        <Link href="/create/recommend" className="btn" aria-label="추천으로 돌아가기"><Icon name="back" size={20} /><span className="roomy">추천</span></Link>
        <button className="btn" disabled={busy === "save"} onClick={() => void done()}>{busy === "save" ? "저장하는 중" : "보관함에 저장"}</button>
        <button className="btn primary" disabled={busy === "save"} onClick={() => void done(true)}>게시하기</button>
      </div>
    </div>
  );
}

function WarnBox({ w, onFix, onKeep }: { w: Warning; onFix: () => void; onKeep: (why: string) => void }) {
  const [ask, setAsk] = useState(false);
  const [why, setWhy] = useState("");
  return (
    <div className="warnbox" role="alert">
      <div><Icon name="warn" /><div><b>{w.title}</b><p>{w.detail}</p></div></div>
      {ask ? (
        <form className="stack-s" onSubmit={(e) => { e.preventDefault(); if (why.trim()) onKeep(why.trim()); }}>
          <label className="field"><span>그대로 두는 이유</span><input autoFocus value={why} maxLength={60} placeholder="예: 작은 차이를 보여 주려고" onChange={(e) => setWhy(e.target.value)} /></label>
          <div className="tools"><button className="btn" disabled={!why.trim()}>이유 남기고 두기</button><button type="button" className="link" onClick={() => setAsk(false)}>취소</button></div>
        </form>
      ) : (
        <div className="tools"><button className="btn primary" onClick={onFix}>{w.fixLabel}</button><button className="btn" onClick={() => setAsk(true)}>그대로 둘게요</button></div>
      )}
    </div>
  );
}

function TextTab({ facts, auto }: { facts: string[]; auto: string }) {
  const { draft, setDraft, toast } = useStore();
  const [ai, setAi] = useState<string[]>([]);
  const [state, setState] = useState<"" | "loading">("");
  const [msg, setMsg] = useState("");
  const pick = (t: string) => { const before = draft.title; setDraft({ title: t }); toast("제목을 바꿨어요", { label: "되돌리기", run: () => setDraft({ title: before }) }); };
  const more = async () => {
    setState("loading"); setMsg("");
    try {
      const r = await fetch("/api/title-drafts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facts, about: auto.slice(0, 120) }) });
      const d = await r.json();
      const list = ((d.titles ?? []) as string[]).filter((t) => acceptTitle(t, facts, auto) && !facts.includes(t));
      if (r.ok && list.length) setAi(list); else setMsg(r.ok ? "쓸 만한 제목이 없었어요. 다시 눌러 주세요" : d.error?.message ?? "AI가 답하지 못했어요");
    } catch { setMsg("인터넷 연결을 확인해 주세요"); }
    setState("");
  };
  return (
    <>
      <label className="field"><span>제목<em className="count">{draft.title.length}/80</em></span><input value={draft.title} maxLength={80} placeholder={auto} onChange={(e) => setDraft({ title: e.target.value })} /></label>
      <div><span className="label">제목 초안</span>
        {facts.length ? (
          <div className="drafts">
            {facts.map((t) => <button key={t} onClick={() => pick(t)}><span>{t}</span></button>)}
            {ai.map((t) => <button key={t} onClick={() => pick(t)}><Icon name="spark" size={19} /><span>{t}</span></button>)}
            <button onClick={more} disabled={state === "loading"} style={{ background: "none" }}><Icon name="spark" size={19} /><span>{state === "loading" ? "AI가 쓰는 중" : ai.length ? "AI로 다시 쓰기" : "AI로 더 만들기"}</span></button>
            {msg && <p className="note warn" role="status"><Icon name="warn" /><span>{msg}</span></p>}
            <p className="muted small">표의 숫자만 근거로 써요. AI를 누르면 위 문장과 열 이름만 구글 AI로 보내고, 구글이 서비스 개선에 쓸 수 있어요.</p>
          </div>
        ) : <p className="muted small">이 표에서는 뚜렷한 차이를 찾지 못했어요. 직접 적어 주세요.</p>}
      </div>
      <label><span className="label">설명·출처<em className="count" style={{ fontStyle: "normal" }}>{draft.note.length}/300</em></span>
        <textarea value={draft.note} maxLength={300} placeholder="예: 출처 자사 회원 통계, 2026년 1~12월" onChange={(e) => setDraft({ note: e.target.value })} /></label>
    </>
  );
}

function AxisTab({ type, look }: { type: ChartType; look: Look }) {
  const { draft, setDraft } = useStore();
  const a = useMemo(() => analyze(draft), [draft.text, draft.roles, draft.dropTotal, draft.mergeDuplicates, draft.split]); // eslint-disable-line
  const m = a.error === null ? a.model! : null;
  const [own, setOwn] = useState(typeof draft.axis === "number");
  const [val, setVal] = useState(typeof draft.axis === "number" ? fmtFull(draft.axis) : "");
  const r = m && seriesRange(m);
  if (type !== "bar" && type !== "line") return <p className="muted">{CHART_NAME[type]}{type === "donut" || type === "table" || type === "treemap" || type === "heatmap" ? "에는 세로축이 없어요" : "의 축은 알아서 정해요"}.</p>;
  if (!r) return null;
  if (r.min < 0) return <p className="muted">음수가 있어서 늘 0을 기준으로 그려요.</p>;
  const n = parseNumber(val);
  const bad = own && val.trim() !== "" && (n === null || n < 0 || customStart(m!, type, n) === null) && n !== 0;
  const set = (v: string) => { setVal(v); const x = parseNumber(v); setDraft({ axis: x !== null && x > 0 && x < r.max ? x : type === "bar" ? "zero" : "auto" }); };
  const opts: [string, boolean, () => void][] = [
    ...(type === "line" ? [["알아서 정하기", !own && draft.axis !== "zero", () => { setOwn(false); setDraft({ axis: "auto" }); }] as [string, boolean, () => void]] : []),
    ["0부터 시작", !own && (type === "bar" || draft.axis === "zero"), () => { setOwn(false); setDraft({ axis: "zero" }); }],
    ["직접 정하기", own, () => { setOwn(true); if (val) set(val); }],
  ];
  return (
    <div role="radiogroup" aria-label="세로축 시작 방법">
      <span className="label">시작 값</span>
      {opts.map(([t, on, run]) => <button key={t} className="radio" role="radio" aria-checked={on} onClick={run}><i />{t}</button>)}
      {own && <div className="start"><input inputMode="decimal" aria-label="세로축 시작 값" value={val} placeholder={`0 ~ ${fmtFull(r.max)} 사이`} onChange={(e) => set(e.target.value)} /></div>}
      {bad && <p className="note bad" style={{ marginTop: 10 }}><Icon name="warn" /><span>0부터 {fmtFull(r.max)}보다 작은 숫자까지 넣을 수 있어요</span></p>}
      {type === "bar" && <p className="muted small" style={{ marginTop: 10 }}>막대는 길이로 크기를 비교하므로 0부터 시작하는 것이 정확해요.</p>}
      {look.axis === "auto" && type === "line" && <p className="muted small" style={{ marginTop: 10 }}>변화폭이 작으면 0이 아닌 값에서 시작하고, 차트 아래에 적어 드려요.</p>}
    </div>
  );
}
