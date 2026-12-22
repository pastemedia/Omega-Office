import React, { useState, useEffect, useMemo } from "react";
import { schedule, followCue } from "./animationSchedule";

export function visibleSlide(deck, index, step = 1) {
  for (let i = index; i >= 0 && i < deck.length; i += step)
    if (!deck[i].hidden) return i;
  return -1;
}
function seconds(ms: number) {
  return (Math.round(ms / 100) / 10).toFixed(1) + " s";
}
function Counter({ since, elapsed }) {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (since === null) return;
    const id = setInterval(() => refresh((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [since]);
  return (
    <output>
      {seconds(elapsed + (since === null ? 0 : performance.now() - since))}
    </output>
  );
}
export function Rehearsal({ deck, close, save, Stage }) {
  const modal = React.useRef<HTMLDialogElement>(null);
  React.useLayoutEffect(() => {
    const el = modal.current;
    el.showModal();
    el.focus();
    return () => el.close();
  }, []);
  const [index, go] = useState(() => visibleSlide(deck, 0));
  const [times, record] = useState<Record<number, number>>({});
  const [cue, advance] = useState(0);
  const [attempt, restart] = useState(0);
  const [elapsed, hold] = useState(0);
  const [since, start] = useState<number | null>(() => performance.now());
  const paused = since === null;
  const slide = deck[index];
  const playback = useMemo(
    () => slide && { ...slide, items: schedule(slide.items) },
    [slide],
  );
  function pause() {
    if (paused) start(performance.now());
    else {
      hold(elapsed + performance.now() - since);
      start(null);
    }
  }
  function retry() {
    advance(0);
    restart((n) => n + 1);
    hold(0);
    start(performance.now());
  }
  function next() {
    if (paused || !slide) return;
    const group = playback.items
      .flatMap((it) => [it.cue || 0, followCue(it)])
      .filter((c) => c > cue)
      .sort((a, b) => a - b)[0];
    if (group) {
      advance(group);
      return;
    }
    const ms = elapsed + performance.now() - since;
    record({
      ...times,
      [index]: Math.max(100, Math.min(3600000, Math.round(ms / 100) * 100)),
    });
    go(visibleSlide(deck, index + 1));
    retry();
  }
  useEffect(() => {
    function key(e) {
      if (e.ctrlKey || e.metaKey) {
        e.stopPropagation();
        return;
      }
      if (e.key === "Escape") close();
      else if (
        !slide ||
        (e.target.closest?.(".practiceControls button") &&
          ["Enter", " "].includes(e.key))
      )
        return;
      else if (["Enter", " ", "ArrowRight", "PageDown"].includes(e.key)) {
        if (!e.repeat) next();
      } else if (e.key.toLowerCase() === "p") {
        if (!e.repeat) pause();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  return (
    <dialog
      className="practiceModal"
      ref={modal}
      aria-label={slide ? "Rehearse slide show" : "Review timings"}
      onCancel={close}
    >
      {!slide ? (
        <div className="shade">
          <section className="dialog reviewTimes">
            <h2>Review timings</h2>
            <p>
              {Object.keys(times).length} slides ·{" "}
              {seconds(Object.values(times).reduce((a, b) => a + b, 0))} total
            </p>
            <div>
              {Object.entries(times).map(([i, ms]) => (
                <p key={i}>
                  Slide {Number(i) + 1}
                  <b>{seconds(ms)}</b>
                </p>
              ))}
            </div>
            <p>
              Saving replaces advance times for visible slides. Click effects
              still need a click.
            </p>
            <footer>
              <button onClick={close}>Discard</button>
              <button
                autoFocus
                className="primary"
                onClick={() =>
                  save(
                    deck.map((s, i) =>
                      times[i] ? { ...s, advanceSeconds: times[i] / 1000 } : s,
                    ),
                  )
                }
              >
                Save timings
              </button>
            </footer>
          </section>
        </div>
      ) : (
        <div className="present practice" onClick={next}>
          <Stage
            key={attempt}
            s={playback}
            cue={cue}
            motion
            previous={deck[visibleSlide(deck, index - 1, -1)]}
          />
          <div
            className="practiceControls"
            onClick={(e) => e.stopPropagation()}
          >
            <strong>Slide {index + 1}</strong>
            <Counter elapsed={elapsed} since={since} />
            <button onClick={pause}>
              {paused ? "Resume timer" : "Pause timer"}
            </button>
            <button onClick={retry}>Retry slide</button>
            <button onClick={close}>Cancel rehearsal</button>
            <button className="primary" disabled={paused} onClick={next}>
              Next
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
