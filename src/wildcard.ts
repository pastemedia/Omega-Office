// Match Excel wildcards without compiling user-provided regular expressions.
export function wildcard(pattern: string, spend: () => void) {
  const tokens = Array.from(pattern.matchAll(/~[~?*]|[\s\S]/gu), (m) => m[0]);
  return (value: string) => {
    const text = Array.from(value);
    let i = 0,
      j = 0,
      star = -1,
      retry = 0;
    while (i < text.length) {
      spend();
      const t = tokens[j];
      if (t === "*") {
        star = j++;
        retry = i;
      } else if (t === "?" || t === text[i] || t === "~" + text[i]) {
        i++;
        j++;
      } else if (star >= 0) {
        j = star + 1;
        i = ++retry;
      } else return false;
    }
    while (tokens[j] === "*") {
      spend();
      j++;
    }
    return j === tokens.length;
  };
}
