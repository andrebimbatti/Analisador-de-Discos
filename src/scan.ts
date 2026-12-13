import { api, ProgressEvent } from "./api";
import { esc, fmtBytes, fmtNum, fmtTime } from "./util";

export function renderScan(app: HTMLElement, path: string) {
  app.innerHTML = `
    <div class="scan">
      <div class="ring"></div>
      <h2>Analisando ${esc(path)}</h2>
      <div class="scan-stats">
        <div class="stat"><div class="k">Arquivos</div><div class="v" id="s-files">0</div></div>
        <div class="stat"><div class="k">Pastas</div><div class="v" id="s-dirs">0</div></div>
        <div class="stat"><div class="k">Tamanho lido</div><div class="v" id="s-bytes">0 B</div></div>
        <div class="stat"><div class="k">Tempo</div><div class="v" id="s-time">0s</div></div>
      </div>
      <div class="cur mono" id="s-cur"></div>
      <button id="s-cancel">Cancelar</button>
    </div>`;
  const btn = app.querySelector<HTMLButtonElement>("#s-cancel")!;
  btn.onclick = () => {
    btn.disabled = true;
    btn.textContent = "Cancelando…";
    api.cancelScan();
  };
}

export function updateScan(p: ProgressEvent) {
  const set = (id: string, v: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  set("s-files", fmtNum(p.files));
  set("s-dirs", fmtNum(p.dirs));
  set("s-bytes", fmtBytes(p.bytes));
  set("s-time", fmtTime(p.ms));
  set("s-cur", p.current);
}
