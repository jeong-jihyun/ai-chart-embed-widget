import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "한눈 — 표를 차트로", short_name: "한눈", description: "표를 붙이면 어울리는 차트를 추천해 줘요", start_url: "/", display: "standalone", lang: "ko", background_color: "#F8FAFD", theme_color: "#EEF3F9",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] };
}
