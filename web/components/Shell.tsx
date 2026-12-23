"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { KeyboardEvent, ReactNode } from "react";
import { Icon, Logo } from "./Icon";
import { EMPTY, useStore } from "@/lib/store";

const NAV = [
  { href: "/", label: "홈", icon: "home" },
  { href: "/create", label: "만들기", icon: "plus" },
  { href: "/library", label: "보관함", icon: "library" },
  { href: "/settings", label: "설정", icon: "settings" },
];

/** 하나를 고르는 단추 묶음(라디오·탭)은 화살표 키로도 옮겨 다닌다 */
function arrows(e: KeyboardEvent<HTMLElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], el = e.target as HTMLElement, role = el.getAttribute("role");
  if (!step || (role !== "radio" && role !== "tab")) return;
  const all = [...(el.closest('[role="radiogroup"],[role="tablist"]')?.querySelectorAll<HTMLElement>(`[role="${role}"]:not(:disabled)`) ?? [])], next = all[(all.indexOf(el) + step + all.length) % all.length];
  if (next) { e.preventDefault(); next.focus(); next.click(); }
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { ready, user } = useStore();
  const on = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const links = NAV.map((n) => (
    <Link key={n.href} href={n.href} className={on(n.href) ? "on" : ""} aria-current={on(n.href) ? "page" : undefined}>
      <Icon name={n.icon} /><span>{n.label}</span>
    </Link>
  ));
  const brand = <Link href="/" className="brand"><Logo /><span><b>한눈</b><small>표를 차트로</small></span></Link>;
  return (
    <div className="shell">
      <a className="skip" href="#main">본문으로 건너뛰기</a>
      <aside className="side"><nav aria-label="주 메뉴">{links}</nav></aside>
      <header className="top">{brand}
        {ready && path !== "/login" && (user
          ? <Link href="/settings" className="account" aria-label={`${user.name} 계정 설정`}><i aria-hidden="true">{[...user.name][0]?.toUpperCase()}</i></Link>
          : <Link href="/login" className="account text">로그인</Link>)}
      </header>
      <main className="content" id="main" tabIndex={-1} onKeyDown={arrows}>{children}</main>
      <nav className="tabs" aria-label="주 메뉴">{links}</nav>
    </div>
  );
}

const STEPS = ["데이터", "추천", "편집", "게시"];
export function Stepper({ now }: { now: number }) {
  return (
    <ol className="steps" aria-label="만드는 순서">
      {STEPS.map((s, i) => (
        <li key={s} className={i < now ? "done" : i === now ? "now" : ""} aria-current={i === now ? "step" : undefined}>
          <i>{i < now ? <Icon name="check" size={14} /> : i + 1}</i><span>{s}</span>
        </li>
      ))}
    </ol>
  );
}

/** 새 차트를 시작한다. 만들던 표가 있으면 지우지 않고 이어서 연다. */
export function useNewChart() {
  const { setDraft, draft, toast } = useStore();
  const router = useRouter();
  return (preset?: { text: string; title: string }) => {
    const prev = draft;
    setDraft({ ...EMPTY, ...preset });
    if (prev.text.trim() && prev.text !== preset?.text) toast("만들던 표를 새로 바꿨어요", { label: "되돌리기", run: () => setDraft(prev) });
    router.push("/create");
  };
}
