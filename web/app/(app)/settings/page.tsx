"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { LocalCharts } from "@/components/LocalCharts";
import { useStore, type Settings } from "@/lib/store";

const HELP = [
  ["표는 어떻게 넣나요?", "엑셀이나 구글 시트에서 제목 줄까지 함께 선택해 복사한 뒤, 만들기 화면에 붙여넣으세요. 엑셀(.xlsx), CSV, JSON, XML 파일도 열 수 있어요. JSON은 [{\"월\": \"1월\", \"매출\": 100}, …] 모양이 가장 잘 맞아요."],
  ["추천은 무엇을 보고 하나요?", "날짜·숫자·항목 열이 몇 개인지만 봐요. 내용의 뜻은 판단하지 않아서 이유와 다른 후보를 함께 보여 드려요."],
  ["블로그에는 어떻게 붙이나요?", "차트를 게시하면 붙이는 코드와 링크가 나와요. HTML을 넣을 수 있는 곳에는 코드를, 나머지에는 링크나 PNG 이미지를 쓰세요. 워드프레스는 '사용자 정의 HTML' 블록에 넣고 관리자나 편집자 계정으로 올리세요. 워드프레스닷컴은 요금제에 따라 코드가 지워질 수 있어요. 차트를 고친 뒤에는 '다시 게시'를 눌러야 붙인 곳도 바뀌어요."],
  ["매달 숫자만 바꾸려면요?", "보관함에서 '게시 관리'를 누르고 '데이터만 바꾸기'를 고르세요. 모양과 붙여 둔 코드는 그대로 두고 표만 새것으로 바꿔요."],
  ["조회 수에는 무엇이 남나요?", "날짜, 열린 사이트 이름, 횟수만 남아요. 누가 봤는지는 남기지 않아요."],
  ["빈 칸은 어떻게 되나요?", "지우거나 0으로 바꾸지 않아요. 선은 그 자리에서 끊기고 표에는 '값 없음'으로 나와요."],
];

function Choice<K extends keyof Settings>({ icon, label, sub, k, items }: { icon: string; label: string; sub: string; k: K; items: [Settings[K], string][] }) {
  const { settings, setSettings } = useStore();
  return (
    <label className="card setting"><Icon name={icon} /><span><b>{label}</b><small>{sub}</small></span>
      <select value={settings[k]} onChange={(e) => setSettings({ [k]: e.target.value })}>{items.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
    </label>
  );
}

export default function SettingsPage() {
  const { ready, live, charts, clearAll, toast, user, signOut, loading, loadError } = useStore();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="stack narrow">
      <h1>설정</h1>
      {ready && <section className="stack-s"><h2>계정</h2>
        <div className="card setting"><Icon name="user" />
          {user ? <><span><b>{user.name}</b><small>{[user.via && `${user.via} 로그인`, user.email].filter(Boolean).join(" · ")}</small></span><button className="btn" onClick={async () => { await signOut(); toast("로그아웃했어요"); }}>로그아웃</button></>
            : <><span><b>로그인하지 않았어요</b><small>로그인하면 여러 기기에서 같은 차트를 봐요</small></span><Link className="btn primary" href="/login">로그인</Link></>}
        </div>
        <LocalCharts />
      </section>}
      <section className="stack-s"><h2>화면</h2>
        <div className="group">
          <Choice icon="sun" label="밝기" sub="앱 전체의 밝기" k="theme" items={[["system", "기기 따라"], ["light", "밝게"], ["dark", "어둡게"]]} />
          <Choice icon="hash" label="차트 숫자" sub="축과 막대에 적는 방식" k="numbers" items={[["short", "4,820만"], ["full", "48,200,000"]]} />
        </div>
      </section>
      <section className="stack-s"><h2>내 데이터</h2>
        <div className="card setting wrap"><Icon name="library" />
          <span><b>{user ? "내 계정에 저장돼요" : "이 브라우저에만 저장돼요"}</b><small>{user ? "게시한 차트만 남에게 보여요. 100개까지 저장돼요." : "표와 차트를 서버에 저장하지 않아요."} AI 제목을 누를 때만 계산한 문장 몇 줄과 열 이름을 보내요</small></span>
          {!ask ? <button className="btn" disabled={!charts.length || loading || loadError} onClick={() => setAsk(true)}>모두 지우기 ({charts.length})</button>
            : <div className="tools"><button className="btn danger" disabled={busy} onClick={async () => { setBusy(true); const ok = await clearAll(); setBusy(false); if (ok) setAsk(false); toast(ok ? "모두 지웠어요" : "지우지 못했어요. 다시 눌러 주세요"); }}>{charts.length}개 지우기{live.length > 0 && ` (게시 중 ${live.length}개 포함)`}</button><button className="btn" onClick={() => setAsk(false)}>취소</button></div>}
        </div>
      </section>
      <section className="stack-s"><h2>도움말</h2>
        <div className="group">{HELP.map(([q, a]) => <details key={q} className="card fold"><summary><Icon name="help" />{q}</summary><p>{a}</p></details>)}</div>
        <p><Link className="more" href="/privacy">저장하는 정보 자세히 보기<Icon name="next" size={18} /></Link></p>
      </section>
    </div>
  );
}
