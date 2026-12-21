// English punctuation for VALUE. Always parse dates in UTC so a workbook
// calculates identically across time zones. Serial 60 is Excel's leap day.
export function valueText(raw: string): number | undefined {
  let t = raw.trim();
  if (!t) return;
  const date = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](.+))?$/.exec(t);
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (.+))?$/.exec(t);
  let serial = 0;
  if (date || slash) {
    const [, year, month, day, time] = date ?? [
      "",
      slash[3],
      slash[1],
      slash[2],
      slash[4],
    ];
    const y = +year,
      m = +month,
      d = +day;
    if (y < 1900) return;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (y === 1900 && m === 2 && d === 29) serial = 60;
    else {
      if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return;
      serial = (dt.getTime() - Date.UTC(1899, 11, 31)) / 86400000;
      if (serial >= 60) serial++;
    }
    if (!time) return serial;
    t = time;
  }
  if (t.includes(":") || serial) {
    const clock = /^(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?\s*(am|pm)?$/i.exec(
      t,
    );
    if (!clock) return;
    let hour = +clock[1];
    const minute = +clock[2],
      second = Number(clock[3] ?? 0);
    if (minute >= 60 || second >= 60 || hour >= 24) return;
    if (clock[4]) {
      if (hour < 1 || hour > 12) return;
      hour = (hour % 12) + (clock[4].toUpperCase() === "PM" ? 12 : 0);
    }
    return serial + (hour * 3600 + minute * 60 + second) / 86400;
  }
  const accounting = t.startsWith("(") && t.endsWith(")");
  if (accounting) t = t.slice(1, -1).trim();
  const match =
    /^([+-]?)([$€£₹]?)\s*([+-]?)((?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d+)(?:\.\d*)?|\.\d+)([Ee][+-]?\d+)?\s*(%?)$/.exec(
      t,
    );
  if (
    !match ||
    (match[1] && match[3]) ||
    (accounting && (match[1] || match[3]))
  )
    return;
  const sign = accounting || match[1] === "-" || match[3] === "-" ? -1 : 1;
  const v = Number(match[4].replaceAll(",", "") + (match[5] ?? ""));
  if (Number.isFinite(v)) return (sign * v) / (match[6] ? 100 : 1);
}
