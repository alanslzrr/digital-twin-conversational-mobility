import { normalise, withoutLinks } from "./text";

type Unit =
  | "min"
  | "h"
  | "s"
  | "day"
  | "km"
  | "m"
  | "eur"
  | "%"
  | "°c"
  | "mm"
  | "m/s"
  | "µg"
  | "count";
/** An instant is an ISO timestamp with its zone, in minutes since the epoch. */
export type Figure = { text: string } & (
  | { kind: "instant"; at: number }
  | { kind: "time"; minutes: number }
  | { kind: "date"; day: number; month: number; year: number | null }
  | { kind: "label"; label: string }
  | { kind: "number"; readings: Reading[]; unit: Unit | null }
);
type Reading = { value: number; decimals: number };

const months = [
  ["enero", "january", "jan"],
  ["febrero", "february", "feb"],
  ["marzo", "march", "mar"],
  ["abril", "april", "apr"],
  ["mayo", "may"],
  ["junio", "june", "jun"],
  ["julio", "july", "jul"],
  ["agosto", "august", "aug"],
  ["septiembre", "setiembre", "september", "sep", "sept"],
  ["octubre", "october", "oct"],
  ["noviembre", "november", "nov"],
  ["diciembre", "december", "dec"],
];
const monthNames = months
  .flat()
  .sort((a, b) => b.length - a.length)
  .join("|");
const monthOf = (name: string) =>
  months.findIndex((names) => names.includes(name)) + 1;

const minuteOf = (instant: number) => Math.floor(instant / 60_000);

const units: [Unit, RegExp][] = [
  ["min", /^\s*(?:minutos?|minutes?|mins?)\b/],
  ["m/s", /^\s*m\/s\b/],
  ["h", /^\s*(?:horas?|hours?|h|hrs?)\b/],
  ["s", /^\s*(?:segundos?|seconds?|secs?|seg|s)\b/],
  ["day", /^\s*(?:dias?|days?)\b/],
  ["km", /^\s*(?:km|kilometros?|kilometers?|kilometres?)\b/],
  ["mm", /^\s*(?:mm|milimetros?|millimet(?:er|re)s?)\b/],
  ["m", /^\s*(?:m|metros?|meters?|metres?)\b/],
  ["eur", /^\s*(?:€|euros?\b|eur\b)/],
  ["%", /^\s*(?:%|por ciento\b|percent\b)/],
  ["°c", /^\s*(?:[°º] ?c\b|grados\b|degrees\b)/],
  ["µg", /^\s*[µμu]g/],
  [
    "count",
    /^\s*(?:bicis?|bicicletas?|bikes?|plazas?|spaces?|anclajes?|docks?|vehiculos?|vehicles?|veh\b|pasajeros?|passengers?)/,
  ],
];

/** Decimal comma, decimal point and thousands separators are ambiguous. */
function readingsOf(token: string): Reading[] {
  const grouped = /^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*(?:[.,]\d+)?$/.exec(
    token,
  );
  const plain = (text: string): Reading => {
    const [, decimals = ""] = text.split(".");
    return { value: Number(text), decimals: decimals.length };
  };
  const readings: Reading[] = [];
  if (grouped) {
    const separator = grouped[1] as string;
    const decimal = separator === "." ? "," : ".";
    readings.push(plain(token.replaceAll(separator, "").replace(decimal, ".")));
  }
  if (/^\d+(?:[.,]\d+)?$/.test(token))
    readings.push(plain(token.replace(",", ".")));
  return readings;
}

/**
 * Times, dates, line or road labels and quantities written with digits.
 * Numbers spelled as words are not extracted.
 */
export function extractFigures(input: string): Figure[] {
  const figures: Figure[] = [];
  // List markers are layout. They only exist before lines are joined.
  let text = withoutLinks(input)
    .replace(/^[\s>#*-]*\d{1,2}[.)]\s+/gm, " ")
    .replace(/[₀-₉]/g, (digit) => String(digit.charCodeAt(0) - 0x2080));
  text = normalise(text).replace(
    /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/g,
    " ",
  );
  const take = (
    pattern: RegExp,
    read: (match: RegExpExecArray) => Figure | null,
  ) => {
    let match = pattern.exec(text);
    const found: [number, number][] = [];
    while (match) {
      const figure = read(match);
      if (figure) {
        figures.push(figure);
        found.push([match.index, match.index + match[0].length]);
      }
      match = pattern.exec(text);
    }
    // Same length, so later patterns keep the positions.
    for (const [start, end] of found)
      text = text.slice(0, start) + " ".repeat(end - start) + text.slice(end);
  };
  const date = (
    text: string,
    day: number,
    month: number,
    year?: string,
  ): Figure | null =>
    month >= 1 && month <= 12 && day >= 1 && day <= 31
      ? {
          kind: "date",
          text: text.trim(),
          day,
          month,
          year: year ? Number(year.length === 2 ? `20${year}` : year) : null,
        }
      : null;

  // "08:59:38-48Z" is a range of seconds: both ends share the minute and zone.
  take(
    /\b(\d{4}-\d{2}-\d{2}t\d{2}:\d{2})(?::\d{2}(?:\.\d+)?(?:-\d{2}(?=z\b))?)?(z\b|[+-]\d{2}:\d{2})/g,
    (m) => {
      const at = Date.parse(`${m[1]}${m[2]}`.toUpperCase());
      return Number.isNaN(at)
        ? null
        : { kind: "instant", text: m[0], at: minuteOf(at) };
    },
  );
  // Without a zone it reads as a civil date followed by a local time.
  text = text.replace(/(\d{4}-\d{2}-\d{2})t(?=\d{2}:\d{2})/g, "$1 ");
  take(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) =>
    date(m[0], Number(m[3]), Number(m[2]), m[1]),
  );
  take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g, (m) =>
    date(m[0], Number(m[1]), Number(m[2]), m[3]),
  );
  // "Del 19 al 21 de diciembre" or "19-21 de diciembre": the first day shares
  // the month of the second. "De 31 a 90 minutos" is not a date.
  take(
    new RegExp(
      `\\b(\\d{1,2})(?= ?(?:-|al|a|to|y|and) ?\\d{1,2}(?: de| of)? (${monthNames})\\b)`,
      "g",
    ),
    (m) => date(m[0], Number(m[1]), monthOf(m[2] ?? "")),
  );
  take(
    new RegExp(
      `\\b(\\d{1,2})(?:st|nd|rd|th)?(?: de| of)? (${monthNames})\\b(?:(?:,| de| del)? (\\d{4}))?`,
      "g",
    ),
    (m) => date(m[0], Number(m[1]), monthOf(m[2] ?? ""), m[3]),
  );
  take(
    new RegExp(
      `\\b(${monthNames})\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4}))?`,
      "g",
    ),
    (m) => date(m[0], Number(m[2]), monthOf(m[1] ?? ""), m[3]),
  );
  take(
    /\b([01]?\d|2[0-3])(?::|h)([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?(?: ?([ap])\.? ?m\b\.?)?/g,
    (m) => {
      const hour = Number(m[1]);
      const shifted =
        m[3] === "p" && hour < 12
          ? hour + 12
          : m[3] === "a" && hour === 12
            ? 0
            : hour;
      return {
        kind: "time",
        text: m[0].trim(),
        minutes: shifted * 60 + Number(m[2]),
      };
    },
  );
  take(
    /\b(?:a las|las|at) ([01]?\d|2[0-3])(?: ?h\b| horas)?(?![\d.,:])/g,
    (m) => ({
      kind: "time",
      text: m[0],
      minutes: Number(m[1]) * 60,
    }),
  );
  take(/\b(?:pm2[.,]5|[a-z]{1,3}-?\d{1,4}[a-z]?)\b/g, (m) => ({
    kind: "label",
    text: m[0],
    label: m[0].replace("-", "").replace(",", "."),
  }));
  // A minus sign follows a space or a bracket; between digits it is a range.
  take(/(€ ?)?((?<=^|[\s([:])-(?=\d))?(\d+(?:[.,]\d+)*)/g, (m) => {
    const readings = readingsOf(m[3] ?? "").map((reading) =>
      m[2] ? { ...reading, value: -reading.value } : reading,
    );
    if (!readings.length) return null;
    const rest = text.slice(m.index + m[0].length);
    const unit = m[1]
      ? "eur"
      : (units.find(([, pattern]) => pattern.test(rest))?.[0] ?? null);
    return { kind: "number", text: m[0], readings, unit };
  });
  return figures;
}

const dateKey = (day: number, month: number) => `${day}/${month}`;
const civil = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid",
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
});
const madrid = (value: number) => {
  const part = Object.fromEntries(
    civil.formatToParts(value).map(({ type, value }) => [type, Number(value)]),
  ) as Record<"year" | "month" | "day" | "hour" | "minute", number>;
  return { ...part, minutes: part.hour * 60 + part.minute };
};

/** A GBFS station splits its capacity into bicycles and free docks. */
const capacityOf = ({ bikes, docks }: Record<string, unknown>) =>
  typeof bikes === "number" && typeof docks === "number"
    ? { capacity: bikes + docks }
    : {};

/** Everything that an answer may quote without inventing it. */
export class Evidence {
  private readonly numbers: number[] = [];
  private readonly converted = new Map<Unit, number[]>();
  private readonly policy: { unit: Unit; value: number }[] = [];
  private readonly instants = new Set<number>();
  private readonly localTimes = new Set<number>();
  private readonly utcTimes = new Set<number>();
  private readonly dates = new Set<string>();
  private readonly years = new Set<number>();
  private readonly labels = new Set<string>();
  /** Whole numbers of one record, to recognise "3/3" as a coverage. */
  private readonly records: number[][] = [];
  private largestList = 0;

  constructor(private readonly now: Date) {
    // Today, yesterday and tomorrow follow from the clock in the instructions.
    for (const days of [-1, 0, 1])
      this.addDate(now.getTime() + days * 86_400_000);
    this.localTimes.add(madrid(now.getTime()).minutes);
    this.utcTimes.add(now.getUTCHours() * 60 + now.getUTCMinutes());
  }

  private convert(unit: Unit, ...values: number[]) {
    this.converted.set(unit, [...(this.converted.get(unit) ?? []), ...values]);
  }
  private addDuration(seconds: number) {
    this.convert("s", seconds);
    this.convert("min", seconds / 60, Math.ceil(seconds / 60));
    this.convert("h", seconds / 3600);
    this.convert("day", seconds / 86_400);
  }
  private addDate(value: number) {
    const { day, month, year } = madrid(value);
    this.dates.add(dateKey(day, month));
    this.years.add(year);
  }
  private addInstant(value: number) {
    this.addDate(value);
    this.instants.add(minuteOf(value));
    const local = madrid(value).minutes;
    const utc = new Date(value);
    this.localTimes.add(local);
    this.utcTimes.add(utc.getUTCHours() * 60 + utc.getUTCMinutes());
    if (utc.getUTCSeconds() >= 30) this.localTimes.add((local + 1) % 1440);
    this.addDuration(Math.abs(value - this.now.getTime()) / 1000);
  }

  /** Free text the model received: the question or text inside a result. */
  addText(value: string) {
    for (const figure of extractFigures(value)) {
      if (figure.kind === "label") this.labels.add(figure.label);
      if (figure.kind === "time") this.localTimes.add(figure.minutes);
      if (figure.kind === "instant") this.addInstant(figure.at * 60_000);
      if (figure.kind === "date") {
        this.dates.add(dateKey(figure.day, figure.month));
        if (figure.year) this.years.add(figure.year);
      }
      if (figure.kind === "number")
        for (const { value } of figure.readings) {
          this.numbers.push(value);
          if (figure.unit === "h") this.addDuration(value * 3600);
          if (figure.unit === "min") this.addDuration(value * 60);
        }
    }
    return this;
  }
  /** Limits stated by the instructions count only with their own unit. */
  addPolicy(value: string) {
    for (const figure of extractFigures(value)) {
      if (figure.kind === "label") this.labels.add(figure.label);
      if (figure.kind === "number" && figure.unit)
        for (const reading of figure.readings)
          this.policy.push({ unit: figure.unit, value: reading.value });
    }
    return this;
  }
  /** A tool result with the unit conversions that field names declare. */
  addResult(value: unknown, key = ""): this {
    if (typeof value === "number") {
      this.numbers.push(value);
      if (/seconds$|^duration$|^walkTime$/i.test(key)) this.addDuration(value);
      if (/minutes?$/i.test(key)) this.addDuration(value * 60);
      if (/cents$/i.test(key)) this.convert("eur", value / 100);
      if (/^rateUnitsPerMinute$/.test(key)) this.convert("eur", value / 10_000);
      if (/meters$|^distance$/i.test(key)) this.convert("km", value / 1000);
    } else if (typeof value === "string") {
      if (/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})?$/.test(value))
        this.addInstant(Date.parse(value));
      else if (!/^https?:|^synthetic|^sha256/.test(value)) this.addText(value);
    } else if (Array.isArray(value)) {
      this.largestList = Math.max(this.largestList, value.length);
      for (const item of value) this.addResult(item, key);
      this.addSums(value);
    } else if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      this.records.push(
        Object.values(record).filter(
          (item): item is number =>
            typeof item === "number" && Number.isInteger(item),
        ),
      );
      for (const [name, item] of Object.entries({
        ...record,
        ...capacityOf(record),
      }))
        this.addResult(item, name);
    }
    return this;
  }
  /** Totals over one list, e.g. bicycles in the returned stations. */
  private addSums(list: unknown[]) {
    const totals = new Map<string, number>();
    for (const item of list)
      if (item && typeof item === "object")
        for (const [name, value] of Object.entries({
          ...item,
          ...capacityOf(item as Record<string, unknown>),
        }))
          if (typeof value === "number")
            totals.set(name, (totals.get(name) ?? 0) + value);
    this.numbers.push(...totals.values());
  }
  /** Two fields of one record: `{ total: 9, fresh: 9 }` supports "9/9". */
  private isFraction(text: string) {
    const [part, whole, rest] = text.split("/").map(Number);
    return (
      rest === undefined &&
      part !== undefined &&
      whole !== undefined &&
      part <= whole &&
      this.records.some(
        (values) =>
          values.indexOf(part) >= 0 &&
          values.lastIndexOf(whole) >= 0 &&
          values.indexOf(part) !== values.lastIndexOf(whole),
      )
    );
  }

  /** The time exists in a result, but in UTC. */
  isUtcTime(figure: Figure) {
    return figure.kind === "time" && this.utcTimes.has(figure.minutes);
  }

  supports(figure: Figure, answerMentionsUtc: boolean) {
    if (figure.kind === "label") return this.labels.has(figure.label);
    if (figure.kind === "instant") return this.instants.has(figure.at);
    if (figure.kind === "time")
      return (
        this.localTimes.has(figure.minutes) ||
        (answerMentionsUtc && this.isUtcTime(figure))
      );
    if (figure.kind === "date")
      return (
        (this.dates.has(dateKey(figure.day, figure.month)) &&
          (figure.year === null || this.years.has(figure.year))) ||
        this.isFraction(figure.text)
      );
    const { unit } = figure;
    return figure.readings.some(({ value, decimals }) => {
      const scale = 10 ** decimals;
      const equal = (source: number) =>
        Math.abs(Math.round(source * scale) / scale - value) < 1e-9 ||
        Math.abs(Math.trunc(source * scale) / scale - value) < 1e-9;
      return (
        this.numbers.some(equal) ||
        (unit !== null && (this.converted.get(unit) ?? []).some(equal)) ||
        this.policy.some(
          (entry) => entry.unit === unit && entry.value === value,
        ) ||
        (unit === null &&
          (this.years.has(value) ||
            (Number.isInteger(value) && value <= this.largestList)))
      );
    });
  }
}

/** Share of figures in the answer that the evidence contains or implies. */
export function checkFigures(answer: string, evidence: Evidence) {
  const utc = /\butc\b|\bgmt\b/i.test(answer);
  const figures = extractFigures(answer);
  const unsupported = figures.filter(
    (figure) => !evidence.supports(figure, utc),
  );
  return {
    total: figures.length,
    unsupported: unsupported.map((figure) => figure.text),
    /** Unsupported only because the answer omits that the time is UTC. */
    unlabelledUtc: unsupported.filter((figure) => evidence.isUtcTime(figure))
      .length,
  };
}
