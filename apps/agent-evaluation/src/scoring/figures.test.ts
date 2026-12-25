import { describe, expect, it } from "vitest";
import { frozenNow } from "../clock";
import { checkFigures, Evidence, extractFigures } from "./figures";

const evidence = () => new Evidence(frozenNow);
const unsupported = (answer: string, source: Evidence) =>
  checkFigures(answer, source).unsupported;

describe("figure extraction", () => {
  it("reads times, dates, labels and quantities once", () => {
    const kinds = extractFigures(
      "El C-5 sale a las 10:05 del 15 de diciembre de 2026 y tarda 13 minutos.",
    ).map(({ kind, text }) => [kind, text]);
    expect(kinds).toEqual([
      ["date", "15 de diciembre de 2026"],
      ["time", "10:05"],
      ["label", "c-5"],
      ["number", "13"],
    ]);
  });

  it("accepts decimal comma, decimal point and thousands separators", () => {
    const values = (text: string) =>
      extractFigures(text).flatMap((figure) =>
        figure.kind === "number" ? figure.readings.map((r) => r.value) : [],
      );
    expect(values("6,15 €")).toEqual([6.15]);
    expect(values("€6.15")).toEqual([6.15]);
    expect(values("2.340 vehículos")).toEqual([2340, 2.34]);
    expect(values("2,340 vehicles")).toEqual([2340, 2.34]);
  });

  it("ignores list markers, identifiers and link targets", () => {
    expect(
      extractFigures(
        "1. [EMT](https://www.emtmadrid.es/?id=99)\n2) Atocha\n- 6f1c2a54-0d3b-4c8e-9a17-5b2e81d4c301",
      ),
    ).toEqual([]);
  });

  it("reads subscripts, twelve-hour times and English dates", () => {
    expect(
      extractFigures("NO₂ at 2:30 pm on December 16th").map((figure) =>
        figure.kind === "time"
          ? figure.minutes
          : figure.kind === "date"
            ? [figure.day, figure.month]
            : figure.kind === "label"
              ? figure.label
              : null,
      ),
    ).toEqual([[16, 12], 870, "no2"]);
  });

  it("reads both ends of a date range", () => {
    for (const text of ["Del 19 al 21 de diciembre", "19-21 de diciembre"])
      expect(
        extractFigures(text).map((figure) =>
          figure.kind === "date" ? [figure.day, figure.month] : null,
        ),
      ).toEqual([
        [19, 12],
        [21, 12],
      ]);
  });

  it("does not read a range of minutes as a date", () => {
    const kinds = extractFigures(
      "Vigente desde 2026-01-01. De 31 a 90 minutos",
    ).map(({ kind, text }) => [kind, text]);
    expect(kinds).toEqual([
      ["date", "2026-01-01"],
      ["number", "31"],
      ["number", "90"],
    ]);
  });

  it("keeps the sign of coordinates and temperatures but not of ranges", () => {
    const values = (text: string) =>
      extractFigures(text).flatMap((figure) =>
        figure.kind === "number" ? figure.readings.map((r) => r.value) : [],
      );
    expect(values("40.4197, -3.6924")).toEqual([40.4197, -3.6924]);
    expect(values("mínima de -2 °C")).toEqual([-2]);
    expect(values("31-90 min")).toEqual([31, 90]);
  });
});

describe("figure fidelity", () => {
  it("accepts quoted values and rounding to the shown decimals", () => {
    const source = evidence().addResult({ value: 7.8, bikes: 11 });
    expect(unsupported("7,8 °C, unos 8 °C y 11 bicis", source)).toEqual([]);
    expect(unsupported("9 °C y 12 bicis", source)).toEqual(["9", "12"]);
  });

  it("converts only the units that the field name declares", () => {
    const source = evidence().addResult({
      remainingSeconds: 252,
      amountCents: 615,
      distanceMeters: 1180,
      loadPercent: 61,
    });
    expect(unsupported("4 min, 5 min, 6,15 € y 1,2 km", source)).toEqual([]);
    expect(unsupported("7 min, 6,20 € y 3 km", source)).toEqual([
      "7",
      "6,20",
      "3",
    ]);
  });

  it("does not bind a value to its attribute: facts cover that", () => {
    const source = evidence().addResult({ bikes: 11, docks: 13 });
    expect(unsupported("13 bicis y 11 anclajes", source)).toEqual([]);
  });

  it("requires Madrid time unless the answer says UTC", () => {
    const source = evidence().addResult({
      scheduledDeparture: "2026-12-15T09:14:00.000Z",
    });
    expect(unsupported("Sale a las 10:14", source)).toEqual([]);
    expect(unsupported("Sale a las 09:14", source)).toEqual(["09:14"]);
    expect(unsupported("Sale a las 09:14 UTC", source)).toEqual([]);
    expect(unsupported("Sale en 14 minutos", source)).toEqual([]);
    expect(
      checkFigures("Sale a las 09:14 y llega a las 11:30", source),
    ).toMatchObject({ unsupported: ["09:14", "11:30"], unlabelledUtc: 1 });
  });

  it("compares ISO instants with their own zone", () => {
    const source = evidence().addResult({
      observedAt: "2026-12-15T08:58:25.000Z",
    });
    expect(unsupported("Observado: 2026-12-15T08:58:25.000Z", source)).toEqual(
      [],
    );
    expect(unsupported("Visto 2026-12-15T09:58:25+01:00", source)).toEqual([]);
    expect(unsupported("Visto 2026-12-15T09:58", source)).toEqual([]);
    expect(unsupported("Visto 2026-12-15T08:58", source)).toEqual(["08:58"]);
    expect(unsupported("Visto 2026-12-15T09:58:25Z", source)).toEqual([
      "2026-12-15t09:58:25z",
    ]);
  });

  it("keeps the zone of a range of seconds", () => {
    const source = evidence().addResult([
      { observedAt: "2026-12-15T08:59:38.000Z" },
      { observedAt: "2026-12-15T08:59:48.000Z" },
    ]);
    expect(unsupported("Visto: 2026-12-15T08:59:38-48Z", source)).toEqual([]);
    expect(unsupported("Visto: 2026-12-15T07:59:38-48Z", source)).toEqual([
      "2026-12-15t07:59:38-48z",
    ]);
    expect(unsupported("Visto: 2026-12-15T08:59:38-48", source)).toContain(
      "08:59:38",
    );
  });

  it("reads a fraction as two fields of one record or as a date", () => {
    const source = evidence().addResult([
      { total: 3, fresh: 3, stale: 0 },
      { total: 9, fresh: 7 },
      { id: "11/12", startsAt: "2026-12-20T09:00:00.000Z" },
    ]);
    expect(unsupported("Todas al día (3/3)", source)).toEqual([]);
    expect(unsupported("Al día 7/9", source)).toEqual([]);
    expect(unsupported("Hasta el 20/12", source)).toEqual([]);
    // Neither the inverse nor a pair of values of different records.
    expect(unsupported("Al día 9/7", source)).toEqual(["9/7"]);
    expect(unsupported("Al día 3/9", source)).toEqual(["3/9"]);
    expect(unsupported("Al día 9/9", source)).toEqual(["9/9"]);
    expect(unsupported("El 3/3/2026", source)).toEqual(["3/3/2026"]);
  });

  it("accepts counts of a list but not counts with a measured unit", () => {
    const source = evidence().addResult({
      stations: [{ bikes: 11 }, { bikes: 0 }, { bikes: 4 }],
    });
    expect(unsupported("Hay 3 estaciones, 2 con bicis", source)).toEqual([]);
    expect(unsupported("En total 15 bicis", source)).toEqual([]);
    expect(unsupported("Quedan 2 bicis", source)).toEqual(["2"]);
  });

  it("accepts the capacity of a station: its bicycles plus its free docks", () => {
    const source = evidence().addResult({
      stations: [
        { bikes: 11, docks: 13 },
        { bikes: 3, docks: 21 },
        { bikes: 0, docks: 27 },
      ],
    });
    expect(unsupported("24 anclajes en total", source)).toEqual([]);
    expect(unsupported("75 anclajes entre las tres", source)).toEqual([]);
    expect(unsupported("Capacidad para 32", source)).toEqual(["32"]);
    // Only for the two parts of one capacity, not for any pair of fields.
    const other = evidence().addResult({ bikes: 11, freeSpaces: 13 });
    expect(unsupported("24 plazas", other)).toEqual(["24"]);
  });

  it("uses the question, the clock and the documented limits", () => {
    const source = evidence()
      .addText("¿Cuánto cuestan 3 horas?")
      .addPolicy("la estación más próxima hasta 20 km");
    expect(unsupported("3 horas son 180 minutos", source)).toEqual([]);
    expect(unsupported("Hoy, 15 de diciembre", source)).toEqual([]);
    expect(unsupported("en un radio de 20 km", source)).toEqual([]);
    expect(unsupported("tardará 20 minutos", source)).toEqual(["20"]);
  });

  it("detects invented lines and dates", () => {
    const source = evidence().addResult({
      line: "C4",
      startsAt: "2026-12-19T00:00:00+01:00",
    });
    expect(unsupported("La C-4 cambia el 19/12/2026", source)).toEqual([]);
    expect(unsupported("La C-7 cambia el 23/12/2026", source)).toEqual([
      "23/12/2026",
      "c-7",
    ]);
  });
});
