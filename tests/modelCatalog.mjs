// Workbook creation does not use the project store. Leave its open request pending.
globalThis.indexedDB = { open: () => ({}) };
import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
});
try {
  const { makeWorkbook } = await server.ssrLoadModule("/src/modelImport.tsx");
  const { withMeasure } = await server.ssrLoadModule("/src/modelCatalog.ts");
  const { report } = await server.ssrLoadModule("/src/daxReport.ts");
  const source = "Shop/Orders";
  const tables = [
    {
      kind: "table",
      name: source,
      headers: ["Item", "Amount"],
      rows: [
        [1, 40],
        [2, 60],
        [1, 20],
      ],
    },
    ...["Types", "Regions", "Rates"].map((name) => ({
      kind: "table",
      name,
      headers: ["Label", "Key"],
      rows: [
        ["North", 1],
        ["South", 2],
      ],
    })),
    {
      kind: "metadata",
      name: "Relationships",
      headers: [
        "FromTableName",
        "FromColumnName",
        "ToTableName",
        "ToColumnName",
        "IsActive",
        "Cardinality",
      ],
      rows: ["Types", "Regions", "Rates", "Types"].map((name, i) => [
        source,
        "Item",
        name,
        "Key",
        i !== 3,
        "M:1",
      ]),
    },
    {
      kind: "metadata",
      name: "Measures",
      headers: ["TableName", "Name", "Expression"],
      rows: [
        [source, "Net", "= [Gross] - [Fees]"],
        [source, "Gross", "SUM('Shop/Orders'[Amount])"],
        [source, "Fees", "[Gross] * 0.1"],
        [source, "Literal", 'IF(TRUE(),"[Net]", "none")'],
        [source, "Recursive", "[Recursive]"],
        [source, "_Count Shop/Orders", ""],
        [source, "Empty", ""],
      ],
    },
  ];
  const { data } = makeWorkbook({ name: "Orders", tables });
  const { modelCatalog, importedLinks, name } = data[0];
  assert.equal(modelCatalog.links.length, 4);
  assert.equal(modelCatalog.links[3].inactive,true);
  assert.equal(importedLinks.secondary, "Regions");
  assert.equal(importedLinks.measures, "Rows = COUNTROWS('Shop Orders')");
  const list = modelCatalog.measures;
  assert.equal(list.length, 6);
  assert.equal(list[5].inferred, true);
  const measures = withMeasure("", list, 0);
  assert.equal(
    measures,
    "Gross = SUM('Shop Orders'[Amount])\nFees = [Gross] * 0.1\nNet = [Gross] - [Fees]",
  );
  assert.equal(
    withMeasure(
      "",
      [...list, { name: "After", formula: "VAR x = 10 RETURN [Gross] - x" }],
      6,
    ),
    "Gross = SUM('Shop Orders'[Amount])\nAfter = VAR x = 10 RETURN [Gross] - x",
  );
  assert.equal(
    withMeasure("", list, 3),
    'Literal = IF(TRUE(),"[Net]", "none")',
  );
  assert.throws(() => withMeasure("", list, 4), /Circular/);
  assert.throws(() => withMeasure(measures, list, 0), /already/);
  assert.equal(data.at(-1).formats.C2, "@");
  const result = report(
    data,
    tables.map((t) => [t.headers, ...t.rows]),
    { ...importedLinks, ...modelCatalog.links[2], source: name, measures },
  );
  assert.deepEqual(result.slice(1), [
    ["North", 60, 6, 54],
    ["South", 60, 6, 54],
    ["Grand total", 120, 12, 108],
  ]);
  console.log(
    "Power Pivot relationship choices, renamed tables, dependent measures and circular definitions passed",
  );
} finally {
  delete globalThis.indexedDB;
  await server.close();
}
