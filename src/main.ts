import { listen } from "@tauri-apps/api/event";
import { api, DoneEvent, ProgressEvent } from "./api";
import { Explorer } from "./explorer";
import { renderHome } from "./home";
import { renderScan, updateScan } from "./scan";
import { toast } from "./ui";

const app = document.getElementById("app")!;
let explorer: Explorer | null = null;

function goHome() {
  explorer?.destroy();
  explorer = null;
  renderHome(app, startScan);
}

async function startScan(path: string) {
  explorer?.destroy();
  explorer = null;
  renderScan(app, path);
  try {
    await api.startScan(path);
  } catch (e) {
    toast(String(e), true);
    // Uma pasta passada na linha de comando é analisada direto; senão, tela inicial.
api.initialPath().then((p) => (p ? startScan(p) : goHome()), goHome);
  }
}

listen<ProgressEvent>("scan-progress", (e) => updateScan(e.payload));
listen<DoneEvent>("scan-done", (e) => {
  explorer?.destroy();
  explorer = new Explorer(app, e.payload, goHome);
});
listen("scan-cancelled", () => {
  toast("Análise cancelada");
  // Uma pasta passada na linha de comando é analisada direto; senão, tela inicial.
api.initialPath().then((p) => (p ? startScan(p) : goHome()), goHome);
});

// Comportamento de app nativo: sem menu do navegador nem recarregar a página.
document.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("keydown", (e) => {
  if (e.key === "F5" || (e.ctrlKey && (e.key === "r" || e.key === "R"))) e.preventDefault();
});

// Uma pasta passada na linha de comando é analisada direto; senão, tela inicial.
api.initialPath().then((p) => (p ? startScan(p) : goHome()), goHome);
