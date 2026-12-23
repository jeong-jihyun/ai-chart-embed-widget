import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

export const metadata: Metadata = {
  appleWebApp: { title: "한눈", capable: true, statusBarStyle: "default" },
  openGraph: { siteName: "한눈", title: "한눈 — 표를 붙이면 차트가 돼요", description: "표를 붙여넣으면 어울리는 차트를 이유와 함께 추천해 줘요.", locale: "ko_KR", type: "website" },
  metadataBase: new URL("https://glance-chart.vercel.app"),
  title: { default: "한눈 — 표를 붙이면 차트가 돼요", template: "%s | 한눈" },
  description: "엑셀·구글 시트의 표를 붙여넣으면 어울리는 차트를 이유와 함께 추천해 줘요.",
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#EEF3F9" }, { media: "(prefers-color-scheme: dark)", color: "#1C1F25" }],
};
const THEME = `try{var t=(JSON.parse(localStorage.getItem("glance.settings")||"{}")).theme;document.documentElement.dataset.theme=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch(e){}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body>{children}</body>
    </html>
  );
}
