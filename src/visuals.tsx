import React, { useRef, useEffect, useState } from "react";
import { rectangle } from "./ranges";
import { Download, X, GripHorizontal, Settings2 } from "lucide-react";
export const chartTypes = [
  "Column",
  "Bar",
  "Stacked columns",
  "Stacked bars",
  "100% columns",
  "100% bars",
  "Line",
  "Smooth line",
  "Step line",
  "Area",
  "Stacked area",
  "Pie",
  "Doughnut",
  "Rose",
  "Scatter",
  "Bubble",
  "Combo",
  "Radar",
  "Funnel",
  "Treemap",
  "Gauge",
  "Histogram",
  "Waterfall",
  "Heatmap",
  "Sparkline",
];
function options(v, rows) {
  const [head, ...body] = rows;
  const labels = body.map((r) => String(r[0] ?? ""));
  const numbers = body.map((r) =>
    r.slice(1).map((n) => (Number.isFinite(+n) ? +n : 0)),
  );
  const k = v.kind,
    y = numbers.map((r) => r[0]);
  const pieces = labels.map((name, i) => ({ name, value: y[i] }));
  const axes = {
      type: "category",
      data: labels,
      axisLabel: { hideOverlap: true },
    },
    measure: any = { type: "value" };
  const share = k === "100% bars" || k === "100% columns";
  if (share)
    for (const row of numbers) {
      const total = row.reduce((a, b) => a + Math.abs(b), 0);
      if (total) row.forEach((v, j) => (row[j] = (v * 100) / total));
    }
  if (share) {
    measure.axisLabel = { formatter: "{value}%" };
    measure.max = 100;
    for (let i = 0; i < numbers.length; i++) y[i] = numbers[i][0];
  }
  const horizontal = k === "Bar" || k === "Stacked bars" || k === "100% bars";
  const base: any = {
    animation: false,
    color: ["#3478ed", "#13ae87", "#ff9852", "#a575e2", "#dd557d", "#40bbcd"],
    tooltip: { renderMode: "richText" },
    title: {
      text: v.title || k,
      left: 12,
      top: 4,
      textStyle: { fontSize: 15 },
    },
    legend: { show: v.legend !== false, type: "scroll", bottom: 0 },
    grid: { left: 18, right: 26, top: 46, bottom: 38, containLabel: true },
  };
  if (["Pie", "Doughnut", "Rose", "Funnel", "Treemap"].includes(k)) {
    const type =
      k === "Funnel" ? "funnel" : k === "Treemap" ? "treemap" : "pie";
    return {
      ...base,
      series: [
        {
          type,
          data: pieces,
          top: 35,
          bottom: 30,
          radius: k === "Doughnut" ? ["38%", "64%"] : "65%",
          roseType: k === "Rose" ? "radius" : undefined,
          label: { show: !!v.labels },
          breadcrumb: { show: false },
        },
      ],
    };
  }
  if (k === "Radar")
    return {
      ...base,
      series: [
        {
          type: "radar",
          data: head.slice(1).map((n, i) => ({
            name: String(n),
            value: numbers.map((r) => r[i]),
          })),
        },
      ],
      radar: {
        radius: "58%",
        indicator: labels.map((name, i) => ({
          name,
          max: Math.max(1, ...numbers[i]),
        })),
      },
    };
  if (k === "Gauge")
    return {
      ...base,
      series: [
        {
          type: "gauge",
          radius: "73%",
          min: Math.min(0, ...y),
          max: Math.max(100, ...y),
          data: [{ value: y.at(-1) }],
          detail: { fontSize: 18 },
        },
      ],
    };
  if (k === "Heatmap")
    return {
      ...base,
      xAxis: axes,
      yAxis: { type: "category", data: head.slice(1) },
      visualMap: {
        min: Math.min(...numbers.flat()),
        max: Math.max(...numbers.flat()),
        show: false,
      },
      series: [
        {
          type: "heatmap",
          data: numbers.flatMap((r, i) => r.map((n, j) => [i, j, n])),
        },
      ],
    };
  if (k === "Histogram") {
    const low = Math.min(...y),
      step = (Math.max(...y) - low) / 8 || 1,
      bins = Array(8).fill(0);
    for (const n of y) bins[Math.min(7, Math.floor((n - low) / step))]++;
    return {
      ...base,
      xAxis: { ...axes, data: bins.map((_, i) => (low + i * step).toFixed(1)) },
      yAxis: measure,
      series: [{ type: "bar", data: bins, barGap: 0, barCategoryGap: "1%" }],
    };
  }
  if (k === "Waterfall") {
    let total = 0;
    const points = y.map((n) => {
      const start = total;
      total += n;
      return [start, total];
    });
    return {
      ...base,
      xAxis: axes,
      yAxis: measure,
      series: [
        {
          type: "custom",
          encode: { x: 0, y: [1, 2] },
          data: points.map((p, i) => [i, ...p]),
          renderItem: (_, api) => {
            const a = api.coord([api.value(0), api.value(1)]),
              b = api.coord([api.value(0), api.value(2)]),
              w = api.size([1, 0])[0] * 0.65;
            return {
              type: "rect",
              shape: {
                x: a[0] - w / 2,
                y: Math.min(a[1], b[1]),
                width: w,
                height: Math.abs(a[1] - b[1]),
              },
              style: { fill: a[1] >= b[1] ? "#13ae87" : "#dd557d" },
            };
          },
        },
      ],
    };
  }
  if (k === "Scatter" || k === "Bubble")
    return {
      ...base,
      xAxis: measure,
      yAxis: measure,
      series: [
        {
          type: "scatter",
          data: numbers.map((r, i) => [+labels[i], ...r]),
          symbolSize: (p) =>
            k === "Bubble"
              ? Math.min(60, Math.max(5, Math.sqrt(Math.abs(p[2] || 1)) * 3))
              : 10,
        },
      ],
    };
  const spark = k === "Sparkline";
  const series: any[] = head.slice(1).map((title, i) => ({
    name: String(title || "Series " + (i + 1)),
    type:
      share ||
      ["Column", "Bar", "Stacked columns", "Stacked bars"].includes(k) ||
      (k === "Combo" && !i)
        ? "bar"
        : "line",
    data: numbers.map((r) => r[i]),
    smooth: k === "Smooth line",
    showSymbol: !spark && body.length < 50,
    stack: share || k.startsWith("Stacked") ? "stack" : undefined,
    step: k === "Step line" ? "middle" : undefined,
    areaStyle: k.toLowerCase().includes("area") ? {} : undefined,
    label: {
      show: !!v.labels,
      ...(share
        ? { formatter: ({ value }) => Number(value.toFixed(2)) + "%" }
        : {}),
    },
    yAxisIndex: !share && v.secondary && !horizontal && i ? 1 : 0,
  }));
  if (v.trend && !horizontal && y.length > 1) {
    const mean = y.reduce((a, b) => a + b, 0) / y.length,
      m = (y.length - 1) / 2;
    const slope =
      y.reduce((sum, n, i) => sum + (i - m) * (n - mean), 0) /
      y.reduce((sum, _, i) => sum + (i - m) ** 2, 0);
    series.push({
      name: "Trend",
      type: "line",
      data: y.map((_, i) => mean + (i - m) * slope),
      symbol: "none",
      lineStyle: { type: "dashed" },
    });
  }
  return {
    ...base,
    xAxis: horizontal ? measure : { ...axes, show: !spark },
    yAxis: horizontal
      ? axes
      : v.secondary && !share
        ? [measure, measure]
        : { ...measure, show: !spark },
    series,
  };
}
export function Visual({ v, values, change, remove, notice }) {
  const root = useRef(null),
    chart = useRef(null),
    drag = useRef(null),
    observer = useRef<ResizeObserver | null>(null),
    [settings, show] = useState(false);
  useEffect(() => () => {
    observer.current?.disconnect();
    observer.current = null;
    chart.current?.dispose();
    chart.current = null;
  }, []);
  useEffect(() => {
    let active = true;
    import("./chartRuntime")
      .then((ec) => {
        if (!active) return;
        const r = rectangle(v.ref),
          rows = [];
        for (let y = r.y; y <= r.bottom; y++)
          rows.push(
            Array.from(
              { length: r.right - r.x + 1 },
              (_, i) => values[y]?.[r.x + i],
            ),
          );
        if (!chart.current) {
          const instance = (chart.current = ec.init(root.current));
          observer.current = new ResizeObserver(() => instance.resize());
          observer.current.observe(root.current);
        }
        // Replace the option so a switch of chart type clears obsolete axes.
        chart.current.setOption(options(v, rows), { notMerge: true });
      })
      .catch((e) => { if (active) notice(String(e)); });
    return () => { active = false; };
  }, [
    v.kind,
    v.ref,
    v.legend,
    v.title,
    v.labels,
    v.trend,
    v.secondary,
    values,
  ]);
  return (
    <div
      className="plot"
      style={{ left: v.left, top: v.top, width: v.w, height: v.h }}
      onPointerUp={(e) => {
        if (e.target === e.currentTarget)
          change({
            w: e.currentTarget.offsetWidth,
            h: e.currentTarget.offsetHeight,
          });
      }}
    >
      <div
        className="plotHandle"
        onPointerDown={(e) => {
          if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
          e.preventDefault();
          drag.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current)
            e.currentTarget.parentElement.style.transform =
              "translate(" +
              (e.clientX - drag.current[0]) +
              "px," +
              (e.clientY - drag.current[1]) +
              "px)";
        }}
        onPointerCancel={(e) => {
          if (!drag.current) return;
          e.currentTarget.parentElement.style.transform = "";
          drag.current = null;
        }}
        onLostPointerCapture={(e) => {
          if (!drag.current) return;
          e.currentTarget.parentElement.style.transform = "";
          drag.current = null;
        }}
        onPointerUp={(e) => {
          if (!drag.current) return;
          e.currentTarget.parentElement.style.transform = "";
          change({
            left: Math.max(
              0,
              Math.min(innerWidth - 160, v.left + e.clientX - drag.current[0]),
            ),
            top: Math.max(
              0,
              Math.min(innerHeight - 300, v.top + e.clientY - drag.current[1]),
            ),
          });
          drag.current = null;
        }}
      >
        <GripHorizontal />
        <small>{v.ref}</small>
        <div className="grow" />
        <button title="Chart settings" onClick={() => show(!settings)}>
          <Settings2 />
        </button>
        <button
          title="Save chart PNG"
          onClick={() => {
            if (!chart.current) return;
            const a = document.createElement("a");
            a.download = (v.title || v.kind) + ".png";
            a.href = chart.current.getDataURL({
              pixelRatio: 3,
              backgroundColor: "#fff",
            });
            a.click();
          }}
        >
          <Download />
        </button>
        <button title="Remove chart" onClick={remove}>
          <X />
        </button>
      </div>
      {settings && (
        <div className="plotConfig">
          <input
            aria-label="Chart title"
            value={v.title}
            onChange={(e) => change({ title: e.target.value })}
          />
          <select
            value={v.kind}
            onChange={(e) => change({ kind: e.target.value })}
          >
            {chartTypes.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {["legend", "labels", "trend", "secondary"].map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={!!v[k]}
                onChange={(e) => change({ [k]: e.target.checked })}
              />
              {k}
            </label>
          ))}
        </div>
      )}
      <div className="graphic" ref={root} />
    </div>
  );
}
