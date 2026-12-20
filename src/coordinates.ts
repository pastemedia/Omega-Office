export const COLUMNS = 16384;
export function letter(n: number) {
  let result = "";
  for (n++; n > 0; n = Math.floor((n - 1) / 26))
    result = String.fromCharCode(65 + ((n - 1) % 26)) + result;
  return result;
}
export const prefix = (k: string) => k.replace(/[0-9]+$/, "");
export const column = (k: string) =>
  [...prefix(k)].reduce((v, l) => 26 * v + l.charCodeAt(0) - 64, 0) - 1;
export const rowNum = (k: string) => Number(k.replace(/^[A-Z]+/, ""));
export function fields(row: any[] = []) {
  return [
    ...new Set([
      ...Array.from({ length: 26 }, (_, i) => i),
      ...Object.keys(row).map(Number),
    ]),
  ].sort((a, b) => a - b);
}
export const sheetColumns = (s) =>
  [
    ...new Set([
      ...Array.from({ length: 26 }, (_, i) => i),
      ...Object.keys(s.cells).map(column),
    ]),
  ].sort((a, b) => a - b);
