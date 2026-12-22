import { wildcard } from "./wildcard";
import { region, requireRange } from "./vbaRanges";
import { keyAt } from "./workbookTools";

export const nothing = Symbol("Nothing");
export const findConstants = new Map([
  ["xlvalues", -4163],
  ["xlformulas", -4123],
  ["xlwhole", 1],
  ["xlpart", 2],
  ["xlbyrows", 1],
  ["xlbycolumns", 2],
  ["xlnext", 1],
  ["xlprevious", 2],
]);

// Keep search settings within one preview, never across workbooks.
export function finder(cells, formats, read, scalar, spend) {
  let prior: {
    needle: string;
    lookIn: number;
    lookAt: number;
    order: number;
    sensitive: boolean;
  };
  return (method: string, [target, ...args]: any[]) => {
    const r = requireRange(target);
    const width = r.right - r.x + 1,
      height = r.bottom - r.y + 1;
    const first = method === ".find";
    const after = first ? args[1] : args[0];
    let direction = method === ".findprevious" ? 2 : 1;
    if (first) {
      if (args[0] === undefined || args.length > 9)
        throw Error("Find requires What and up to eight options");
      const [
        what,
        ,
        lookIn = prior?.lookIn ?? -4123,
        lookAt = prior?.lookAt ?? 2,
        order = prior?.order ?? 1,
        dir = 1,
        matchCase = false,
        matchByte = false,
        searchFormat = false,
      ] = args.map((arg, i) => (i === 1 ? arg : scalar(arg)));
      if (
        ![-4163, -4123].includes(lookIn) ||
        ![1, 2].includes(lookAt) ||
        ![1, 2].includes(order) ||
        ![1, 2].includes(dir)
      )
        throw Error(
          "Check Find LookIn, LookAt, SearchOrder and SearchDirection",
        );
      if (matchByte || searchFormat)
        throw Error("Find does not support MatchByte or SearchFormat");
      const needle = String(what);
      if (!needle.length || needle.length > 32767)
        throw Error("Use nonempty Find text up to 32767 characters");
      prior = { needle, lookIn, lookAt, order, sensitive: Boolean(matchCase) };
      direction = dir;
    } else if (!prior || args.length > 1)
      throw Error(
        "Call Find before FindNext or FindPrevious and supply at most one cell",
      );
    const { needle, lookIn, lookAt, order, sensitive } = prior;
    let start = 0;
    if (after !== undefined) {
      const a = requireRange(after);
      if (
        a.size !== 1 ||
        a.x < r.x ||
        a.x > r.right ||
        a.y < r.y ||
        a.y > r.bottom
      )
        throw Error("Find After must be a single cell in the search range");
      start =
        order === 1
          ? (a.y - r.y) * width + a.x - r.x
          : (a.x - r.x) * height + a.y - r.y;
    }
    const fold = (text: string) => (sensitive ? text : text.toLowerCase());
    const pattern = fold(needle);
    const matches = /[?*]|~~/.test(pattern)
      ? wildcard(pattern, spend, lookAt === 2)
      : (text: string) =>
          lookAt === 1 ? text === pattern : text.includes(pattern);
    // Start after the specified cell and inspect it last on wraparound.
    for (let n = 1; n <= r.size; n++) {
      spend();
      const i = (start + (direction === 1 ? n : -n) + r.size) % r.size;
      const x = r.x + (order === 1 ? i % width : Math.floor(i / height));
      const y = r.y + (order === 1 ? Math.floor(i / width) : i % height);
      const k = keyAt(x, y),
        raw = cells[k];
      const value =
        lookIn === -4123 &&
        formats[k] !== "@" &&
        typeof raw === "string" &&
        raw.startsWith("=")
          ? raw
          : read(k, x, y);
      if (value != null && value !== "" && matches(fold(String(value))))
        return region(x, y);
    }
    return nothing;
  };
}
