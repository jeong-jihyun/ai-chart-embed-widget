"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AxisStart, ChartType, Role, WarnCode } from "./core.ts";
import { dropAll, dropChart, fetchCharts, fetchEmbed, fetchLive, putChart, restoreEmbed, sb, type Embed, type LiveInfo, type SaveError } from "./supabase.ts";

export type Palette = "blue" | "orange" | "purple" | "pink";

export type Draft = {
  id: string | null; // 보관함에서 연 차트면 그 번호
  text: string;
  title: string;
  roles: Role[] | null; // 사용자가 바꾼 열 종류 (없으면 자동 판별)
  dropTotal: boolean;
  mergeDuplicates: boolean;
  split: boolean; // 항목 열이 하나 더 있을 때 그 값마다 나눠 그릴지
  type: ChartType | null; // 사용자가 고른 차트 (없으면 추천 1순위)
  note: string; // 차트 아래 설명·출처
  palette: Palette;
  axis: AxisStart;
  fold: boolean; // 도넛의 작은 조각을 '기타'로 묶을지
  dismissed: Partial<Record<WarnCode, string>>; // 그대로 두기로 한 경고와 이유
};
export type SavedChart = Draft & { id: string; type: ChartType; updatedAt: number };
export type User = { id: string; name: string; email: string; via: string };
export type Settings = { theme: "system" | "light" | "dark"; numbers: "short" | "full" };

export const EMPTY: Draft = { id: null, text: "", title: "", roles: null, dropTotal: true, mergeDuplicates: true, split: true, type: null, note: "", palette: "blue", axis: "auto", fold: false, dismissed: {} };
const OLD: Partial<Draft> = { split: false }; // 이 칸이 생기기 전에 저장한 차트는 모양을 바꾸지 않는다
const DEFAULTS: Settings = { theme: "system", numbers: "short" };

type Store = {
  ready: boolean;
  draft: Draft;
  setDraft: (d: Partial<Draft>) => void;
  user: User | null; // 로그인한 사람 (없으면 이 브라우저에 저장)
  charts: SavedChart[]; // 로그인했으면 내 계정의 차트, 아니면 이 브라우저의 차트
  local: SavedChart[]; // 이 브라우저에만 있는 차트
  live: string[]; // 게시 중인 차트 번호
  info: Record<string, LiveInfo>; // 게시 중인 차트의 공개 범위와 조회 수
  loading: boolean;
  loadError: boolean;
  reload: () => Promise<void>;
  save: (c: Draft & { type: ChartType }) => Promise<{ id: string; error: SaveError }>;
  update: (c: SavedChart) => Promise<SaveError>; // 만들던 표는 그대로 두고 저장한 차트만 바꾼다
  remove: (id: string) => Promise<boolean>;
  restore: (c: SavedChart) => Promise<void>;
  clearAll: () => Promise<boolean>;
  importLocal: () => Promise<{ moved: number; error: SaveError }>;
  signOut: () => Promise<void>;
  settings: Settings;
  setSettings: (s: Partial<Settings>) => void;
  toast: (msg: string, action?: { label: string; run: () => void }) => void;
};
const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error("StoreProvider 없음"); return s; };

const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

const VIA: Record<string, string> = { google: "구글", kakao: "카카오", "custom:naver": "네이버", email: "이메일" };
function toUser(u: { id: string; email?: string; user_metadata?: Record<string, unknown>; app_metadata?: { provider?: string } }): User {
  const m = u.user_metadata ?? {}, text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const email = u.email ?? "";
  return { id: u.id, email, name: text(m.nickname) || text(m.name) || text(m.full_name) || email.split("@")[0] || "내 계정", via: VIA[u.app_metadata?.provider ?? ""] ?? "" };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [draft, setD] = useState<Draft>(EMPTY);
  const [local, setLocal] = useState<SavedChart[]>([]);
  const [mine, setMine] = useState<SavedChart[]>([]);
  const [info, setInfo] = useState<Record<string, LiveInfo>>({});
  const gone = useRef(new Map<string, Embed>()); // 방금 지운 차트의 게시 정보 (되돌리기용)
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const who = useRef<string | null>(null); // 늦게 온 응답이 다른 사람 화면에 섞이지 않게
  const [settings, setS] = useState<Settings>(DEFAULTS);
  const [msg, setMsg] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    setD({ ...EMPTY, ...OLD, ...read("glance.draft", EMPTY) });
    setLocal(read<SavedChart[]>("glance.charts", []).map((c) => ({ ...EMPTY, ...OLD, ...c }))); // 예전에 저장한 차트에는 없던 칸을 채운다
    setS({ ...DEFAULTS, ...read("glance.settings", DEFAULTS) });
    let on = true;
    const apply = (u: Parameters<typeof toUser>[0] | null | undefined) => {
      if (!on) return;
      const next = u ? toUser(u) : null;
      if ((next?.id ?? null) === who.current) return;
      who.current = next?.id ?? null;
      setMine([]); setInfo({}); gone.current.clear(); setLoadError(false); setLoading(!!next); setUser(next);
    };
    // 이 콜백 안에서 sb를 기다리면 서로 막히므로 값만 옮긴다
    const { data } = sb.auth.onAuthStateChange((e, session) => { apply(session?.user); if (e === "INITIAL_SESSION" && on) setReady(true); });
    const slow = setTimeout(() => on && setReady(true), 2500); // 인터넷이 끊겨 로그인 확인이 늦어도 화면은 연다
    return () => { on = false; clearTimeout(slow); data.subscription.unsubscribe(); };
  }, []);

  const reload = useCallback(async () => {
    const id = who.current;
    if (!id) return;
    const [{ list, error }, pub] = await Promise.all([fetchCharts().catch(() => ({ list: [], error: "network" as const })), fetchLive().catch(() => ({ live: {}, error: "network" as const }))]);
    if (who.current !== id) return;
    if (!error) setMine(list.map((c) => ({ ...EMPTY, ...OLD, ...c })));
    if (!pub.error) setInfo(pub.live);
    setLoadError(!!error); setLoading(false);
  }, []);
  useEffect(() => {
    if (!user) return;
    void reload();
    const back = () => { if (document.visibilityState === "visible") void reload(); }; // 다른 기기에서 고친 것을 돌아왔을 때 보여 준다
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [user, reload]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => write("glance.draft", draft), 250);
    return () => clearTimeout(t);
  }, [draft, ready]);
  useEffect(() => {
    if (!ready) return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { document.documentElement.dataset.theme = settings.theme === "system" ? (mq.matches ? "dark" : "light") : settings.theme; };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme, ready]);

  const toast = useCallback((text: string, action?: { label: string; run: () => void }) => {
    clearTimeout(timer.current);
    setMsg({ text, action });
    timer.current = setTimeout(() => setMsg(null), action ? 6000 : 3000);
  }, []);
  const setDraft = useCallback((d: Partial<Draft>) => setD((p) => ({ ...p, ...d })), []);

  const value = useMemo<Store>(() => {
    const live = Object.keys(info), off = (id: string) => setInfo(({ [id]: _, ...rest }) => rest);
    const putLocal = (next: SavedChart[]) => { const ok = write("glance.charts", next); if (ok) setLocal(next); return ok; };
    const sorted = (l: SavedChart[]) => [...l].sort((a, b) => b.updatedAt - a.updatedAt);
    const add = (c: SavedChart) => (l: SavedChart[]) => sorted([c, ...l.filter((x) => x.id !== c.id)]);
    const wipeDraft = () => { setD(EMPTY); write("glance.draft", EMPTY); };
    const net = (p: Promise<SaveError>) => p.catch(() => "network" as const);
    return {
      ready, draft, setDraft, settings, toast, user, local, live, info, loading, loadError, reload, charts: user ? mine : local,
      save: async (c) => {
        const item: SavedChart = { ...c, id: c.id ?? crypto.randomUUID(), updatedAt: Date.now() };
        if (user) {
          const err = await net(putChart(item));
          if (err) { setD((d) => ({ ...d, id: item.id })); return { id: item.id, error: err }; } // 표는 그대로 두고, 다시 눌러도 두 개가 되지 않게 번호를 고정
          setMine(add(item));
        } else if (!putLocal(add(item)(local))) return { id: item.id, error: "full" };
        wipeDraft();
        return { id: item.id, error: "" };
      },
      update: async (c) => {
        if (!user) return putLocal(add(c)(local)) ? "" : "full";
        const err = await net(putChart(c));
        if (!err) setMine(add(c));
        return err;
      },
      remove: async (id) => {
        if (!user) return putLocal(local.filter((c) => c.id !== id));
        if (live.includes(id)) {
          const r = await fetchEmbed(id).catch(() => null);
          if (!r || r.error) return false; // 되돌릴 수 없는 채로 지우지 않는다
          if (r.embed) gone.current.set(id, r.embed);
        }
        if (await net(dropChart(id))) return false;
        off(id);
        setMine((l) => l.filter((c) => c.id !== id));
        return true;
      },
      restore: async (c) => {
        if (!user) { putLocal(add(c)(local)); return; }
        if (await net(putChart(c))) { toast("되돌리지 못했어요. 인터넷 연결을 확인해 주세요"); return; }
        setMine(add(c));
        const e = gone.current.get(c.id);
        if (!e) return;
        if (await net(restoreEmbed(e))) toast("차트는 되돌렸지만 게시는 되살리지 못했어요. 다시 게시해 주세요");
        else { gone.current.delete(c.id); if (e.live) setInfo((l) => ({ ...l, [c.id]: { scope: e.scope, views: 0 } })); }
      },
      clearAll: async () => {
        if (user) { if (await net(dropAll(user.id))) return false; setMine([]); setInfo({}); } else if (!putLocal([])) return false;
        wipeDraft();
        return true;
      },
      importLocal: async () => {
        let left = local, error: SaveError = "";
        const moved: SavedChart[] = [];
        for (const c of local) {
          error = await net(putChart(c));
          if (error) break;
          moved.push(c); left = left.filter((x) => x.id !== c.id); // 옮겨진 것만 이 브라우저에서 지운다
        }
        putLocal(left);
        setMine((l) => moved.reduce((acc, c) => add(c)(acc), l));
        return { moved: moved.length, error };
      },
      signOut: async () => {
        await sb.auth.signOut({ scope: "local" });
        wipeDraft(); // 함께 쓰는 컴퓨터에 만들던 표가 남지 않게
      },
      setSettings: (s) => { const next = { ...settings, ...s }; setS(next); write("glance.settings", next); },
    };
  }, [ready, draft, setDraft, user, mine, local, info, loading, loadError, reload, settings, toast]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toast-area" role="status" aria-live="polite">
        {msg && (
          <div className="toast">
            <span>{msg.text}</span>
            {msg.action && <button onClick={() => { msg.action!.run(); setMsg(null); }}>{msg.action.label}</button>}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
