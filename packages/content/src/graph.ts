import type { Topic, TopicEdge } from './schema';

export interface TopicGraph {
  topics: Map<string, Topic>;
  children: Map<string, string[]>;
  /** prerequisite → dependents */
  out: Map<string, TopicEdge[]>;
  /** dependent → prerequisites (and incoming related/clinical links) */
  in: Map<string, TopicEdge[]>;
}

export function buildGraph(topics: Topic[], edges: TopicEdge[]): TopicGraph {
  const g: TopicGraph = { topics: new Map(), children: new Map(), out: new Map(), in: new Map() };
  for (const t of topics) g.topics.set(t.id, t);
  for (const t of topics) {
    if (t.parentId) {
      const list = g.children.get(t.parentId) ?? [];
      list.push(t.id);
      g.children.set(t.parentId, list);
    }
  }
  for (const e of edges) {
    (g.out.get(e.from) ?? g.out.set(e.from, []).get(e.from)!).push(e);
    (g.in.get(e.to) ?? g.in.set(e.to, []).get(e.to)!).push(e);
  }
  return g;
}

/** Direct prerequisites of a topic. */
export function prerequisitesOf(g: TopicGraph, id: string): string[] {
  return (g.in.get(id) ?? []).filter((e) => e.kind === 'prerequisite').map((e) => e.from);
}

/** All transitive prerequisites, nearest first (BFS), with their distance. */
export function prerequisiteClosure(g: TopicGraph, id: string, maxDepth = 6): { id: string; depth: number }[] {
  const seen = new Map<string, number>();
  let frontier = [id];
  for (let depth = 1; depth <= maxDepth && frontier.length; depth++) {
    const next: string[] = [];
    for (const f of frontier) {
      for (const p of prerequisitesOf(g, f)) {
        if (p === id || seen.has(p)) continue;
        seen.set(p, depth);
        next.push(p);
      }
    }
    frontier = next;
  }
  return [...seen.entries()].map(([pid, depth]) => ({ id: pid, depth }));
}

/** Topics that list `id` as a prerequisite. */
export function dependentsOf(g: TopicGraph, id: string): string[] {
  return (g.out.get(id) ?? []).filter((e) => e.kind === 'prerequisite').map((e) => e.to);
}

/** Every neighbour regardless of edge kind, with the edge kind and direction. */
export function neighboursOf(
  g: TopicGraph,
  id: string,
): { id: string; kind: TopicEdge['kind']; direction: 'in' | 'out' }[] {
  return [
    ...(g.in.get(id) ?? []).map((e) => ({ id: e.from, kind: e.kind, direction: 'in' as const })),
    ...(g.out.get(id) ?? []).map((e) => ({ id: e.to, kind: e.kind, direction: 'out' as const })),
  ];
}

/** Path from the root to the topic, following parentId (breadcrumb). */
export function pathTo(g: TopicGraph, id: string): Topic[] {
  const path: Topic[] = [];
  let cur = g.topics.get(id);
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    path.unshift(cur);
    cur = cur.parentId ? g.topics.get(cur.parentId) : undefined;
  }
  return path;
}

/** Descendants via parentId (the topic itself included). */
export function subtreeOf(g: TopicGraph, id: string): string[] {
  const out: string[] = [];
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    out.push(cur);
    for (const c of g.children.get(cur) ?? []) stack.push(c);
  }
  return out;
}

/** Cycles among prerequisite edges (must be empty). */
export function findPrerequisiteCycles(g: TopicGraph): string[][] {
  const cycles: string[][] = [];
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const visit = (n: string) => {
    state.set(n, 1);
    stack.push(n);
    for (const d of dependentsOf(g, n)) {
      const s = state.get(d) ?? 0;
      if (s === 1) cycles.push([...stack.slice(stack.indexOf(d)), d]);
      else if (s === 0) visit(d);
    }
    stack.pop();
    state.set(n, 2);
  };
  for (const id of g.topics.keys()) if ((state.get(id) ?? 0) === 0) visit(id);
  return cycles;
}

/** Prerequisite-respecting order of a set of topics (Kahn's algorithm). */
export function topologicalOrder(g: TopicGraph, ids: string[]): string[] {
  const set = new Set(ids);
  const indeg = new Map<string, number>();
  for (const id of set) indeg.set(id, prerequisitesOf(g, id).filter((p) => set.has(p)).length);
  const queue = [...set].filter((id) => indeg.get(id) === 0).sort();
  const order: string[] = [];
  while (queue.length) {
    const n = queue.shift()!;
    order.push(n);
    for (const d of dependentsOf(g, n)) {
      if (!set.has(d)) continue;
      indeg.set(d, (indeg.get(d) ?? 0) - 1);
      if (indeg.get(d) === 0) queue.push(d);
    }
  }
  // Append anything left (only possible with cycles) to stay total.
  for (const id of set) if (!order.includes(id)) order.push(id);
  return order;
}
