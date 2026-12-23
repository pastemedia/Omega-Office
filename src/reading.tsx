import React, { useState, useEffect, useRef } from "react";
import { clean } from "./model";
import { createPortal } from "react-dom";
import {
  Columns2,
  RefreshCw,
  BookOpen,
  ArrowUpToLine,
  AppWindow,
  PanelsTopLeft,
} from "lucide-react";

export function Reader({
  initial,
  close,
}: {
  initial?: any;
  close?: () => void;
}) {
  const [doc, set] = useState(initial),
    [size, scale] = useState(21),
    [tone, color] = useState("Paper"),
    [spacing, space] = useState(false),
    [measure, width] = useState(60);
  useEffect(() => {
    if (!initial) (window as any).reader.subscribe(set);
  }, []);
  useEffect(() => {
    if (!close && doc) document.title = doc.name + " · Reader";
  }, [doc]);
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") close ? close() : window.close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close]);
  const body = React.useMemo(() => clean(doc?.html || ""), [doc?.html]);
  return (
    <section
      className="readingSurface"
      aria-label="Immersive reader"
      data-tone={tone}
    >
      <div className="readingBar">
        <b>{doc?.name}</b>
        <select
          aria-label="Reading theme"
          value={tone}
          onChange={(e) => color(e.target.value)}
        >
          {["Paper", "Sepia", "Night"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button
          aria-label="Reduce text size"
          onClick={() => scale(Math.max(12, size - 2))}
        >
          A−
        </button>
        {size}px
        <button
          aria-label="Increase text size"
          onClick={() => scale(Math.min(48, size + 2))}
        >
          A+
        </button>
        <select
          aria-label="Reading width"
          value={measure}
          onChange={(e) => width(+e.target.value)}
        >
          {[40, 60, 82].map((n, i) => (
            <option key={n} value={n}>
              {["Narrow", "Medium", "Wide"][i]}
            </option>
          ))}
        </select>
        <button aria-pressed={spacing} onClick={() => space(!spacing)}>
          Text spacing
        </button>
        <button onClick={() => (close ? close() : window.close())}>
          Exit reader
        </button>
      </div>
      <article
        inert={true}
        style={{
          maxWidth: measure + "ch",
          fontSize: size,
          letterSpacing: spacing ? "0.1em" : "normal",
        }}
        dangerouslySetInnerHTML={{ __html: clean(body) }}
      />
    </section>
  );
}
export function SideView({ docs, data, el }) {
  const [id, select] = useState(""),
    [linked, link] = useState(false);
  const pane = useRef<HTMLDivElement>(null);
  const other = docs.find((d) => d.id === id);
  function reset() {
    for (const node of [el.current.closest(".manuscriptStage") || el.current.parentElement, pane.current])
      node.scrollTo(0, 0);
  }
  useEffect(() => {
    if (!linked) return;
    const left = el.current.closest(".manuscriptStage") || el.current.parentElement,
      right = pane.current;
    const target = new Map();
    function follow(e) {
      const from = e.target,
        to = from === left ? right : left;
      if (target.get(from) === from.scrollTop) {
        target.delete(from);
        return;
      }
      to.scrollTop =
        (from.scrollTop / Math.max(1, from.scrollHeight - from.clientHeight)) *
        (to.scrollHeight - to.clientHeight);
      target.set(to, to.scrollTop);
    }
    left.addEventListener("scroll", follow);
    right.addEventListener("scroll", follow);
    follow({ target: left });
    return () => {
      left.removeEventListener("scroll", follow);
      right.removeEventListener("scroll", follow);
    };
  }, [linked, id]);
  const html = React.useMemo(
    () => clean((other?.data || data).html),
    [other, data],
  );
  return (
    <section className="wrSplit" aria-label="Second document view">
      <div className="row">
        <select
          aria-label="Compare document"
          value={id}
          onChange={(e) => {
            select(e.target.value);
            reset();
          }}
        >
          <option value="">Current document</option>
          {docs.map((d) => (
            <option value={d.id} key={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <button
          title="Synchronous scrolling"
          aria-pressed={linked}
          onClick={() => link(!linked)}
        >
          <RefreshCw />
          Sync
        </button>
        <button title="Reset window position" onClick={reset}>
          <ArrowUpToLine />
        </button>
      </div>
      <div className="stage" ref={pane}>
        <div
          className="page"
          inert={true}
          dangerouslySetInnerHTML={{ __html: clean(html) }}
        />
      </div>
    </section>
  );
}
export function ReadingTools({
  button,
  el,
  name,
  data,
  split,
  setSplit,
  notice,
  tab,
  toggle,
}) {
  const [reading, read] = useState(false),
    [live, show] = useState(false);
  const api = window.office;
  useEffect(() => {
    const closed = () => show(false);
    window.addEventListener("readerClosed", closed);
    return () => {
      window.removeEventListener("readerClosed", closed);
      api?.writerView?.("close");
    };
  }, []);
  useEffect(() => {
    if (!live) return;
    const timer = setTimeout(
      () => api.writerView("update", { name, html: data.html }),
      200,
    );
    return () => clearTimeout(timer);
  }, [live, name, data.html]);
  return (
    <>
      {tab === "View" && (
        <div className="wrGroup" role="group" aria-label="Window">
          <div>
            {button(BookOpen, "Immersive reader", () => read(true))}
            {button(
              Columns2,
              "Side by side",
              () => {
                if (!split) toggle(false);
                setSplit(!split);
              },
              false,
              split,
            )}
            {api?.writerView &&
              button(AppWindow, "New window", async () => {
                try {
                  await api.writerView("open", {
                    name,
                    html: el.current.innerHTML,
                  });
                  show(true);
                } catch {
                  notice("Unable to open reading window");
                }
              })}
            {live &&
              button(PanelsTopLeft, "Arrange all", async () => {
                if (!(await api.writerView("arrange")))
                  notice(
                    "Arrange needs a display at least 1460 logical pixels wide",
                  );
              })}
          </div>
          <small>Window</small>
        </div>
      )}
      {reading &&
        createPortal(
          <Reader
            initial={{ name, html: data.html }}
            close={() => read(false)}
          />,
          document.body,
        )}
    </>
  );
}
