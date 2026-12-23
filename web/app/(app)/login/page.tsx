"use client";
import type { Provider } from "@supabase/supabase-js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "@/components/Icon";
import { useStore } from "@/lib/store";
import { sb } from "@/lib/supabase.ts";

const WAIT = 60; // 인증번호를 다시 보낼 수 있을 때까지(초)

export default function Login() {
  const { ready, user, draft, toast } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [left, setLeft] = useState(0);

  useEffect(() => {
    // 공급자 화면에서 취소하거나 실패하면 주소에 이유가 붙어 돌아온다
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
    const why = q.get("error") ?? h.get("error");
    if (!why) return;
    setErr(why === "access_denied" ? "로그인을 취소했어요. 다시 하려면 아래에서 골라 주세요." : "로그인을 마치지 못했어요. 다시 시도하거나 다른 방법을 골라 주세요.");
    history.replaceState(null, "", "/login");
  }, []);
  useEffect(() => {
    if (!ready || !user) return;
    toast(`${user.name}님, 로그인했어요`);
    router.replace(draft.text.trim() ? "/create/edit" : "/library"); // 만들던 차트가 있으면 이어서
  }, [ready, user]); // eslint-disable-line
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  useEffect(() => { const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy(""); }; addEventListener("pageshow", back); return () => removeEventListener("pageshow", back); }, []);

  const social = async (provider: string) => {
    setBusy(provider); setErr("");
    const { error } = await sb.auth.signInWithOAuth({ provider: provider as Provider, options: { redirectTo: `${location.origin}/login` } });
    if (error) { setBusy(""); setErr("로그인 화면을 열지 못했어요. 다시 눌러 주세요."); }
  };
  const send = async (to: string) => {
    setBusy("mail"); setErr("");
    const { error } = await sb.auth.signInWithOtp({ email: to, options: { shouldCreateUser: true } });
    setBusy("");
    if (error) { setErr(error.status === 429 ? "메일을 너무 자주 보냈어요. 잠시 뒤 다시 눌러 주세요." : error.code === "email_address_invalid" || error.code === "validation_failed" ? "이메일 주소를 확인해 주세요." : "메일을 보내지 못했어요. 잠시 뒤 다시 눌러 주세요."); return; }
    setSent(to); setCode(""); setLeft(WAIT);
  };
  const verify = async (token: string) => {
    setBusy("code"); setErr("");
    const { error } = await sb.auth.verifyOtp({ email: sent, token, type: "email" });
    setBusy("");
    if (error) setErr(error.status === 429 ? "너무 여러 번 시도했어요. 잠시 뒤 다시 해 주세요." : error.status === 0 || !error.status ? "인터넷 연결을 확인해 주세요." : "번호가 맞지 않거나 시간이 지났어요. 가장 최근 메일의 번호인지 확인해 주세요.");
  };
  const submit = (e: FormEvent) => { e.preventDefault(); if (busy) return; if (sent) { if (code.length === 6) void verify(code); } else void send(email.trim()); };

  if (!ready || user) return <div className="login" role="status"><p className="muted">확인하는 중이에요…</p></div>;
  return (
    <div className="card stack login">
      <div><h1>로그인</h1><p className="muted">휴대폰과 PC에서 같은 차트를 볼 수 있어요.</p></div>
      {err && <div className="note bad" role="alert"><Icon name="info" size={20} /><span>{err}</span></div>}
      {!sent && <>
        <div className="stack-s">
          <button className="btn kakao" disabled={!!busy} onClick={() => social("kakao")}>카카오로 로그인</button>
          <button className="btn naver" disabled={!!busy} onClick={() => social("custom:naver")}>네이버로 로그인</button>
          <button className="btn google" disabled={!!busy} onClick={() => social("google")}>Google로 로그인</button>
        </div>
        <p className="or">또는</p>
      </>}
      <form className="stack-s" onSubmit={submit}>
        {!sent ? <>
          <label className="field"><span>이메일</span><input type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" /></label>
          <button className="btn primary" disabled={!!busy || !email.trim()}><Icon name="mail" size={20} />{busy === "mail" ? "보내는 중" : "인증번호 받기"}</button>
        </> : <>
          <p><b>{sent}</b>로 6자리 번호를 보냈어요. 안 보이면 스팸함도 확인해 주세요.</p>
          <label className="field code"><span>인증번호</span><input autoFocus autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6 && !busy) void verify(v); }} /></label>
          <button className="btn primary" disabled={!!busy || code.length < 6}>{busy === "code" ? "확인하는 중" : "로그인"}</button>
          <div className="row"><button type="button" className="link" onClick={() => { setSent(""); setErr(""); }}>이메일 바꾸기</button>
            <button type="button" className="link" disabled={left > 0 || !!busy} onClick={() => void send(sent)}>{left > 0 ? `${left}초 뒤 다시 보내기` : "번호 다시 보내기"}</button></div>
        </>}
      </form>
      <p className="muted small">로그인하지 않아도 차트를 만들고 이 브라우저에 저장할 수 있어요. <Link className="link inline" href="/privacy">저장하는 정보</Link></p>
    </div>
  );
}
