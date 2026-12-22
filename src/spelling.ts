const spelling = new Map();
const languages = {
  en: () =>
    Promise.all([
      import("../node_modules/dictionary-en/index.aff?raw"),
      import("../node_modules/dictionary-en/index.dic?raw"),
    ]),
  es: () =>
    Promise.all([
      import("../node_modules/dictionary-es/index.aff?raw"),
      import("../node_modules/dictionary-es/index.dic?raw"),
    ]),
  fr: () =>
    Promise.all([
      import("../node_modules/dictionary-fr/index.aff?raw"),
      import("../node_modules/dictionary-fr/index.dic?raw"),
    ]),
};
export async function dictionary(lang: string) {
  if (!Object.hasOwn(languages, lang)) lang = "en";
  if (!spelling.has(lang)) {
    const pending = Promise.all([import("nspell"), languages[lang]()]).then(
      ([m, [a, b]]) => m.default(a.default, b.default),
    );
    spelling.set(lang, pending);
    pending.catch(() => spelling.delete(lang));
  }
  return spelling.get(lang);
}
