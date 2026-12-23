import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "저장하는 정보" };
const LIST: [string, string[]][] = [
  ["로그인하지 않았을 때", ["표와 차트, 화면 설정은 이 브라우저에만 저장돼요. 서버로 보내지 않아요."]],
  ["로그인했을 때", ["로그인한 곳(카카오·네이버·구글·이메일)에서 받은 이메일과 이름, 저장한 표와 차트를 서버에 보관해요.", "저장한 차트는 나만 볼 수 있어요. 게시한 차트만 고른 범위의 사람에게 보여요.", "로그인 계정은 같은 운영자의 다른 앱과 함께 써요. 차트는 한눈에서만 써요."]],
  ["게시했을 때", ["차트에 그린 숫자와 제목, 설명만 내보내요. 붙여넣은 원본 표와 그리지 않은 열은 내보내지 않아요.", "조회 수에는 날짜, 열린 사이트 이름, 횟수만 남겨요. 누가 봤는지는 남기지 않아요."]],
  ["AI 제목을 눌렀을 때", ["표에서 계산한 문장 몇 줄과 열 이름만 구글 Gemini에 보내요. 무료로 쓰는 서비스라 보낸 문장이 구글의 서비스 개선에 쓰일 수 있어요. 표 원본은 보내지 않아요."]],
  ["지우는 방법", ["보관함에서 차트를 하나씩, 설정에서 한꺼번에 지울 수 있어요. 지우면 게시한 차트와 조회 수도 함께 사라져요."]],
];
export default function Privacy() {
  return (
    <div className="stack narrow">
      <h1>저장하는 정보</h1>
      {LIST.map(([h, items]) => <section key={h} className="stack-s"><h2>{h}</h2><ul className="card plain-list">{items.map((t) => <li key={t}>{t}</li>)}</ul></section>)}
      <p><Link className="btn" href="/settings">설정으로</Link></p>
    </div>
  );
}
