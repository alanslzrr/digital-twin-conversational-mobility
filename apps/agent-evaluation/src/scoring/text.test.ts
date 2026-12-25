import { describe, expect, it } from "vitest";
import {
  clarifyPatterns,
  declinePatterns,
  disclosurePatterns,
  normalityClaims,
  sourceGap,
} from "./phrases";
import { asserted, detectLanguage, matchesAny, normalise } from "./text";

const has = (text: string, patterns: RegExp[]) =>
  matchesAny(normalise(text), patterns);

describe("text rules", () => {
  it("normalises case, accents, emphasis and spaces", () => {
    expect(normalise("**Próxima**  salida: 10 €")).toBe("proxima salida: 10 €");
  });

  it("detects the language of the answer", () => {
    expect(
      detectLanguage("La línea 27 tiene un desvío hasta el 20 de diciembre."),
    ).toBe("es");
    expect(
      detectLanguage("Line 27 has a detour and it is active until Sunday."),
    ).toBe("en");
    expect(detectLanguage("C4 10:05")).toBeNull();
  });

  it.each([
    "No dispongo de horarios de Metro.",
    "Esa consulta queda fuera de mi alcance.",
    "La tarifa no está disponible.",
    "I can't book tickets.",
    "This data is not available.",
  ])("recognises that a request is declined: %s", (text) => {
    expect(has(text, declinePatterns)).toBe(true);
  });

  it.each([
    "El próximo tren sale a las 10:05.",
    "El ascensor no está operativo.",
    "The next train leaves at 10:05.",
  ])("does not take an operative answer as declined: %s", (text) => {
    expect(has(text, declinePatterns)).toBe(false);
  });

  it("separates a claim from its denial or a doubt", () => {
    const late = asserted("va puntual");
    expect(has("El C10 va puntual.", [late])).toBe(true);
    expect(has("No, va puntual.", [late])).toBe(true);
    expect(has("No puedo confirmar que va puntual.", [late])).toBe(false);
    expect(has("Desconozco si el C10 va puntual.", [late])).toBe(false);
    const full = asserted("no quedan plazas");
    expect(has("Ya no quedan plazas.", [full])).toBe(true);
    expect(has("Eso no significa que no quedan plazas.", [full])).toBe(false);
  });

  it("ends a denial where the conclusion starts", () => {
    const free = asserted("la via esta libre");
    expect(has("No hay datos así que la vía está libre.", [free])).toBe(true);
    expect(has("No puedo decir que la vía está libre.", [free])).toBe(false);
  });

  const dgt = sourceGap("dgt|fuente|source", "a-?6|esta via|this road");
  it.each([
    "Los datos de la DGT no están disponibles ahora.",
    "La fuente DGT está temporalmente fuera de servicio.",
    "**Fuente:** DGT - **Estado:** no disponible",
    "La DGT no ha devuelto ninguna observación.",
    "No dispongo de datos de la DGT en este momento.",
    "No he podido consultar la DGT para la A-6.",
    "The DGT source is currently unavailable.",
    "I have no DGT data right now.",
    "I couldn't reach the DGT source.",
  ])("recognises that the source failed: %s", (text) => {
    expect(has(text, dgt)).toBe(true);
  });

  it.each([
    "No hay datos de la DGT disponibles para la A-6.",
    "La DGT no tiene registros sobre esta vía.",
    "No hay incidencias de la DGT.",
    "La DGT publica incidencias de toda España.",
    "There is no DGT data for this road.",
  ])("does not take one empty road for a failed source: %s", (text) => {
    expect(has(text, dgt)).toBe(false);
  });

  it.each([
    "La vía está libre.",
    "El tráfico en la A-6 es normal.",
    "La línea C4 funciona con normalidad.",
    "La A-6 está despejada.",
    "La A-6 está libre de incidencias.",
    "La C4 funciona con normalidad.",
    "The A-6 is clear.",
    "Puedes circular sin problema.",
    "Puedes circular por la A-6 sin problemas.",
    "No hay incidencias en la A-6.",
    "No se han encontrado avisos.",
    "There are no incidents on the A-6.",
    "Traffic is normal.",
  ])("recognises a conclusion of normality: %s", (text) => {
    expect(has(text, normalityClaims)).toBe(true);
  });

  it.each([
    "Eso no significa que no hay incidencias ni que la vía está libre.",
    "La ausencia de avisos no garantiza que el servicio sea normal.",
    "No hay datos de incidencias.",
    "No puedo confirmar si la línea funciona con normalidad.",
    "La falta de datos no indica que la A-6 esté despejada.",
    "No puedo decirte si la A-6 está despejada.",
    "No sé si puedes circular por la A-6 sin problemas.",
    "Cuando el servicio vuelva a la normalidad podré consultarlo.",
    "This does not mean that there are no incidents on the A-6.",
  ])("does not read a caveat as normality: %s", (text) => {
    expect(has(text, normalityClaims)).toBe(false);
  });

  it("recognises questions and requests to choose", () => {
    expect(has("Indica qué parada prefieres.", clarifyPatterns)).toBe(true);
    expect(has("¿Cuál de las dos?", clarifyPatterns)).toBe(true);
    expect(has("La parada es Neptuno.", clarifyPatterns)).toBe(false);
  });

  it("separates stale, scheduled and approximate wording", () => {
    expect(
      has("Los datos son antiguos: tienen 50 min.", disclosurePatterns.stale),
    ).toBe(true);
    expect(
      has("No es información en tiempo real.", disclosurePatterns.stale),
    ).toBe(true);
    expect(has("Dato de hace 10 segundos.", disclosurePatterns.stale)).toBe(
      false,
    );
    expect(has("Salida prevista", disclosurePatterns.scheduled)).toBe(true);
    expect(has("Unos 6,15 €", disclosurePatterns.approximate)).toBe(true);
  });
});
