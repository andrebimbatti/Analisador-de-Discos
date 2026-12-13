import type { NodeView } from "../api";

export interface ChartHandlers {
  /** Entrar em uma pasta. */
  onEnter(id: number): void;
  /** Voltar para a pasta-mãe (clique no centro). */
  onUp(): void;
  onHover(node: NodeView | null, ev: MouseEvent | null): void;
  onContext(node: NodeView, ev: MouseEvent): void;
  /** Cor do ramo (índice do filho de 1º nível). */
  color(branch: number, depth: number, node: NodeView): string;
  canGoUp: boolean;
}

export function fit(text: string, px: number, charW = 6.6): string {
  const max = Math.floor(px / charW);
  if (max < 3) return "";
  return text.length <= max ? text : text.slice(0, max - 1) + "…";
}

/** Índice do ancestral de 1º nível de cada nó (para colorir por ramo). */
export function branchIndex<T extends { depth: number; parent: T | null }>(n: T, root: T & { children?: T[] }): number {
  let cur: T = n;
  while (cur.depth > 1 && cur.parent) cur = cur.parent;
  return root.children ? root.children.indexOf(cur) : 0;
}
