// Relative starts follow slide object order. Resolve into click groups and
// millisecond offsets for preview, the animation pane and native PPTX timing.
export const starts = ["Manual", "On Click", "With Previous", "After Previous"];
export function animationEnd(item) {
  return (
    (item.delay ?? 0) +
    (item.duration ?? 0.65) +
    (item.after && item.after !== "Stay"
      ? (item.hold ?? 1) + (item.afterDuration ?? 0.65)
      : 0)
  );
}
export function schedule(items: any[]) {
  let previous: any;
  return items.map((item) => {
    const mode = item.startMode;
    if (!mode || mode === "Manual") return (previous = item);
    const click = mode === "On Click";
    const cue = Math.min(20, (previous?.cue || 0) + (click ? 1 : 0));
    const offset =
      !previous || click
        ? 0
        : mode === "With Previous"
          ? (previous.delay ?? 0)
          : animationEnd(previous);
    const delay = Math.min(
      3600,
      Math.round((offset + (item.delay ?? 0)) * 1000) / 1000,
    );
    return (previous = { ...item, cue, delay });
  });
}
