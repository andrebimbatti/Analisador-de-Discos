import { open } from "@tauri-apps/plugin-dialog";
import { api } from "./api";
import { toast } from "./ui";
import { ICON, esc, fmtBytes, fmtPct } from "./util";

export async function renderHome(app: HTMLElement, startScan: (path: string) => void) {
  app.innerHTML = `
    <div class="home">
      <div class="home-head"><div class="logo"></div><h1>Analisador de Disco</h1></div>
      <p class="sub">Escolha uma unidade ou pasta para ver, de forma visual, o que está ocupando espaço.</p>
      <h2>Unidades</h2>
      <div class="drives" id="drives"><div class="muted">Carregando unidades…</div></div>
      <p class="tip">
        Dica: clique nos anéis ou blocos para entrar nas pastas, botão direito para mais opções.
        Por padrão os itens excluídos vão para a <b>Lixeira</b> — dá para recuperar. Pastas do Windows e do sistema são protegidas.
        Para ver também as pastas restritas do sistema, execute o programa como administrador.
      </p>
    </div>`;
  const box = app.querySelector<HTMLDivElement>("#drives")!;
  let drives: Awaited<ReturnType<typeof api.listDrives>> = [];
  try {
    drives = await api.listDrives();
  } catch (e) {
    toast("Não foi possível listar as unidades: " + e, true);
  }
  box.innerHTML = "";
  for (const d of drives) {
    const used = d.total - d.free;
    const pct = d.total ? used / d.total : 0;
    const letter = d.path.replace(/\\$/, "");
    const card = document.createElement("div");
    card.className = "drive";
    card.innerHTML = `
      <div class="top">
        <div class="ico">${d.removable ? ICON.usb : ICON.drive}</div>
        <div><div class="name">${esc(d.label || "Disco local")} (${esc(letter)})</div>
        <div class="meta">${esc(d.fs)} · ${fmtBytes(d.total)}</div></div>
      </div>
      <div class="bar ${pct > 0.9 ? "hot" : ""}"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>
      <div class="nums"><span>${fmtBytes(used)} usados (${fmtPct(used, d.total)})</span><span>${fmtBytes(d.free)} livres</span></div>`;
    card.onclick = () => startScan(d.path);
    box.appendChild(card);
  }
  const pick = document.createElement("div");
  pick.className = "drive pick";
  pick.innerHTML = `<div class="ico">${ICON.plus}</div><div class="name" style="color:var(--text)">Escolher uma pasta…</div><div class="meta">Analisar só uma pasta específica</div>`;
  pick.onclick = async () => {
    const dir = await open({ directory: true, multiple: false, title: "Escolha a pasta para analisar" });
    if (typeof dir === "string" && dir) startScan(dir);
  };
  box.appendChild(pick);
}
