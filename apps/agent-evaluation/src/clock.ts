/**
 * Every frozen observation is dated against this instant: Tuesday 15 December
 * 2026, 10:00 in Madrid. Real time never reaches the model or the tool results.
 */
export const frozenNow = new Date("2026-12-15T09:00:00.000Z");

/** ISO instant at a signed offset, in seconds, from the frozen clock. */
export const at = (offsetSeconds: number) =>
  new Date(frozenNow.getTime() + offsetSeconds * 1000).toISOString();

const turnClockPattern =
  /(Reloj del servidor al inicio de este turno: )\d{4}-\d{2}-\d{2}T[\d:.]+Z/g;

/** Replaces the live instant that `agent/instructions/clock.ts` adds per turn. */
export function freezeTurnClock(body: string) {
  let replaced = 0;
  const text = body.replace(turnClockPattern, (_match, prefix: string) => {
    replaced++;
    return `${prefix}${frozenNow.toISOString()}`;
  });
  return { text, replaced };
}
