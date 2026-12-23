"use client";
import { useEffect, useState } from "react";
import { EmbedView } from "./EmbedView";
import { hostOf, rpc, type EmbedData } from "@/lib/embed.ts";

/** 조회 수 1 올리기. 사이트 이름만 보내고, 같은 탭에서 30분 안에 다시 열면 세지 않는다. */
export function ViewCount({ code }: { code: string }) {
  useEffect(() => {
    const from = hostOf(document.referrer);
    if (from === location.hostname) return; // 내가 '새 창에서 보기'로 연 것
    const k = `glance.seen.${code}`, now = Date.now();
    try { if (now - Number(sessionStorage.getItem(k) ?? 0) < 1_800_000) return; sessionStorage.setItem(k, String(now)); } catch { /* 저장을 막은 브라우저는 그냥 센다 */ }
    rpc("glance_view", { p_code: code, p_host: from }).catch(() => {});
  }, [code]);
  return null;
}

/** 볼 수 없는 차트. 주인이 로그인한 브라우저에서 직접 열었으면 '나만' 차트를 보여 준다. */
export function Gate({ code }: { code: string }) {
  const [mine, setMine] = useState<EmbedData | null>(null);
  useEffect(() => {
    if (!code || window.top !== window.self) return;
    try { if (!localStorage.getItem("glance.auth")) return; } catch { return; }
    let on = true;
    import("@/lib/supabase.ts").then((m) => m.fetchPrivate(code)).then((d) => { if (on && d) setMine(d); }).catch(() => {});
    return () => { on = false; };
  }, [code]);
  if (mine) return <><p className="only-me">나만 볼 수 있는 차트예요. 다른 사람에게는 보이지 않아요.</p><EmbedView d={mine} fill /></>;
  return <article className="embed gone"><h1>지금은 볼 수 없는 차트예요.</h1></article>;
}
