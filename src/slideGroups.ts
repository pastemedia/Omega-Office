// Outermost to innermost. Group members are consecutive in drawing order.
export const together = (a, b) =>
  !!a?.groups?.length && a.groups[0] === b?.groups?.[0];

export function selectionRange(items, index) {
  let start = index,
    end = index + 1;
  while (start > 0 && together(items[index], items[start - 1])) start--;
  while (end < items.length && together(items[index], items[end])) end++;
  return { start, end };
}
export function editMember(items, index, patch) {
  const item = items[index];
  const dx = (patch.x ?? item.x) - item.x,
    dy = (patch.y ?? item.y) - item.y;
  return items.map((other, i) =>
    i === index
      ? { ...other, ...patch }
      : (dx || dy) && together(item, other)
        ? { ...other, x: other.x + dx, y: other.y + dy }
        : other,
  );
}

export function groupAdjacent(items, index, direction) {
  let { start, end } = selectionRange(items, index);
  if (direction < 0 && start > 0)
    start = selectionRange(items, start - 1).start;
  else if (direction > 0 && end < items.length)
    end = selectionRange(items, end).end;
  else return items;
  const id = crypto.randomUUID();
  return items.map((a, i) =>
    i >= start && i < end ? { ...a, groups: [id, ...(a.groups ?? [])] } : a,
  );
}
export function ungroup(items, index) {
  return items.map((a) =>
    together(a, items[index]) ? { ...a, groups: a.groups.slice(1) } : a,
  );
}

// The child boxes already include the imported transforms. Matching the
// parent and child coordinate systems preserves their slide positions.
export function groupXml(xml: string, items: any[]) {
  if (!items.some((i) => i.groups?.length)) return xml;
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const tree = doc.getElementsByTagNameNS("*", "spTree")[0];
  if (!tree) throw Error("Invalid slide drawing");
  const nodes = Array.from(tree.children).filter((e) =>
    ["pic", "sp", "graphicFrame"].includes(e.localName),
  );
  if (nodes.length !== items.length)
    throw Error("Unexpected group member count");
  let id = 1;
  for (const el of Array.from(doc.getElementsByTagNameNS("*", "cNvPr")))
    id = Math.max(id, Number(el.getAttribute("id")) || 0);
  function add(
    parent: Element,
    name: string,
    attrs: Record<string, string | number> = {},
  ) {
    const el = doc.createElementNS(
      tree.lookupNamespaceURI(name.split(":")[0]),
      name,
    );
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    parent.appendChild(el);
    return el;
  }
  const stack: { key: string; node: Element; start: number }[] = [];
  function close(end: number) {
    const { node, start } = stack.pop()!;
    const xf = add(add(node, "p:grpSpPr"), "a:xfrm");
    node.insertBefore(xf.parentElement, node.children[1]);
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity;
    for (let k = start; k < end; k++) {
      const { x, y, w, h } = items[k];
      l = Math.min(l, x);
      t = Math.min(t, y);
      r = Math.max(r, x + w);
      b = Math.max(b, y + h);
    }
    const off = { x: Math.round(l * 12700), y: Math.round(t * 12700) };
    const ext = {
      cx: Math.max(1, Math.round((r - l) * 12700)),
      cy: Math.max(1, Math.round((b - t) * 12700)),
    };
    add(xf, "a:off", off);
    add(xf, "a:ext", ext);
    add(xf, "a:chOff", off);
    add(xf, "a:chExt", ext);
  }
  for (let i = 0; i <= nodes.length; i++) {
    const path = items[i]?.groups ?? [];
    let depth = 0;
    while (depth < stack.length && stack[depth].key === path[depth]) depth++;
    while (stack.length > depth) close(i);
    if (i === nodes.length) break;
    let parent = stack.at(-1)?.node ?? tree;
    for (; depth < path.length; depth++) {
      const node = add(parent, "p:grpSp");
      const nv = add(node, "p:nvGrpSpPr");
      add(nv, "p:cNvPr", { id: ++id, name: "Group " + id });
      add(nv, "p:cNvGrpSpPr");
      add(nv, "p:nvPr");
      stack.push({ node, start: i, key: path[depth] });
      parent = node;
    }
    parent.appendChild(nodes[i]);
  }
  return new XMLSerializer().serializeToString(doc);
}
