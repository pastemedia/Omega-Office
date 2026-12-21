import React, { useRef, useState, useEffect } from "react";
import { letter } from "./coordinates";
import { rectangle, intersects } from "./ranges";
import {
  applyFilter,
  comparisons,
  Rule,
  Ranking,
  rankCutoff,
  meetsRank,
} from "./worksheetFilter";

function RankingControls({
  rank,
  update,
  items,
}: {
  rank: Ranking;
  update: (r: Ranking) => void;
  items: number[];
}) {
  const average = rank.kind.endsWith("Average");
  const summary = React.useMemo(() => {
    try {
      const cutoff = rankCutoff(rank, items.slice());
      const criteria = { ...rank, cutoff };
      const count = items.filter((x) => meetsRank(criteria, x)).length;
      if (!items.length) return "No numeric cells in this column.";
      return (
        count +
        " of " +
        items.length +
        " numeric cells match. " +
        (average ? "Average" : "Cutoff") +
        " " +
        Number(cutoff.toPrecision(12)) +
        "."
      );
    } catch (e) {
      return e.message;
    }
  }, [rank, items]);
  return (
    <>
      <label>
        Show
        <select
          aria-label="Rank direction"
          value={rank.kind}
          onChange={(e) =>
            update({ ...rank, kind: e.target.value as Ranking["kind"] })
          }
        >
          <option value="top">Top</option>
          <option value="bottom">Bottom</option>
          <option value="aboveAverage">Above average</option>
          <option value="belowAverage">Below average</option>
        </select>
      </label>
      {!average && (
        <div className="filterLine">
          <input
            type="number"
            min={1}
            max={rank.percent ? 100 : 500}
            step={1}
            aria-label="Rank amount"
            value={rank.amount || ""}
            onChange={(e) =>
              update({ ...rank, amount: Number(e.target.value) })
            }
          />
          <select
            aria-label="Rank unit"
            value={rank.percent ? "percent" : "items"}
            onChange={(e) =>
              update({ ...rank, percent: e.target.value === "percent" })
            }
          >
            <option value="items">Items</option>
            <option value="percent">Percent</option>
          </select>
        </div>
      )}
      <output aria-live="polite">{summary}</output>
      <small>
        Uses the full column within the range before other filters.{" "}
        {average
          ? "Values equal to the average are excluded."
          : "All ties at the cutoff are included."}
      </small>
    </>
  );
}

export function FilterDialog({ s, selected, values, close, change }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  const [ref, setRef] = useState(s.autoFilter || selected.ref);
  const range = rectangle(ref);
  const [col, select] = useState(
    Math.max(
      0,
      Math.min(
        selected.x - (range?.x || 0),
        (range?.right || 0) - (range?.x || 0),
      ),
    ),
  );
  const [error, warn] = useState("");
  const existing: Rule[] = s.filterRules || [];
  const rule = existing.find((x) => x.col === col);
  const [draft, edit] = useState<Rule>(
    rule || { col, tests: [{ operator: "equal", val: "" }] },
  );
  const [query, search] = useState("");
  function choose(n) {
    select(n);
    search("");
    warn("");
    edit(
      existing.find((x) => x.col === n) || {
        col: n,
        tests: [{ operator: "equal", val: "" }],
      },
    );
  }
  const rankingItems = React.useMemo(() => {
    const numbers: number[] = [];
    if (draft.ranking && range && range.bottom - range.y <= 100000) {
      for (let y = range.y + 1; y <= range.bottom; y++) {
        const x = values[y]?.[range.x + col];
        if (typeof x === "number" && Number.isFinite(x)) numbers.push(x);
      }
    }
    return numbers;
  }, [values, ref, col, !!draft.ranking]);
  const options = React.useMemo(() => {
    if (!draft.values) return [];
    const items = new Map<string, string>();
    if (range && range.bottom - range.y <= 100000) {
      for (let y = range.y + 1; y <= range.bottom; y++) {
        const value = String(values[y]?.[range.x + col] ?? "");
        items.set(value.toUpperCase(), value);
      }
    }
    const collator = new Intl.Collator(undefined, { numeric: true });
    return Array.from(items.values()).sort(collator.compare);
  }, [values, ref, col, !!draft.values]);
  function save(remove = false) {
    try {
      if (!range || col > range.right - range.x)
        throw Error("Select a valid worksheet range.");
      if (s.tables?.some((t) => intersects(range, rectangle(t.ref))))
        throw Error("Choose a range outside Excel tables.");
      if (!remove && draft.values?.length === 0)
        throw Error("Choose at least one value.");
      const rules = existing.filter((v) => v.col !== col);
      if (!remove) rules.push(draft);
      change(applyFilter(s, ref, rules, (y, x) => values[y]?.[x]));
      close();
    } catch (e) {
      warn(e.message);
    }
  }
  const selectedValues = new Set(draft.values?.map((v) => v.toUpperCase()));
  const visible = options.filter((v) =>
    v.toUpperCase().includes(query.toUpperCase()),
  );
  return (
    <dialog
      ref={dialog}
      className="worksheetFilter"
      aria-label="Worksheet filter"
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <h3>Worksheet filter</h3>
      <label>
        Range including headers
        <input
          aria-label="Filter range"
          value={ref}
          disabled={!!existing.length}
          onChange={(e) => {
            setRef(e.target.value);
            choose(0);
          }}
        />
      </label>
      <label>
        Column
        <select
          aria-label="Filter column"
          value={col}
          onChange={(e) => choose(+e.target.value)}
        >
          {range &&
            Array.from({ length: range.right - range.x + 1 }, (_, n) => (
              <option key={n} value={n}>
                {letter(range.x + n)} ·{" "}
                {values[range.y]?.[range.x + n] || "Untitled"}
                {existing.some((x) => x.col === n) ? " •" : ""}
              </option>
            ))}
        </select>
      </label>
      <div className="filterLine">
        <button
          aria-pressed={!!draft.tests}
          onClick={() =>
            !draft.tests &&
            edit({ col, tests: [{ operator: "equal", val: "" }] })
          }
        >
          Compare
        </button>
        <button
          aria-pressed={!!draft.values}
          onClick={() => !draft.values && edit({ col, values: [] })}
        >
          Choose values
        </button>
        <button
          aria-pressed={!!draft.ranking}
          onClick={() =>
            !draft.ranking &&
            edit({ col, ranking: { kind: "top", amount: 10, percent: false } })
          }
        >
          Rank
        </button>
      </div>
      {draft.ranking ? (
        <RankingControls
          rank={draft.ranking}
          items={rankingItems}
          update={(ranking) => {
            warn("");
            edit({ col, ranking });
          }}
        />
      ) : draft.tests ? (
        <>
          {draft.tests.map((t, i) => {
            const update = (o) =>
              edit({
                ...draft,
                tests: draft.tests.map((v, j) =>
                  i === j ? { ...v, ...o } : v,
                ),
              });
            return (
              <React.Fragment key={i}>
                {i === 1 && (
                  <select
                    aria-label="Combine comparisons"
                    value={draft.and ? "and" : "or"}
                    onChange={(e) =>
                      edit({ ...draft, and: e.target.value === "and" })
                    }
                  >
                    <option value="and">And</option>
                    <option value="or">Or</option>
                  </select>
                )}
                <div className="filterLine">
                  <select
                    aria-label={"Comparison " + (i + 1)}
                    value={t.operator}
                    onChange={(e) => update({ operator: e.target.value })}
                  >
                    {Object.entries(comparisons).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Value"
                    aria-label={"Criterion " + (i + 1)}
                    value={t.val}
                    onChange={(e) => update({ val: e.target.value })}
                  />
                </div>
              </React.Fragment>
            );
          })}
          <button
            onClick={() =>
              edit({
                ...draft,
                and: true,
                tests:
                  draft.tests.length === 1
                    ? [draft.tests[0], { operator: "equal", val: "" }]
                    : [draft.tests[0]],
              })
            }
          >
            {draft.tests.length === 1
              ? "Add comparison"
              : "Remove second comparison"}
          </button>
          <small>
            Use * for any text and ? for one character in equality tests.
          </small>
        </>
      ) : (
        <>
          <input
            aria-label="Search values"
            placeholder="Search values"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="filterLine">
            <button onClick={() => edit({ col, values: visible })}>
              Select matches
            </button>
            <button onClick={() => edit({ col, values: [] })}>
              Select none
            </button>
            <span>{selectedValues.size} selected</span>
          </div>
          <div className="filterChoices">
            {visible.slice(0, 200).map((v) => (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={selectedValues.has(v.toUpperCase())}
                  onChange={(e) =>
                    edit({
                      col,
                      values: e.target.checked
                        ? [...draft.values, v]
                        : draft.values.filter(
                            (x) => x.toUpperCase() !== v.toUpperCase(),
                          ),
                    })
                  }
                />
                {v || "(Blanks)"}
              </label>
            ))}
            {visible.length > 200 && (
              <small>
                Showing 200 of {visible.length} matches. Search to narrow the
                list.
              </small>
            )}
          </div>
        </>
      )}
      {error && <strong role="alert">{error}</strong>}
      <div className="filterLine">
        {rule && <button onClick={() => save(true)}>Clear column</button>}
        <button onClick={close}>Cancel</button>
        <button className="applyFilter" onClick={() => save()}>
          Apply filter
        </button>
      </div>
    </dialog>
  );
}
