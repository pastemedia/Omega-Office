export const kinds = {
  Index: "index",
  "Table of authorities": "authority",
  "Table of figures": "caption",
};
export function entries(root: HTMLElement, kind: string) {
  const keys = new Map<string, string>();
  const nodes = root.querySelectorAll<HTMLElement>("[data-" + kind + "]");
  nodes.forEach((n, i) => {
    const key = kind === "caption" ? String(i) : n.dataset[kind];
    if (key)
      keys.set(
        key,
        kind === "caption" ? (n.closest("p") || n).textContent.trim() : key,
      );
  });
  const rows = Array.from(keys);
  if (kind !== "caption") rows.sort((a, b) => a[0].localeCompare(b[0]));
  return rows;
}
export function renderList(
  root: HTMLElement,
  title: string,
  books: string[] = [],
) {
  const kind = kinds[title];
  const heading = document.createElement("h2");
  heading.textContent = title;
  heading.dataset.generated = title;
  const rows: [string, string][] = kind
    ? entries(root, kind)
    : books.map((b) => ["", b]);
  return [
    heading,
    ...rows.map(([key, label]) => {
      const p = document.createElement("p");
      p.dataset.generatedRow = title;
      p.textContent = label;
      if (kind) {
        p.dataset.locator = kind;
        p.dataset.lookup = key;
      }
      return p;
    }),
  ];
}
export function refreshLists(root: HTMLElement, books: string[]) {
  for (const title of [...Object.keys(kinds), "Bibliography"]) {
    for (const h of root.querySelectorAll<HTMLElement>("h2[data-generated]")) {
      if (h.dataset.generated !== title) continue;
      while (h.nextElementSibling?.getAttribute("data-generated-row") === title)
        h.nextElementSibling.remove();
      h.replaceWith(...renderList(root, title, books));
    }
  }
}
// Pagination uses the composed pages, including restarted and Roman folios.
export function addLocators(root: HTMLElement, host: HTMLElement) {
  const pages = new Map<string, Set<string>>();
  let index = 0;
  host.querySelectorAll<HTMLElement>("section.leaf").forEach((leaf) => {
    for (const kind of Object.values(kinds)) {
      leaf.querySelectorAll<HTMLElement>("[data-" + kind + "]").forEach((n) => {
        const id =
          kind + ":" + (kind === "caption" ? index++ : n.dataset[kind]);
        if (!pages.has(id)) pages.set(id, new Set());
        pages.get(id).add(leaf.dataset.folio);
      });
    }
  });
  let changed = false;
  root.querySelectorAll<HTMLElement>("p[data-locator]").forEach((p) => {
    const key = p.dataset.locator + ":" + p.dataset.lookup;
    const text = Array.from(pages.get(key) || []).join(", ");
    const old = p.querySelector("[data-page-list]");
    if ((old?.textContent || "") === text) return;
    const mark = document.createElement("span");
    mark.style.float = "right";
    mark.dataset.pageList = "1";
    mark.textContent = text;
    old?.remove();
    p.prepend(mark);
    changed = true;
  });
  return changed;
}
