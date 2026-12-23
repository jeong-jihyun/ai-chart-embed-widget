"use client";
import { useState } from "react";
import { useStore, type Settings } from "@/lib/store";

const HELP = [
  ["표는 어떻게 넣나요?", "엑셀이나 구글 시트에서 제목 줄까지 함께 선택해 복사한 뒤, 만들기 화면에 붙여넣으세요. CSV 파일도 열 수 있어요."],
  ["추천은 무엇을 보고 하나요?", "날짜·숫자·항목 열이 몇 개인지만 봐요. 내용의 뜻은 판단하지 않아서 이유와 다른 후보를 함께 보여 드려요."],
  ["빈 칸은 어떻게 되나요?", "지우거나 0으로 바꾸지 않아요. 선은 그 자리에서 끊기고 표에는 '값 없음'으로 나와요."],
];

function Choice<K extends keyof Settings>({ label, k, items }: { label: string; k: K; items: [Settings[K], string][] }) {
  const { settings, setSettings } = useStore();
  return (
    <div className="setting"><b id={`s-${k}`}>{label}</b>
      <div className="seg" role="radiogroup" aria-labelledby={`s-${k}`}>
        {items.map(([v, t]) => <button key={v} role="radio" aria-checked={settings[k] === v} onClick={() => setSettings({ [k]: v })}>{t}</button>)}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { charts, clearAll, toast } = useStore();
  const [ask, setAsk] = useState(false);
  return (
    <div className="stack narrow">
      <h1>설정</h1>
      <section className="card group">
        <Choice label="화면 밝기" k="theme" items={[["system", "기기 따라"], ["light", "밝게"], ["dark", "어둡게"]]} />
        <Choice label="차트 숫자" k="numbers" items={[["short", "4,820만"], ["full", "48,200,000"]]} />
      </section>
      <section className="stack-s"><h2>도움말</h2>
        <div className="card group">{HELP.map(([q, a]) => <details key={q} className="fold flat"><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
      <section className="stack-s"><h2>내 데이터</h2>
        <div className="card group pad">
          <p>붙여넣은 표와 차트는 이 브라우저 안에만 저장되고 서버로 보내지 않아요.</p>
          {!ask ? <button className="btn ghost" disabled={!charts.length} onClick={() => setAsk(true)}>저장한 차트 모두 지우기 ({charts.length})</button>
            : <div className="tools"><button className="btn danger" onClick={() => { clearAll(); setAsk(false); toast("모두 지웠어요"); }}>{charts.length}개 모두 지우기</button><button className="btn ghost" onClick={() => setAsk(false)}>취소</button></div>}
        </div>
      </section>
    </div>
  );
}
