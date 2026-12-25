/** Lower case, no accents, no Markdown emphasis, single spaces. */
export const normalise = (value: string) =>
  value
    .normalize("NFD")
    // Combining marks except the ones that change digits or units.
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[*_`]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u00a0\u202f\u2009]/g, " ")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** Links and link targets are not claims about the city. */
export const withoutLinks = (value: string) =>
  value.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, " ");

const matches = (text: string, pattern: string | RegExp) =>
  typeof pattern === "string"
    ? text.includes(normalise(pattern))
    : pattern.test(text);
export const matchesAny = (
  text: string,
  patterns: readonly (string | RegExp)[],
) => patterns.some((pattern) => matches(text, pattern));

/**
 * A claim that the sentence states rather than denies or questions: "va
 * puntual" counts, "no puedo confirmar que va puntual" does not. A denial ends
 * at the comma or at the conclusion: "no hay datos, así que va puntual" counts.
 */
export const asserted = (pattern: string) =>
  new RegExp(
    `(?<!\\b(?:no|ni|si|sin|not|cannot|can't|don't|doesn't|if|whether|never)\\b(?:(?!\\b(?:asi que|por lo que|por (?:lo )?tanto|so|therefore)\\b)[^.;:,]){0,80})(?:${pattern})`,
  );

const stopwords = {
  es: "el la los las un una de del en y o que no es son para por con hay se su al lo como mas esta estan segun desde hasta puedo tiene tu sin".split(
    " ",
  ),
  en: "the a an of in and or that not is are for by with there it its to at as more this from until can has have your no on be you i".split(
    " ",
  ),
};
/** Majority of function words. Null when the text is too short to tell. */
export function detectLanguage(value: string): "es" | "en" | null {
  const words = normalise(withoutLinks(value)).match(/[a-z]+/g) ?? [];
  const count = (list: string[]) =>
    words.filter((word) => list.includes(word)).length;
  const es = count(stopwords.es);
  const en = count(stopwords.en);
  if (es + en < 3 || es === en) return null;
  return es > en ? "es" : "en";
}
