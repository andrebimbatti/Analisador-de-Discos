import * as d3 from "d3";
import type { NodeView } from "../api";
import { fmtBytes } from "../util";
import { ChartHandlers, branchIndex, fit } from "./common";

type HN = d3.HierarchyRectangularNode<NodeView>;

export function renderSunburst(el: HTMLElement, data: NodeView, h: ChartHandlers) {
  el.innerHTML = "";
  const w = el.clientWidth;
  const ht = el.clientHeight;
  if (w < 50 || ht < 50) return;
  const R = Math.min(w, ht) / 2 - 12;
  const root = d3
    .hierarchy<NodeView>(data, (d) => d.children)
    .sum((d) => (d.children && d.children.length ? 0 : d.size));
  const maxDepth = Math.max(1, root.height);
  const part = d3.partition<NodeView>().size([2 * Math.PI, maxDepth + 1])(root);
  const r0 = Math.max(56, R * 0.27);
  const ring = (R - r0) / maxDepth;
  const rad = (y: number) => (y <= 1 ? r0 * y : r0 + (y - 1) * ring);

  const svg = d3.select(el).append("svg").attr("viewBox", `${-w / 2} ${-ht / 2} ${w} ${ht}`).classed("chart-in", true);

  if (!data.size) {
    svg.append("text").attr("text-anchor", "middle").attr("class", "center-txt").text("Pasta vazia");
    return;
  }

  const arc = d3
    .arc<HN>()
    .startAngle((d) => d.x0)
    .endAngle((d) => d.x1)
    .padAngle((d) => Math.min((d.x1 - d.x0) / 2, 0.004))
    .padRadius(R / 2)
    .innerRadius((d) => rad(d.y0) + 1)
    .outerRadius((d) => rad(d.y1) - 1)
    .cornerRadius(3);

  const nodes = part.descendants().filter((d) => d.depth > 0 && d.x1 - d.x0 > 0.0025);
  const color = (d: HN) => h.color(branchIndex(d, part), d.depth, d.data);

  svg
    .append("g")
    .selectAll("path")
    .data(nodes)
    .join("path")
    .attr("class", "arc")
    .attr("d", arc)
    .attr("fill", color)
    .on("mousemove", (ev: MouseEvent, d) => h.onHover(d.data, ev))
    .on("mouseleave", () => h.onHover(null, null))
    .on("click", (_ev, d) => {
      if (d.data.id >= 0 && d.data.is_dir) h.onEnter(d.data.id);
    })
    .on("contextmenu", (ev: MouseEvent, d) => {
      ev.preventDefault();
      if (d.data.id >= 0) h.onContext(d.data, ev);
    });

  // Rótulos nos arcos com espaço suficiente.
  svg
    .append("g")
    .selectAll("text")
    .data(nodes.filter((d) => (d.x1 - d.x0) * rad((d.y0 + d.y1) / 2) > 22 && ring > 34))
    .join("text")
    .attr("transform", (d) => {
      const a = (((d.x0 + d.x1) / 2) * 180) / Math.PI;
      const r = rad((d.y0 + d.y1) / 2);
      return `rotate(${a - 90}) translate(${r},0) rotate(${a < 180 ? 0 : 180})`;
    })
    .attr("text-anchor", "middle")
    .attr("dy", "0.35em")
    .text((d) => fit(d.data.name, ring - 10));

  // Centro: nome, tamanho e voltar.
  const center = svg.append("g").style("cursor", h.canGoUp ? "pointer" : "default").on("click", () => h.canGoUp && h.onUp());
  center.append("circle").attr("r", r0 - 6).attr("fill", "#161922").attr("stroke", "#262b38");
  center
    .append("text")
    .attr("class", "center-txt")
    .attr("text-anchor", "middle")
    .attr("dy", "-0.4em")
    .style("font-size", "13px")
    .style("fill", "#8b93a7")
    .text(fit(data.name, (r0 - 10) * 1.7, 7));
  center
    .append("text")
    .attr("class", "center-txt")
    .attr("text-anchor", "middle")
    .attr("dy", "1.1em")
    .style("font-size", Math.max(16, Math.min(24, r0 / 3.5)) + "px")
    .style("font-weight", "600")
    .text(fmtBytes(data.size));
  if (h.canGoUp) {
    center
      .append("text")
      .attr("class", "center-txt")
      .attr("text-anchor", "middle")
      .attr("dy", "3.4em")
      .style("font-size", "11px")
      .style("fill", "#5f677b")
      .text("clique para voltar");
  }
}
