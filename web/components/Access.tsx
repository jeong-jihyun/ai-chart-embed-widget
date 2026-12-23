"use client";
import { useState, type FormEvent } from "react";
import { Icon } from "./Icon";
import { MAX_DOMAINS, SCOPE_NAME, cleanDomain, type Scope } from "@/lib/embed.ts";

const SUB: Record<Scope, string> = { public: "검색 엔진에 알려요. 실제로 나오기까지는 시간이 걸려요", link: "링크나 붙인 곳에서 볼 수 있어요. 검색에는 나오지 않아요", private: "로그인한 나만 봐요. 붙인 곳에서는 보이지 않아요" };
export type AccessValue = { scope: Scope; domains: string[] };

export function Access({ value, set, busy }: { value: AccessValue; set: (v: AccessValue) => void; busy: boolean }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const add = (e: FormEvent) => {
    e.preventDefault();
    const d = cleanDomain(text);
    if (!d) { setErr("사이트 주소를 확인해 주세요. 예: myblog.tistory.com"); return; }
    if (value.domains.includes(d)) { setErr("이미 넣은 사이트예요"); return; }
    if (value.domains.length >= MAX_DOMAINS) { setErr(`${MAX_DOMAINS}곳까지 넣을 수 있어요`); return; }
    setErr(""); setText(""); set({ ...value, domains: [...value.domains, d] });
  };
  return (
    <div className="card panel">
      <div><span className="label" id="scope"><b>볼 수 있는 사람</b></span>
        <div role="radiogroup" aria-labelledby="scope">{(Object.keys(SUB) as Scope[]).map((s) => (
          <button key={s} className="radio tall" role="radio" aria-checked={value.scope === s} disabled={busy} onClick={() => set({ ...value, scope: s })}><i /><span><b>{SCOPE_NAME[s]}</b><small>{SUB[s]}</small></span></button>
        ))}</div>
      </div>
      {value.scope !== "private" && <form onSubmit={add} className="stack-s">
        <label className="label" htmlFor="site" style={{ margin: 0 }}><b>허용할 사이트</b><small style={{ display: "block" }}>{value.domains.length ? "아래 사이트에 붙인 것만 열려요. 링크로 바로 열 수도 없어요" : "비워 두면 어디에 붙여도 열려요"}</small></label>
        {value.domains.length > 0 && <ul className="sites">{value.domains.map((d) => <li key={d}><span>{d}</span><button type="button" className="icon-btn" disabled={busy} aria-label={`${d} 빼기`} onClick={() => set({ ...value, domains: value.domains.filter((x) => x !== d) })}><Icon name="trash" size={18} /></button></li>)}</ul>}
        <div className="add"><input id="site" value={text} onChange={(e) => { setText(e.target.value); setErr(""); }} placeholder="myblog.tistory.com" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} /><button className="btn" disabled={busy || !text.trim()}>넣기</button></div>
        {err && <p className="err" role="alert">{err}</p>}
      </form>}
    </div>
  );
}
