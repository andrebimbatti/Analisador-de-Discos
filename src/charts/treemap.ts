import * as d3 from "d3";
import type { NodeView } from "../api";
import { fmtBytes } from "../util";
import { ChartHandlers, branchIndex, fit } from "./common";

type HN = d3.HierarchyRectangularNode<NodeView>;

function prune(n: NodeView, depth: number): NodeView {
  if (depth >= 2 || !n.children) return { ...n, children: undefined };
  return { ...n, children: n.children.map((c) => prune(c, depth + 1)) };
}

export function renderTreemap(el: HTMLElement, data: NodeView, h: ChartHandlers) {
  el.innerHTML = "";
  const w = el.clientWidth;
  const ht = el.clientHeight;
  if (w < 50 || ht < 50) return;
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${ht}`).classed("chart-in", true);
  if (!data.size) {
    svg.append("text").attr("x", w / 2).attr("y", ht / 2).attr("text-anchor", "middle").attr("class", "center-txt").text("Pasta vazia");
    return;
  }
  const root = d3
    .hierarchy<NodeView>(prune(data, 0), (d) => d.children)
    .sum((d) => (d.children && d.children.length ? 0 : d.size));
  const tm = d3
    .treemap<NodeView>()
    .tile(d3.treemapSquarify.ratio(1.25))
    .size([w, ht])
    .paddingOuter((d) => (d.depth === 0 ? 8 : 3))
    .paddingTop((d) => (d.depth === 0 ? 8 : 22))
    .paddingInner(3)
    .round(true)(root);

  const color = (d: HN) => h.color(branchIndex(d, tm), d.depth, d.data);
  const nodes = tm.descendants().filter((d) => d.depth > 0 && d.x1 - d.x0 > 1 && d.y1 - d.y0 > 1);

  const g = svg
    .selectAll("g")
    .data(nodes)
    .join("g")
    .attr("class", "tile")
    .attr("transform", (d) => `translate(${d.x0},${d.y0})`)
    .on("mousemove", (ev: MouseEvent, d) => {
      ev.stopPropagation();
      h.onHover(d.data, ev);
    })
    .on("mouseleave", () => h.onHover(null, null))
    .on("click", (ev: MouseEvent, d) => {
      ev.stopPropagation();
      if (d.data.id >= 0 && d.data.is_dir) h.onEnter(d.data.id);
    })
    .on("contextmenu", (ev: MouseEvent, d) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (d.data.id >= 0) h.onContext(d.data, ev);
    });

  g.append("rect")
    .attr("width", (d) => d.x1 - d.x0)
    .attr("height", (d) => d.y1 - d.y0)
    .attr("rx", 5)
    .attr("fill", (d) => {
      const c = d3.color(color(d))!;
      if (d.children) c.opacity = 0.22;
      return c.formatRgb();
    })
    .attr("stroke", (d) => (d.children ? color(d) : "none"))
    .attr("stroke-opacity", 0.55);

  g.filter((d) => d.x1 - d.x0 > 40 && d.y1 - d.y0 > 16)
    .append("text")
    .attr("x", 7)
    .attr("y", 15)
    .style("font-weight", (d) => (d.children ? "600" : "500"))
    .text((d) => fit(`${d.data.name}  ${fmtBytes(d.data.size)}`, d.x1 - d.x0 - 12));

  g.filter((d) => !d.children && d.x1 - d.x0 > 60 && d.y1 - d.y0 > 40 && fit(`${d.data.name}  ${fmtBytes(d.data.size)}`, d.x1 - d.x0 - 12).endsWith("…"))
    .append("text")
    .attr("x", 7)
    .attr("y", 31)
    .style("opacity", 0.8)
    .text((d) => fmtBytes(d.data.size));
}
