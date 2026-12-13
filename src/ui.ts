import { esc } from "./util";

const $ = (id: string) => document.getElementById(id)!;

// ---------- Tooltip ----------
export function showTooltip(html: string, ev: MouseEvent) {
  const t = $("tooltip");
  t.innerHTML = html;
  t.classList.remove("hidden");
  const pad = 16;
  const r = t.getBoundingClientRect();
  let x = ev.clientX + pad;
  let y = ev.clientY + pad;
  if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - pad;
  if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - pad;
  t.style.left = x + "px";
  t.style.top = y + "px";
}
export function hideTooltip() {
  $("tooltip").classList.add("hidden");
}

// ---------- Menu de contexto ----------
export interface MenuItem {
  label?: string;
  icon?: string;
  key?: string;
  danger?: boolean;
  sep?: boolean;
  action?: () => void;
}
export function showMenu(items: MenuItem[], ev: MouseEvent) {
  hideTooltip();
  const m = $("menu");
  m.innerHTML = "";
  for (const it of items) {
    const d = document.createElement("div");
    if (it.sep) {
      d.className = "sep";
    } else {
      d.className = "mi" + (it.danger ? " danger" : "");
      d.innerHTML = `${it.icon ?? ""}<span>${esc(it.label ?? "")}</span>${it.key ? `<span class="k">${esc(it.key)}</span>` : ""}`;
      d.onclick = () => {
        hideMenu();
        it.action?.();
      };
    }
    m.appendChild(d);
  }
  m.classList.remove("hidden");
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(ev.clientX, window.innerWidth - r.width - 8) + "px";
  m.style.top = Math.min(ev.clientY, window.innerHeight - r.height - 8) + "px";
}
export function hideMenu() {
  $("menu").classList.add("hidden");
}
document.addEventListener("mousedown", (e) => {
  if (!(e.target as HTMLElement).closest("#menu")) hideMenu();
});
window.addEventListener("blur", hideMenu);
window.addEventListener("resize", hideMenu);

// ---------- Modal ----------
export function openModal(build: (box: HTMLDivElement, close: () => void) => void): () => void {
  const root = $("modal-root");
  const bd = document.createElement("div");
  bd.className = "backdrop";
  const box = document.createElement("div");
  box.className = "modal";
  bd.appendChild(box);
  const close = () => {
    bd.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener("keydown", onKey, true);
  bd.addEventListener("mousedown", (e) => {
    if (e.target === bd) close();
  });
  build(box, close);
  root.appendChild(bd);
  return close;
}
export function isModalOpen() {
  return $("modal-root").childElementCount > 0;
}

// ---------- Toast ----------
export function toast(msg: string, error = false) {
  const t = document.createElement("div");
  t.className = "toast" + (error ? " err" : "");
  t.textContent = msg;
  $("toasts").appendChild(t);
  setTimeout(() => t.remove(), error ? 6000 : 3500);
}

// ---------- Ocupado ----------
export async function busy<T>(p: Promise<T>): Promise<T> {
  const b = document.createElement("div");
  b.className = "busy";
  b.innerHTML = '<div class="ring"></div>';
  const timer = setTimeout(() => document.body.appendChild(b), 250);
  try {
    return await p;
  } finally {
    clearTimeout(timer);
    b.remove();
  }
}
