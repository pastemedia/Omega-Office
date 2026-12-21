import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Mic, Monitor, Square } from "lucide-react";
import { dataURL } from "./model";
import { importClip } from "./clips";

export function Recorder({ save, notice, pause = () => {}, slides = false }) {
  const live = useRef(null),
    dialog = useRef<HTMLDialogElement>(null);
  const [phase, set] = useState(""),
    [seconds, tick] = useState(0);
  const latest = useRef(save);
  latest.current = save;
  function stop(discard = false) {
    const task = live.current;
    if (!task) return;
    clearInterval(task.timer);
    if (discard) {
      live.current = null;
      set("");
    }
    if (task.rec?.state === "recording") task.rec.stop();
    task.stream?.getTracks().forEach((t) => t.stop());
  }
  useEffect(() => () => stop(true), []);
  useEffect(() => {
    if (phase && !dialog.current?.open) dialog.current?.showModal();
  }, [phase]);
  async function start(screen: boolean) {
    if (live.current) return;
    pause();
    const task: any = {};
    live.current = task;
    set("Waiting for permission");
    tick(0);
    const chunks: Blob[] = [];
    const fail = (e) => {
      if (live.current !== task) return;
      stop(true);
      notice(
        e.name === "NotAllowedError"
          ? "Recording permission declined"
          : String(e.message || e),
      );
    };
    try {
      const stream = screen
        ? await navigator.mediaDevices.getDisplayMedia({
            video: { frameRate: 24 },
            audio: false,
          })
        : await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
      if (live.current !== task) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      task.stream = stream;
      const mimeType = screen
        ? "video/webm;codecs=vp8"
        : "audio/webm;codecs=opus";
      const rec = (task.rec = new MediaRecorder(stream, {
        mimeType,
        ...(screen
          ? { videoBitsPerSecond: 2500000 }
          : { audioBitsPerSecond: 96000 }),
      }));
      let size = 0;
      rec.ondataavailable = (e) => {
        if (live.current !== task) return;
        size += e.data.size;
        if (size > 48 * 1024 * 1024)
          return fail(Error("Recording exceeds 48 MB. Try a shorter take."));
        chunks.push(e.data);
      };
      rec.onerror = () => fail(Error("Recording failed"));
      rec.onstop = async () => {
        if (live.current !== task) return;
        stop();
        set("Preparing recording");
        try {
          const length = (performance.now() - task.started) / 1000;
          if (length < 0.25 || !size)
            throw Error("Record at least a quarter second.");
          const file = new File(
            chunks,
            [screen ? "Screen" : "Narration", "webm"].join("."),
            { type: screen ? "video/webm" : "audio/webm" },
          );
          const recording = screen
            ? { clip: { ...(await importClip(file, false, length)), level: 0 } }
            : {
                narration: await dataURL(file),
                voiceName: file.name,
                offset: 0,
              };
          if (live.current !== task) return;
          await latest.current(recording, length);
          if (live.current === task) {
            live.current = null;
            set("");
          }
        } catch (e) {
          fail(e);
        }
      };
      for (const t of stream.getTracks())
        t.onended = () => {
          if (live.current === task) stop();
        };
      task.started = performance.now();
      rec.start(500);
      set(screen ? "Recording screen" : "Recording microphone");
      task.timer = setInterval(() => {
        const elapsed = Math.floor((performance.now() - task.started) / 1000);
        tick(elapsed);
        if (elapsed >= 120 || size > 44 * 1024 * 1024) stop();
      }, 250);
    } catch (e) {
      fail(e);
    }
  }
  return (
    <>
      <button title="Record narration" onClick={() => start(false)}>
        <Mic />
        Record narration
      </button>
      <button title="Screen recording" onClick={() => start(true)}>
        <Monitor />
        Screen recording
      </button>
      {phase &&
        createPortal(
          <dialog
            ref={dialog}
            className="captureDialog"
            onCancel={(e) => {
              e.preventDefault();
              stop(true);
            }}
          >
            <h3>{phase}</h3>
            <p>
              {seconds} s / 120 s ·{" "}
              {slides ? "Creates an Omega Video project" : "Adds to this video"}
            </p>
            <p>
              {phase === "Recording screen"
                ? "This display is being captured without sound."
                : "Audio stays on this device."}
            </p>
            <div className="row">
              <button
                disabled={phase === "Preparing recording"}
                onClick={() => stop(true)}
              >
                Discard
              </button>
              {phase.startsWith("Recording") && (
                <button className="primary" onClick={() => stop()}>
                  <Square size={14} />
                  Stop and keep
                </button>
              )}
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
