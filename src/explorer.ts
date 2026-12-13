import { api, DoneEvent, FileView, NodeResponse, NodeView, TypeReport } from "./api";
import type { ChartHandlers } from "./charts/common";
import { renderSunburst } from "./charts/sunburst";
import { renderTreemap } from "./charts/treemap";
import { busy, hideTooltip, isModalOpen, MenuItem, openModal, showMenu, showTooltip, toast } from "./ui";
import { ICON, OTHER_COLOR, PALETTE, branchColor, esc, fmtBytes, fmtNum, fmtPct, fmtTime } from "./util";

type Sel = { id: number; name: string; size: number; is_dir: boolean };
type Mode = "sunburst" | "treemap";
type Tab = "content" | "top" | "types";
type SortKey = "size" | "name" | "files";

export class Explorer {
  private focus = 0;
  private resp?: NodeResponse;
  private mode: Mode = (localStorage.getItem("chartMode") as Mode) || "sunburst";
  private tab: Tab = "content";
  private sel = new Map<number, Sel>();
  private sortKey: SortKey = "size";
  private sortAsc = false;
  private topCache?: FileView[];
  private typesCache?: TypeReport;
  private branch = new Map<number, number>();
  private ro: ResizeObserver;
  private resizeTimer = 0;
  private loadSeq = 0;
  private el: Record<string, HTMLElement> = {};

  constructor(private app: HTMLElement, private done: DoneEvent, private onHome: () => void) {
    app.innerHTML = `
      <div class="explorer">
        <div class="topbar">
          <div class="logo sm"></div>
          <button class="ghost" id="b-up" title="Pasta acima (Backspace)">${ICON.back}</button>
          <div class="crumbs" id="crumbs"></div>
          <button id="b-refresh" title="Analisar esta pasta de novo">${ICON.refresh}Atualizar</button>
          <button id="b-home">${ICON.home}Nova análise</button>
        </div>
        <div class="statsbar" id="stats"></div>
        <div class="main">
          <div class="chart-panel">
            <div class="panel-head">
              <div class="seg" id="seg">
                <button data-mode="sunburst">${ICON.pie}Sunburst</button>
                <button data-mode="treemap">${ICON.grid}Treemap</button>
              </div>
              <span class="muted" style="font-size:12px;margin-left:auto">Clique para entrar · botão direito para opções</span>
            </div>
            <div class="chart" id="chart"></div>
          </div>
          <div class="side">
            <div class="tabs" id="tabs">
              <button data-tab="content">Conteúdo</button>
              <button data-tab="top">Maiores arquivos</button>
              <button data-tab="types">Por tipo</button>
            </div>
            <div id="side" style="display:flex;flex-direction:column;flex:1;min-height:0"></div>
          </div>
        </div>
        <div class="selbar hidden" id="selbar"></div>
      </div>`;
    for (const id of ["crumbs", "stats", "chart", "side", "selbar", "seg", "tabs"]) this.el[id] = app.querySelector("#" + id)!;
    app.querySelector<HTMLButtonElement>("#b-up")!.onclick = () => this.goUp();
    app.querySelector<HTMLButtonElement>("#b-refresh")!.onclick = () => this.rescan(this.focus);
    app.querySelector<HTMLButtonElement>("#b-home")!.onclick = () => this.onHome();
    this.el.seg.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-mode]");
      if (!b) return;
      this.mode = b.dataset.mode as Mode;
      localStorage.setItem("chartMode", this.mode);
      this.renderChart();
    };
    this.el.tabs.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-tab]");
      if (!b) return;
      this.tab = b.dataset.tab as Tab;
      this.renderSide();
    };
    this.ro = new ResizeObserver(() => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.renderChart(), 120);
    });
    this.ro.observe(this.el.chart);
    document.addEventListener("keydown", this.onKey);
    toast(`Análise concluída em ${fmtTime(done.ms)}: ${fmtBytes(done.size)} em ${fmtNum(done.files)} arquivos`);
    this.load(0);
  }

  destroy() {
    document.removeEventListener("keydown", this.onKey);
    this.ro.disconnect();
    hideTooltip();
  }

  // ---------- Navegação ----------
  private async load(id: number): Promise<void> {
    const seq = ++this.loadSeq;
    let r: NodeResponse;
    try {
      r = await api.getNode(id, 3);
    } catch (e) {
      toast(String(e), true);
      return;
    }
    if (seq !== this.loadSeq) return;
    if (r.crumbs.length && r.crumbs[0].id !== 0) return this.load(0); // pasta foi excluída
    this.resp = r;
    this.focus = id;
    this.topCache = undefined;
    this.typesCache = undefined;
    this.branch.clear();
    (r.node.children ?? []).forEach((c, i) => c.id >= 0 && this.branch.set(c.id, i));
    hideTooltip();
    this.renderAll();
  }

  private goUp() {
    const c = this.resp?.crumbs;
    if (c && c.length > 1) this.load(c[c.length - 2].id);
  }

  private renderAll() {
    this.renderCrumbs();
    this.renderStats();
    this.renderChart();
    this.renderSide();
    this.renderSelbar();
  }

  private renderCrumbs() {
    const c = this.resp!.crumbs;
    this.el.crumbs.innerHTML = c
      .map((x, i) => `${i ? '<span class="sep">›</span>' : ""}<span class="c ${i === c.length - 1 ? "last" : ""}" data-id="${x.id}" title="${esc(x.name)}">${esc(x.name)}</span>`)
      .join("");
    this.el.crumbs.onclick = (e) => {
      const s = (e.target as HTMLElement).closest<HTMLElement>(".c:not(.last)");
      if (s) this.load(Number(s.dataset.id));
    };
    this.app.querySelector<HTMLButtonElement>("#b-up")!.disabled = c.length <= 1;
  }

  private renderStats() {
    const r = this.resp!;
    const n = r.node;
    this.el.stats.innerHTML = `
      <span><b>${fmtBytes(n.size)}</b><span class="muted">nesta pasta</span></span>
      <span><b>${fmtNum(n.files)}</b><span class="muted">arquivos</span></span>
      <span><b>${fmtNum(n.dirs)}</b><span class="muted">pastas</span></span>
      <span><b>${fmtPct(n.size, r.root_size)}</b><span class="muted">da análise de ${esc(this.done.path)}</span></span>
      ${r.denied_total > 0 ? `<span class="warn">${ICON.lock}${fmtNum(r.denied_total)} ${r.denied_total === 1 ? "pasta" : "pastas"} sem acesso <button id="b-admin">${ICON.shield}Executar como administrador</button></span>` : ""}`;
    const b = this.el.stats.querySelector<HTMLButtonElement>("#b-admin");
    if (b) b.onclick = () => api.restartAsAdmin().catch((e) => toast(String(e), true));
  }

  // ---------- Gráfico ----------
  private renderChart() {
    if (!this.resp) return;
    this.el.seg.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.classList.toggle("on", b.dataset.mode === this.mode));
    const crumbs = this.resp.crumbs;
    const h: ChartHandlers = {
      canGoUp: crumbs.length > 1,
      onEnter: (id) => this.load(id),
      onUp: () => this.goUp(),
      onHover: (n, ev) => (n && ev ? showTooltip(this.tipHtml(n), ev) : hideTooltip()),
      onContext: (n, ev) => this.menuFor({ id: n.id, name: n.name, size: n.size, is_dir: n.is_dir }, ev),
      color: (b, d, n) => branchColor(b, d, n.other),
    };
    if (this.mode === "sunburst") renderSunburst(this.el.chart, this.resp.node, h);
    else renderTreemap(this.el.chart, this.resp.node, h);
  }

  private tipHtml(n: NodeView): string {
    const total = this.resp!.node.size;
    const extra = n.is_dir ? `<br>${fmtNum(n.files)} arquivos · ${fmtNum(n.dirs)} pastas` : n.other ? `<br>${fmtNum(n.count)} itens agrupados` : "";
    const hint = n.other ? "" : n.is_dir ? "Clique para abrir · botão direito para opções" : "Botão direito para opções";
    return `<div class="t">${esc(n.name)}</div><b>${fmtBytes(n.size)}</b> · ${fmtPct(n.size, total)} desta pasta${extra}${n.denied ? "<br>⚠ sem acesso" : ""}${hint ? `<div class="h">${hint}</div>` : ""}`;
  }

  private colorOf(id: number, other = false): string {
    if (other || !this.branch.has(id)) return OTHER_COLOR;
    return branchColor(this.branch.get(id)!, 1);
  }

  // ---------- Painel lateral ----------
  private async renderSide() {
    this.el.tabs.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.classList.toggle("on", b.dataset.tab === this.tab));
    if (this.tab === "content") return this.renderContent();
    const focus = this.focus;
    this.el.side.innerHTML = `<div class="types muted">Calculando…</div>`;
    try {
      if (this.tab === "top") {
        this.topCache ??= await api.topFiles(focus, 300);
        if (focus === this.focus && this.tab === "top") this.renderTop();
      } else {
        this.typesCache ??= await api.byType(focus);
        if (focus === this.focus && this.tab === "types") this.renderTypes();
      }
    } catch (e) {
      toast(String(e), true);
    }
  }

  private sortedChildren(): NodeView[] {
    const kids = [...(this.resp!.node.children ?? [])];
    const other = kids.filter((k) => k.other);
    const real = kids.filter((k) => !k.other);
    const dir = this.sortAsc ? 1 : -1;
    real.sort((a, b) => {
      if (this.sortKey === "name") return dir * a.name.localeCompare(b.name, "pt-BR", { numeric: true });
      if (this.sortKey === "files") return dir * ((a.is_dir ? a.files : 0) - (b.is_dir ? b.files : 0));
      return dir * (a.size - b.size);
    });
    return [...real, ...other];
  }

  private renderContent() {
    const total = this.resp!.node.size;
    const kids = this.sortedChildren();
    const arrow = (k: SortKey) => (this.sortKey === k ? (this.sortAsc ? " ▲" : " ▼") : "");
    const rows = kids
      .map((k) => {
        const color = this.colorOf(k.id, k.other);
        const w = total ? Math.max(0.5, (k.size / total) * 100) : 0;
        const checked = this.sel.has(k.id) ? "checked" : "";
        return `<div class="row ${k.is_dir ? "dir" : ""} ${checked ? "sel" : ""} ${k.other ? "other" : ""} ${k.denied ? "lock" : ""}" data-id="${k.id}">
          <span>${k.other ? "" : `<input type="checkbox" ${checked}>`}</span>
          <div class="nm"><i class="dot" style="background:${color}"></i><span class="fi">${k.denied ? ICON.lock : k.is_dir ? ICON.folder : ICON.file}</span><span title="${esc(k.name)}">${esc(k.name)}</span></div>
          <div class="pct"><div class="bar"><i style="width:${w.toFixed(1)}%;background:${color}"></i></div><span>${fmtPct(k.size, total)}</span></div>
          <div class="sz">${fmtBytes(k.size)}</div>
          <div class="cnt">${k.is_dir || k.other ? fmtNum(k.files) : ""}</div>
        </div>`;
      })
      .join("");
    const allSel = kids.length > 0 && kids.filter((k) => !k.other).every((k) => this.sel.has(k.id));
    this.el.side.innerHTML = `
      <div class="list-head">
        <span><input type="checkbox" id="sel-all" ${allSel ? "checked" : ""} title="Selecionar todos"></span>
        <span data-sort="name">Nome${arrow("name")}</span>
        <span>% da pasta</span>
        <span class="r" data-sort="size">Tamanho${arrow("size")}</span>
        <span class="r" data-sort="files">Arquivos${arrow("files")}</span>
      </div>
      <div class="list">${rows || '<div class="types muted">Pasta vazia</div>'}</div>`;
    this.el.side.querySelector(".list-head")!.addEventListener("click", (e) => {
      const s = (e.target as HTMLElement).closest<HTMLElement>("[data-sort]");
      if (!s) return;
      const k = s.dataset.sort as SortKey;
      if (this.sortKey === k) this.sortAsc = !this.sortAsc;
      else {
        this.sortKey = k;
        this.sortAsc = k === "name";
      }
      this.renderContent();
    });
    this.el.side.querySelector<HTMLInputElement>("#sel-all")!.onchange = (e) => {
      const on = (e.target as HTMLInputElement).checked;
      for (const k of kids) if (!k.other) on ? this.sel.set(k.id, this.toSel(k)) : this.sel.delete(k.id);
      this.renderContent();
      this.renderSelbar();
    };
    const byId = new Map(kids.map((k) => [k.id, k]));
    this.bindList(this.el.side.querySelector(".list")!, (id) => byId.get(id), (k) => {
      if (k.is_dir) this.load(k.id);
      else this.toggle(this.toSel(k));
    }, (k) => (k.is_dir ? this.load(k.id) : api.openItem(k.id)));
  }

  private renderTop() {
    const files = this.topCache ?? [];
    const total = this.resp!.node.size;
    const rows = files
      .map((f) => {
        const checked = this.sel.has(f.id) ? "checked" : "";
        return `<div class="row tall ${checked ? "sel" : ""}" data-id="${f.id}">
          <span><input type="checkbox" ${checked}></span>
          <div class="nm"><span class="fi">${ICON.file}</span><span><span title="${esc(f.name)}">${esc(f.name)}</span><span class="sub" title="${esc(f.folder)}">${esc(f.folder)}</span></span></div>
          <div class="sz">${fmtBytes(f.size)}<span class="sub">${fmtPct(f.size, total)}</span></div>
        </div>`;
      })
      .join("");
    this.el.side.innerHTML = `<div class="list top" style="display:flex;flex-direction:column;flex:1;min-height:0">
      <div class="list-head"><span></span><span>Os ${files.length} maiores arquivos desta pasta e subpastas</span><span class="r">Tamanho</span></div>
      <div class="list" style="flex:1">${rows || '<div class="types muted">Nenhum arquivo</div>'}</div></div>`;
    const byId = new Map(files.map((f) => [f.id, { id: f.id, name: f.name, size: f.size, is_dir: false }]));
    this.bindList(this.el.side.querySelector(".list .list") as HTMLElement, (id) => byId.get(id), (s) => this.toggle(s), (s) => api.reveal(s.id));
  }

  private renderTypes() {
    const r = this.typesCache!;
    const total = r.categories.reduce((a, c) => a + c.size, 0);
    const max = r.categories[0]?.size || 1;
    const catColor = new Map(r.categories.map((c, i) => [c.name, PALETTE[i % PALETTE.length]]));
    this.el.side.innerHTML = `<div class="types">
      <h3>Por categoria</h3>
      ${r.categories
        .map(
          (c) => `<div class="cat"><span>${esc(c.name)} <span class="muted" style="font-size:12px">· ${fmtNum(c.count)}</span></span>
          <div class="bar"><i style="width:${((c.size / max) * 100).toFixed(1)}%;background:${catColor.get(c.name)}"></i></div>
          <span class="r">${fmtBytes(c.size)} <span class="muted" style="font-size:11px">${fmtPct(c.size, total)}</span></span></div>`,
        )
        .join("")}
      <h3 style="margin-top:22px">Extensões que mais ocupam</h3>
      <div class="ext muted" style="font-size:11.5px"><span>Extensão</span><span>Categoria</span><span class="r">Arquivos</span><span class="r">Tamanho</span></div>
      ${r.extensions
        .map(
          (e) => `<div class="ext"><span class="mono" style="color:${catColor.get(e.category)}">${esc(e.name)}</span><span class="muted">${esc(e.category)}</span>
          <span class="r muted">${fmtNum(e.count)}</span><span class="r">${fmtBytes(e.size)}</span></div>`,
        )
        .join("")}
    </div>`;
  }

  /** Eventos comuns das listas (seleção, clique, duplo clique, menu). */
  private bindList<T extends { id: number; name: string; size: number; is_dir: boolean }>(
    list: HTMLElement,
    get: (id: number) => T | undefined,
    onClick: (item: T) => void,
    onDbl: (item: T) => void,
  ) {
    const itemOf = (e: Event) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>(".row");
      if (!row) return undefined;
      const id = Number(row.dataset.id);
      return id >= 0 ? get(id) : undefined;
    };
    list.addEventListener("click", (e) => {
      const it = itemOf(e);
      if (!it) return;
      if ((e.target as HTMLElement).tagName === "INPUT") {
        this.toggle(this.toSel(it));
      } else onClick(it);
    });
    list.addEventListener("dblclick", (e) => {
      const it = itemOf(e);
      if (it && (e.target as HTMLElement).tagName !== "INPUT") onDbl(it);
    });
    list.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const it = itemOf(e);
      if (it) this.menuFor(this.toSel(it), e as MouseEvent);
    });
  }

  // ---------- Seleção ----------
  private toSel(n: { id: number; name: string; size: number; is_dir: boolean }): Sel {
    return { id: n.id, name: n.name, size: n.size, is_dir: n.is_dir };
  }

  private toggle(s: Sel) {
    if (this.sel.has(s.id)) this.sel.delete(s.id);
    else this.sel.set(s.id, s);
    this.el.side.querySelectorAll<HTMLElement>(`.row[data-id="${s.id}"]`).forEach((row) => {
      const on = this.sel.has(s.id);
      row.classList.toggle("sel", on);
      const cb = row.querySelector<HTMLInputElement>("input");
      if (cb) cb.checked = on;
    });
    this.renderSelbar();
  }

  private renderSelbar() {
    const n = this.sel.size;
    const bar = this.el.selbar;
    bar.classList.toggle("hidden", n === 0);
    if (!n) return;
    const total = [...this.sel.values()].reduce((a, s) => a + s.size, 0);
    bar.innerHTML = `
      <div class="info"><b>${n} ${n === 1 ? "item selecionado" : "itens selecionados"}</b> · <b>${fmtBytes(total)}</b></div>
      <button class="ghost" id="sb-clear">${ICON.x}Limpar seleção</button>
      <button class="danger" id="sb-trash">${ICON.trash}Mover para a Lixeira<span class="kbd">Del</span></button>
      <button class="danger solid" id="sb-perm">${ICON.fire}Excluir permanentemente<span class="kbd">Shift+Del</span></button>`;
    bar.querySelector<HTMLButtonElement>("#sb-clear")!.onclick = () => {
      this.sel.clear();
      this.renderSide();
      this.renderSelbar();
    };
    bar.querySelector<HTMLButtonElement>("#sb-trash")!.onclick = () => this.confirmDelete([...this.sel.values()], false);
    bar.querySelector<HTMLButtonElement>("#sb-perm")!.onclick = () => this.confirmDelete([...this.sel.values()], true);
  }

  // ---------- Menu de contexto ----------
  private menuFor(item: Sel, ev: MouseEvent) {
    const targets = this.sel.has(item.id) && this.sel.size > 1 ? [...this.sel.values()] : [item];
    const many = targets.length > 1;
    const items: MenuItem[] = [
      item.is_dir
        ? { label: "Abrir esta pasta", icon: ICON.folder, action: () => this.load(item.id) }
        : { label: "Abrir arquivo", icon: ICON.open, action: () => api.openItem(item.id).catch((e) => toast(String(e), true)) },
      { label: "Mostrar no Explorer", icon: ICON.explorer, action: () => api.reveal(item.id).catch((e) => toast(String(e), true)) },
      {
        label: "Copiar caminho",
        icon: ICON.copy,
        action: async () => {
          try {
            await navigator.clipboard.writeText(await api.pathOf(item.id));
            toast("Caminho copiado");
          } catch (e) {
            toast("Não foi possível copiar: " + e, true);
          }
        },
      },
    ];
    if (item.is_dir) items.push({ label: "Atualizar esta pasta", icon: ICON.refresh, action: () => this.rescan(item.id) });
    items.push(
      { sep: true },
      { label: many ? `Mover ${targets.length} itens para a Lixeira` : "Mover para a Lixeira", icon: ICON.trash, key: "Del", danger: true, action: () => this.confirmDelete(targets, false) },
      { label: many ? `Excluir ${targets.length} itens permanentemente` : "Excluir permanentemente", icon: ICON.fire, key: "Shift+Del", danger: true, action: () => this.confirmDelete(targets, true) },
    );
    showMenu(items, ev);
  }

  // ---------- Exclusão ----------
  private confirmDelete(items: Sel[], permanent: boolean) {
    if (!items.length) return;
    const total = items.reduce((a, s) => a + s.size, 0);
    openModal((box, close) => {
      box.innerHTML = `
        <h3>${permanent ? "Excluir permanentemente?" : "Mover para a Lixeira?"}</h3>
        <p>${
          permanent
            ? "Os itens abaixo serão apagados <b>sem passar pela Lixeira</b>. Não dá para desfazer."
            : "Os itens abaixo vão para a Lixeira do Windows e podem ser restaurados depois. Itens muito grandes podem não caber na Lixeira."
        }</p>
        <div class="items">${items
          .slice(0, 50)
          .map((s) => `<div><span>${s.is_dir ? "📁" : "📄"} ${esc(s.name)}</span><span class="muted">${fmtBytes(s.size)}</span></div>`)
          .join("")}${items.length > 50 ? `<div class="muted"><span>… e mais ${items.length - 50} itens</span></div>` : ""}</div>
        <div class="total"><span class="muted">${items.length} ${items.length === 1 ? "item" : "itens"}</span><b>${fmtBytes(total)}</b></div>
        ${permanent ? `<label class="chk"><input type="checkbox" id="ok-perm"> Entendo que estes itens serão apagados para sempre</label>` : ""}
        <div class="actions">
          <button id="m-cancel">Cancelar</button>
          <button id="m-ok" class="${permanent ? "danger solid" : "primary"}" ${permanent ? "disabled" : ""}>${permanent ? ICON.fire + "Excluir permanentemente" : ICON.trash + "Mover para a Lixeira"}</button>
        </div>`;
      const ok = box.querySelector<HTMLButtonElement>("#m-ok")!;
      box.querySelector<HTMLButtonElement>("#m-cancel")!.onclick = close;
      const chk = box.querySelector<HTMLInputElement>("#ok-perm");
      if (chk) chk.onchange = () => (ok.disabled = !chk.checked);
      ok.onclick = async () => {
        close();
        await this.doDelete(items, permanent);
      };
      setTimeout(() => (permanent ? chk : ok)?.focus(), 30);
    });
  }

  private async doDelete(items: Sel[], permanent: boolean) {
    try {
      const r = await busy(api.deleteItems(items.map((s) => s.id), permanent));
      this.sel.clear();
      if (r.deleted) toast(`${fmtBytes(r.freed)} liberados · ${r.deleted} ${r.deleted === 1 ? "item excluído" : "itens excluídos"}`);
      if (r.errors.length) {
        openModal((box, close) => {
          box.innerHTML = `<h3>Alguns itens não foram excluídos</h3>
            <p>Arquivos em uso, sem permissão ou protegidos pelo sistema.</p>
            <div class="items">${r.errors
              .map((e) => `<div style="display:block"><span title="${esc(e.path)}">${esc(e.name)}</span><span class="err">${esc(e.error)}</span></div>`)
              .join("")}</div>
            <div class="actions"><button class="primary" id="m-close">Entendi</button></div>`;
          box.querySelector<HTMLButtonElement>("#m-close")!.onclick = close;
        });
      }
    } catch (e) {
      toast("Erro ao excluir: " + e, true);
    }
    await this.load(this.focus);
  }

  private async rescan(id: number) {
    try {
      await busy(api.rescanNode(id));
      toast("Pasta atualizada");
    } catch (e) {
      toast(String(e), true);
    }
    await this.load(this.focus);
  }

  // ---------- Teclado ----------
  private onKey = (e: KeyboardEvent) => {
    if (isModalOpen()) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" && (e.target as HTMLInputElement).type === "text") return;
    if (e.key === "Delete" && this.sel.size) {
      e.preventDefault();
      this.confirmDelete([...this.sel.values()], e.shiftKey);
    } else if (e.key === "Backspace" || (e.altKey && e.key === "ArrowLeft")) {
      e.preventDefault();
      this.goUp();
    } else if (e.key === "Escape" && this.sel.size) {
      this.sel.clear();
      this.renderSide();
      this.renderSelbar();
    }
  };
}
