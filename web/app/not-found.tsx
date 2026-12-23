import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "없는 화면" };
export default function NotFound() { return <main className="content"><div className="card blank"><h1>찾는 화면이 없어요</h1><p>주소가 바뀌었거나 지워진 화면이에요.</p><Link className="btn primary" href="/">홈으로</Link></div></main>; }
