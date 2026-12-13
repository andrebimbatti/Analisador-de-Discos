import * as d3 from "d3";

const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"];

export function fmtBytes(n: number): string {
  if (!n || n < 0) return "0 B";
  let i = 0;
  let v = n;
  while (v >= 1024 && i < UNITS.length - 1) {
    v /= 1024;
    i++;
  }
  const digits = i === 0 ? 0 : v >= 100 ? 0 : 1;
  return v.toLocaleString("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: 0 }) + " " + UNITS[i];
}

export function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("pt-BR");
}

export function fmtPct(part: number, total: number): string {
  if (!total) return "0%";
  const p = (part / total) * 100;
  return (p < 10 ? p.toFixed(1) : Math.round(p).toString()).replace(".", ",") + "%";
}

export function fmtTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}min ${s % 60}s` : `${(ms / 1000).toFixed(1).replace(".", ",")}s`;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export const PALETTE = ["#7c6cff", "#22c3a6", "#ff7a59", "#ff5c93", "#3ba7ff", "#f5b83d", "#9ad14b", "#b26cff", "#4dd4e8", "#ff9f43", "#5eead4", "#f472b6"];
export const OTHER_COLOR = "#4a5063";

export function branchColor(index: number, depth: number, isOther = false): string {
  if (isOther) return OTHER_COLOR;
  const base = d3.hsl(PALETTE[index % PALETTE.length]);
  if (depth > 1) {
    base.l = Math.min(0.82, base.l + 0.09 * (depth - 1));
    base.s = base.s * (1 - 0.12 * (depth - 1));
  }
  return base.formatHex();
}

const svg = (p: string) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
export const ICON = {
  folder: svg('<path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2"/>'),
  file: svg('<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2"/>'),
  drive: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 16h.01M11 16h6"/><path d="M3 12h18"/>'),
  usb: svg('<circle cx="12" cy="19" r="2"/><path d="M12 17V5.5M15 9v2.5l-3 2.5M9 11v1l3 2.5"/><path d="M10 5.5l2-2.5 2 2.5z"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  refresh: svg('<path d="M20 11A8.1 8.1 0 0 0 4.5 9M4 5v4h4"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/>'),
  home: svg('<path d="M5 12H3l9-9 9 9h-2"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>'),
  fire: svg('<path d="M12 12c2-2.96 0-7-1-8 0 3.04-1.77 4.74-3 6-1.23 1.27-2 3.27-2 5a6 6 0 1 0 12 0c0-1.5-1.06-3.86-2-5-1.79 3-2.8 3-4 2z"/>'),
  open: svg('<path d="M12 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/><path d="M11 13l9-9M15 4h5v5"/>'),
  explorer: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v4M10 13h4"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  shield: svg('<path d="M12 3a12 12 0 0 0 8.5 3A12 12 0 0 1 12 21 12 12 0 0 1 3.5 6 12 12 0 0 0 12 3"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/>'),
  x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  pie: svg('<path d="M10 3.2A9 9 0 1 0 20.8 14a1 1 0 0 0-1-1H13a2 2 0 0 1-2-2V4a.9.9 0 0 0-1-.8"/><path d="M15 3.5A9 9 0 0 1 20.5 9H16a1 1 0 0 1-1-1z"/>'),
  grid: svg('<rect x="3" y="3" width="10" height="11" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="15" y="11" width="6" height="10" rx="1"/><rect x="3" y="16" width="10" height="5" rx="1"/>'),
};
