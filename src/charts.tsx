import {
  letter,
  prefix,
  column as colNum,
  rowNum,
  sheetColumns,
  COLUMNS,
} from "./coordinates";
import React from "react";
export function series(s, values) {
  const start = s.start ?? 1;
  return Array.from({ length: s.count ?? 5 }, (_, i) => values[start + i]).map(
    (r) => [
      r?.[s.labels ?? 0],
      r?.[s.metric ?? 1],
      ...(s.compare >= 0 && s.chart !== "Pie" ? [r?.[s.compare]] : []),
    ],
  );
}
export function Chart({ rows, kind }) {
  const pie = kind === "Pie",
    bar = kind === "Bar";
  const n = rows.length;
  if (!n) return <small>No values in range</small>;
  const values = rows.map((r) =>
    r.slice(1).map((x) => (Number.isFinite(+x) ? +x : 0)),
  );
  const total = values.reduce((a, r) => a + Math.max(0, r[0]), 0) || 1;
  const high = Math.max(0, ...values.flat()),
    low = Math.min(0, ...values.flat());
  const y = (v) => 124 - (108 * (v - low)) / (high - low || 1),
    x = (i) => 14 + ((i + 0.5) * 272) / n;
  let angle = 0;
  const colors = ["#18b080", "#4297ed", "#8560d8", "#eeb14f", "#e26185"];
  return (
    <svg viewBox="0 0 300 164" width="100%" xmlns="http://www.w3.org/2000/svg">
      {!pie && <line x1={10} y1={y(0)} x2={290} y2={y(0)} stroke="#a2adbc" />}
      {!bar &&
        !pie &&
        values[0].map((_, j) => (
          <polyline
            key={j}
            fill="none"
            stroke={colors[j]}
            strokeWidth="2.5"
            points={values.map((r, i) => [x(i), y(r[j])].join(",")).join(" ")}
          />
        ))}
      {rows.map((r, i) => {
        const start = angle;
        angle += (Math.max(0, values[i][0]) * 100) / total;
        const width = 210 / n / values[i].length;
        return (
          <g key={i} fill={colors[i % 5]}>
            {values[i].map((v, j) => (
              <g
                key={j}
                fill={
                  colors[(pie || (bar && values[i].length === 1) ? i : j) % 5]
                }
              >
                <title>
                  {String(r[0] ?? "")} · {v}
                </title>
                {pie ? (
                  <circle
                    cx="150"
                    cy="68"
                    r="41"
                    fill="none"
                    stroke={colors[i % 5]}
                    strokeWidth="38"
                    pathLength="100"
                    strokeDasharray={angle - start + " 100"}
                    strokeDashoffset={-start}
                  />
                ) : bar ? (
                  <rect
                    rx="2"
                    x={x(i) - 105 / n + j * width}
                    width={width * 0.92}
                    y={Math.min(y(0), y(v))}
                    height={Math.abs(y(0) - y(v))}
                  />
                ) : (
                  <circle cx={x(i)} cy={y(v)} r={3.5} />
                )}
                {!pie && n <= 7 && values[i].length === 1 && (
                  <text x={x(i)} y={y(v) - 5} fontSize="9" textAnchor="middle">
                    {String(v).slice(0, 8)}
                  </text>
                )}
              </g>
            ))}
            <text
              x={x(i)}
              y={145}
              fontSize={n > 7 ? 8 : 10}
              fill={pie ? colors[i % 5] : "#718598"}
              textAnchor="middle"
            >
              {i % Math.ceil(n / 9) === 0
                ? String(r[0] ?? "").slice(0, Math.max(5, Math.floor(45 / n)))
                : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
export function Range({ s, change, values }) {
  return (
    <div className="ranges">
      {["labels", "metric", "compare"].map((key, i) =>
        key === "compare" && s.chart === "Pie" ? null : (
          <label key={key}>
            {["Labels", "Values", "Compare"][i]}
            <select
              value={s[key] ?? [0, 1, -1][i]}
              onChange={(e) => change({ [key]: +e.target.value })}
            >
              {i === 2 && <option value={-1}>Off</option>}
              {sheetColumns(s).map((x) => (
                <option key={x} value={x}>
                  {letter(x)} {values[0]?.[x]}
                </option>
              ))}
            </select>
          </label>
        ),
      )}
      <label>
        First row
        <input
          type="number"
          value={(s.start ?? 1) + 1}
          onChange={(e) =>
            change({
              start: Math.min(
                1048575,
                Math.max(0, Math.floor(+e.target.value) - 1),
              ),
            })
          }
        />
      </label>
      <label>
        Rows
        <input
          type="number"
          value={s.count ?? 5}
          onChange={(e) =>
            change({
              count: Math.min(1000, Math.max(1, Math.floor(+e.target.value))),
            })
          }
        />
      </label>
    </div>
  );
}
