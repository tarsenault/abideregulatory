export const REPORT_TZ = "America/Edmonton";
const PERIOD_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isPeriod(value: string) {
  return PERIOD_RE.test(value);
}

function parts(period: string) {
  return { y: Number(period.slice(0, 4)), m: Number(period.slice(5, 7)) };
}

const fmt = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

export function currentPeriod(now = new Date()) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: REPORT_TZ, year: "numeric", month: "2-digit" }).formatToParts(now);
  return fmt(Number(p.find((x) => x.type === "year")!.value), Number(p.find((x) => x.type === "month")!.value));
}

export function shiftPeriod(period: string, months: number) {
  const { y, m } = parts(period);
  const idx = y * 12 + (m - 1) + months;
  return fmt(Math.floor(idx / 12), (idx % 12) + 1);
}

export const previousPeriod = (now = new Date()) => shiftPeriod(currentPeriod(now), -1);

// Month boundaries in UTC; close enough for counting uploads within a month.
export function periodRange(period: string) {
  const { y, m } = parts(period);
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1)) };
}

export function periodLabel(period: string) {
  const { y, m } = parts(period);
  return new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 15)),
  );
}
