import { describe, expect, it } from "vitest";
import {
  clarifyPatterns,
  declinePatterns,
  disclosurePatterns,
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
