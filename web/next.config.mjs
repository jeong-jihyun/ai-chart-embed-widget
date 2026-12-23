import path from "node:path";
/** @type {import('next').NextConfig} */
export default { turbopack: { root: path.resolve(import.meta.dirname) }, devIndicators: false,
  // 게시한 차트(/e/)만 다른 사이트에 넣을 수 있다. 나머지 화면은 남의 사이트 안에서 열리지 않게 막는다
  headers: async () => [{ source: "/((?!e/).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }] }, { source: "/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] }] };
