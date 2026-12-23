"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Access, type AccessValue } from "@/components/Access";
import { EmbedView } from "@/components/EmbedView";
import { Icon } from "@/components/Icon";
import { Stepper } from "@/components/Shell";
import { Stats } from "@/components/Stats";
import { findWarnings } from "@/lib/core.ts";
import { embedCode, makeEmbed, newCode, same, type EmbedData, type EmbedOptions } from "@/lib/embed.ts";
import { useStore } from "@/lib/store";
import { fetchEmbed, putEmbed, setRule, stopEmbed, type Embed } from "@/lib/supabase.ts";
import { analyze } from "@/lib/useChart";

const when = (t: string) => new Date(t).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function Publish() {
  const { id } = useParams<{ id: string }>();
  const { ready, user, charts, loading, loadError, reload, settings, setDraft, toast } = useStore();
  const router = useRouter();
  const chart = charts.find((c) => c.id === id);
  const [opt, setOpt] = useState<EmbedOptions>({ table: false, mark: true, theme: "light" });
  const [rule, setRuleState] = useState<AccessValue>({ scope: "link", domains: [] });
  const [ruling, setRuling] = useState(false);
  const [pub, setPub] = useState<Embed | null | undefined>(undefined); // undefined: 아직 확인 전
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const [tall, setTall] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLDivElement>(null);
  const uid = user?.id;

  useEffect(() => {
    if (!uid) return;
    let live = true;
    setFailed(false); setPub(undefined);
    fetchEmbed(id).then((r) => {
      if (!live) return;
      if (r.error) { setFailed(true); return; }
      setPub(r.embed);
      if (r.embed) setRuleState({ scope: r.embed.scope, domains: r.embed.domains });
      if (r.embed) setOpt({ table: r.embed.data.table, mark: r.embed.data.mark, theme: r.embed.data.theme });
    }).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [id, uid, tries]);

  const a = useMemo(() => (chart ? analyze(chart) : null), [chart]);
  const model = a?.error === null ? a.model : null, raw = a?.error === null ? a.raw : undefined;
  const data: EmbedData | null = useMemo(() => (chart && model ? makeEmbed({ ...chart, model, raw, numbers: settings.numbers }, opt) : null), [chart, model, raw, settings.numbers, opt]);
  // 폰 폭에서 필요한 높이를 재서 붙이는 코드에 적는다
  useEffect(() => {
    const el = probe.current; if (!el) return;
    const ro = new ResizeObserver(() => setTall(Math.min(1200, Math.ceil(el.offsetHeight / 10) * 10)));
    ro.observe(el); return () => ro.disconnect();
  }, [!!data]); // eslint-disable-line

  const head = <><Stepper now={3} /><h1>게시</h1></>;
  if (!ready || (user && loading)) return <div className="stack">{head}<p className="muted" role="status">불러오는 중이에요…</p></div>;
  if (!user) return <div className="stack">{head}<div className="card blank"><Icon name="user" size={34} /><p>로그인하면 차트를 게시할 수 있어요.</p><Link className="btn primary" href="/login">로그인</Link></div></div>;
  if (loadError || failed) return <div className="stack">{head}<div className="note bad" role="alert"><Icon name="info" size={20} /><span>불러오지 못했어요. <button className="link" onClick={() => { void reload(); setTries(tries + 1); }}>다시 불러오기</button></span></div></div>;
  if (!chart || !data || !model) return <div className="stack">{head}<div className="card blank"><Icon name="library" size={34} /><p>이 차트를 찾지 못했어요.</p><Link className="btn" href="/library">보관함으로</Link></div></div>;

  const live = !!pub?.live, changed = live && !same(pub!.data, data);
  const url = pub ? `${location.origin}/e/${pub.code}` : "", code = embedCode(url, pub?.data.title ?? "", tall || 420);
  const warns = findWarnings(model, chart, raw).filter((w) => !chart.dismissed[w.code]);
  const go = async () => {
    setBusy(true);
    const r = await putEmbed(id, data, pub?.code ?? newCode(), rule, !!pub).catch(() => ({ embed: null, error: "network" as const }));
    setBusy(false);
    if (!r.embed) { toast(r.error === "full" ? "표가 너무 커서 게시하지 못했어요" : r.error === "login" ? "로그인이 풀렸어요. 다시 로그인해 주세요" : "게시하지 못했어요. 다시 눌러 주세요"); return; }
    toast(rule.scope === "private" ? "나만 보도록 게시했어요" : live ? "붙인 곳에도 바뀐 차트가 보여요" : "게시했어요. 코드를 복사해 붙이세요");
    setPub(r.embed); void reload();
    if (!live) setTimeout(() => card.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 80); // 폰에서 복사할 코드가 바로 보이게
  };
  const stop = async () => {
    setBusy(true);
    const err = await stopEmbed(id).catch(() => "network");
    setBusy(false); setAsk(false);
    if (err) { toast("멈추지 못했어요. 다시 눌러 주세요"); return; }
    setPub({ ...pub!, live: false }); void reload(); toast("게시를 멈췄어요");
  };
  // 볼 수 있는 사람은 게시 중이면 고르는 즉시 바뀐다 (다시 게시를 기다리면 그 사이 남이 볼 수 있다)
  const allow = async (v: AccessValue) => {
    if (!live) { setRuleState(v); return; }
    const prev = rule;
    setRuleState(v); setRuling(true);
    const err = await setRule(id, v).catch(() => "network");
    setRuling(false);
    if (err) { setRuleState(prev); toast("바꾸지 못했어요. 다시 눌러 주세요"); return; }
    setPub({ ...pub!, ...v }); void reload();
    toast(v.scope !== prev.scope ? (v.scope === "private" ? "이제 나만 볼 수 있어요" : "볼 수 있는 사람을 바꿨어요") : "허용할 사이트를 바꿨어요");
  };
  const secret = rule.scope === "private";
  const { updatedAt: _u, ...draft } = chart;
  const edit = () => { setDraft(draft); router.push("/create/edit"); };

  return (
    <div className="stack">
      {head}
      <div className="two edit rec">
        <section className="stack-s edit-preview"><h2>독자에게 보이는 모습</h2><div className="frame"><EmbedView d={data} /></div></section>
        <section className="stack-s">
          {warns.length > 0 && <div className="note warn"><Icon name="warn" size={20} /><span>확인할 점이 {warns.length}개 있어요: {warns.map((w) => w.title).join(", ")} <button className="link" onClick={edit}>고치러 가기</button></span></div>}
          {live && <div className="card panel live-card" ref={card}>
            <p className="live"><Icon name="check" size={18} /><b>게시 중</b><small>{when(pub!.published_at)}</small></p>
            {changed && <div className="note warn"><Icon name="info" size={20} /><span>고친 내용이 아직 붙인 곳에 반영되지 않았어요. 아래 <b>다시 게시</b>를 눌러 주세요.</span></div>}
            {secret ? <p className="muted small">나만 볼 수 있어서 붙이는 코드는 쓸 수 없어요. 아래에서 볼 수 있는 사람을 바꾸면 코드가 다시 나와요.</p> : <><Copy label="붙이는 코드" hint="글쓰기에서 HTML을 넣을 수 있는 곳에 붙이세요 (티스토리는 HTML 모드)" value={code} area />
            {!rule.domains.length && <Copy label="링크" hint="메신저로 보내거나, 링크로 넣는 곳에 쓰세요" value={url} />}</>}
            <a className="btn" href={url} target="_blank" rel="noopener">새 창에서 보기</a>
            <Link className="btn" href={`/replace/${id}`}><Icon name="table" size={20} />데이터만 바꾸기</Link>
            <p className="muted small">붙인 뒤 차트가 안 보이면 그 블로그가 외부 코드를 막았을 수 있어요. 워드프레스는 관리자나 편집자 계정으로 올려야 하고, 워드프레스닷컴은 요금제에 따라 막힐 수 있어요. 그럴 때는 링크나 편집 화면의 PNG 이미지를 쓰세요.</p>
          </div>}
          {live && !secret && <Stats code={pub!.code} />}
          <Access value={rule} set={(v) => void allow(v)} busy={ruling || busy} />
          <div className="card toggles">
            <Switch on={opt.table} label="숫자를 표로 보기" sub={data.type === "table" ? "이 차트는 이미 표예요" : "독자가 차트 아래에서 표를 펼칠 수 있어요"} disabled={data.type === "table"} set={(table) => setOpt({ ...opt, table })} />
            <Switch on={opt.mark} label="'한눈으로 만든 차트' 표시" sub="차트 아래에 작게 적어요" set={(mark) => setOpt({ ...opt, mark })} />
            <Switch on={opt.theme === "dark"} label="어두운 배경" sub="붙일 곳의 배경이 어두울 때 켜세요" set={(d) => setOpt({ ...opt, theme: d ? "dark" : "light" })} />
          </div>
          <p className="muted small">{secret ? "" : "차트를 볼 수 있는 사람은 그린 숫자도 볼 수 있어요. "} 붙여넣은 원본 표와 그리지 않은 열은 내보내지 않아요.</p>
          {live && (!ask ? <button className="btn" disabled={busy} onClick={() => setAsk(true)}>게시 멈추기</button>
            : <div className="note bad"><Icon name="info" size={20} /><span>붙여 둔 곳에서 차트가 보이지 않게 돼요. 다시 게시하면 같은 코드로 돌아와요.<span className="tools" style={{ marginTop: 10 }}><button className="btn danger" disabled={busy} onClick={stop}>멈추기</button><button className="btn" onClick={() => setAsk(false)}>취소</button></span></span></div>)}
        </section>
      </div>
      <div className="png-stage probe" ref={probe} aria-hidden="true" inert><EmbedView d={pub?.data ?? data} /></div>
      <div className="cta-bar">
        <button className="btn" onClick={edit}><Icon name="back" size={20} />편집</button>
        <button className="btn primary" disabled={busy || pub === undefined || (live && !changed)} onClick={go}>{busy ? "처리하는 중" : !live ? "게시하기" : changed ? "다시 게시" : "게시됨"}</button>
      </div>
    </div>
  );
}

function Switch({ on, label, sub, set, disabled }: { on: boolean; label: string; sub: string; set: (v: boolean) => void; disabled?: boolean }) {
  return <button className="toggle" role="switch" aria-checked={on && !disabled} disabled={disabled} onClick={() => set(!on)}><span><b>{label}</b><small>{sub}</small></span><i /></button>;
}
function Copy({ label, hint, value, area }: { label: string; hint: string; value: string; area?: boolean }) {
  const { toast } = useStore();
  const box = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); toast(`${label}를 복사했어요`); }
    catch { box.current?.focus(); box.current?.select(); toast("글자를 선택해 두었어요. 길게 눌러 복사해 주세요"); }
  };
  return <div className="copy"><span className="label">{label}<small>{hint}</small></span><div><textarea ref={box} readOnly rows={area ? 3 : 1} wrap={area ? "soft" : "off"} value={value} aria-label={label} onFocus={(e) => e.target.select()} /><button className="btn primary" onClick={copy}>복사</button></div></div>;
}
