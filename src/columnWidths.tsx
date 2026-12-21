import React from "react";
import { Track, tracks, gapTwips } from "./writerColumns";
export function ColumnWidths({
  value,
  count,
  gap,
  available,
  change,
  prefix = "",
}) {
  const cols = tracks(value, count);
  if (count !== 2 && count !== 3) return null;
  const start = () => {
    const space = Math.min(gapTwips(gap), Math.floor(available / (count * 2)));
    const room = available - space * (count - 1);
    const width = Math.floor(room / count);
    change(
      Array.from({ length: count }, (_, i) =>
        i === count - 1
          ? { width: room - width * i, space: 0 }
          : { width, space },
      ),
    );
  };
  function edit(i: number, key: keyof Track, v: number) {
    const next = cols.map((t) => ({ ...t }));
    const neighbor = key === "width" && i === count - 1 ? i - 1 : i + 1;
    const pool = next[i][key] + next[neighbor].width;
    next[i][key] = Math.max(
      key === "width" ? 1 : 0,
      Math.min(key === "width" ? 31680 : 14400, pool - 1, Math.round(v * 20)),
    );
    next[i][key] = Math.max(next[i][key], pool - 31680);
    next[neighbor].width = pool - next[i][key];
    change(next);
  }
  return (
    <>
      <label>
        {prefix}Custom column widths
        <input
          type="checkbox"
          checked={!!cols}
          disabled={!cols && available < 1200}
          onChange={(e) => (e.target.checked ? start() : change(undefined))}
        />
      </label>
      {cols && (
        <>
          <div
            style={{ display: "flex", height: 12, margin: "6px 0" }}
            aria-hidden="true"
          >
            {cols.map((t, i) => (
              <React.Fragment key={i}>
                <span
                  style={{
                    background: "#2874c5",
                    flex: t.width,
                    borderRadius: 2,
                  }}
                />
                {i < count - 1 && <span style={{ flex: t.space }} />}
              </React.Fragment>
            ))}
          </div>
          {cols.map((t, i) => (
            <React.Fragment key={i}>
              <label>
                {prefix}Column {i + 1} width (pt)
                <input
                  type="number"
                  step={0.05}
                  min={0.05}
                  value={t.width / 20}
                  onChange={(e) => edit(i, "width", +e.target.value)}
                />
              </label>
              {i < count - 1 && (
                <label>
                  {prefix}Gap after {i + 1} (pt)
                  <input
                    type="number"
                    step={0.05}
                    min={0}
                    value={t.space / 20}
                    onChange={(e) => edit(i, "space", +e.target.value)}
                  />
                </label>
              )}
            </React.Fragment>
          ))}
          <small>
            Adjusting one width changes its neighbour. Print and PDF flow
            ordinary text automatically. For tables or pictures, insert a column
            break at each boundary. The scrolling view shows equal widths.
          </small>
        </>
      )}
    </>
  );
}
