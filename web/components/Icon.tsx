const P: Record<string, string> = {
  home: "M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  plus: "M12 5v14M5 12h14",
  library: "M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4",
  bar: "M5 20v-7M12 20V5M19 20v-10",
  line: "M4 17l5-6 4 3 7-9",
  donut: "M12 4a8 8 0 1 0 8 8h-4.5A3.5 3.5 0 1 1 12 8.500z",
  table: "M4 5h16v14H4zM4 10h16M4 14.500h16M10 5v14",
  stack: "M6 20V9h3v11zM6 14h3M14 20V5h3v15zM14 11h3",
  stack100: "M6 20V4h3v16zM6 11h3M14 20V4h3v16zM14 14h3",
  area: "M4 19V14l5-5 4 3 7-7v14z",
  stackarea: "M4 19V12l5-4 4 2 7-6v15zM4 16l5-3 4 2 7-4",
  treemap: "M4 5h16v14H4zM12 5v14M12 12h8M16 12v7",
  scatter: "M4 4v16h16M9 14v.1M12 9v.1M15 12v.1M17 7v.1M11 16.500v.1",
  hist: "M4 20h16M5 20v-4h3.500v4M8.500 20V9H12v11M12 20V5h3.500v15M15.500 20v-7H19v7",
  heatmap: "M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16",
  radar: "M12 3.500l8 6-3 10H7l-3-10zM12 8l4 3-1.500 5h-5L8 11z",
  paste: "M9 4h6v3H9zM9 5.500H6V20h12V5.500h-3M9 12h6M9 16h4",
  file: "M7 3h7l4 4v14H7zM14 3v4h4M12.500 17v-6M10 13.500l2.500-2.500 2.500 2.500",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5",
  search: "M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13zM15.500 15.500 20 20",
  check: "M5 12.500l4.500 4.500L19 7.500",
  warn: "M12 4 21 19H3zM12 10v4M12 16.600v.1",
  info: "M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17zM12 11v5M12 8v.1",
  sun: "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M18.400 5.600l-1.100 1.100M6.700 17.300l-1.100 1.100",
  hash: "M9.500 4 7.500 20M16.500 4l-2 16M4.500 9h15.500M4 15h15.500",
  help: "M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17zM9.700 9.800a2.300 2.300 0 1 1 3.600 1.900c-.8.6-1.300 1-1.300 2M12 16.300v.1",
  spark: "M12 4l1.900 5.100L19 11l-5.100 1.900L12 18l-1.900-5.100L5 11l5.100-1.900zM18.500 16.500v4M16.500 18.500h4",
  image: "M4 5h16v14H4zM4 16l4.500-4.500 3.500 3.500 2.500-2.500L20 18M15.500 8.500v.1",
  user: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.500 20c.6-3.700 3.600-5.500 7.500-5.500s6.900 1.800 7.500 5.500",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  back: "M14.500 5.500 8 12l6.500 6.500",
  next: "M9.500 5.500 16 12l-6.500 6.500",
};
export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>;
}
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs><linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#3AA0F3" /><stop offset="1" stopColor="#005FB8" /></linearGradient></defs>
      <rect width="64" height="64" rx="13" fill="url(#logo-g)" /><rect x="14" y="35" width="10" height="15" rx="2.500" fill="#fff" fillOpacity=".78" />
      <rect x="27" y="25" width="10" height="25" rx="2.500" fill="#fff" fillOpacity=".9" /><rect x="40" y="14" width="10" height="36" rx="2.500" fill="#fff" />
    </svg>
  );
}
