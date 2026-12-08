export const SPEND_CATEGORIES = [
  { value: "ABANDONMENT", label: "Abandonment" },
  { value: "SITE_ASSESSMENT", label: "Site assessment" },
  { value: "REMEDIATION", label: "Remediation" },
  { value: "RECLAMATION", label: "Reclamation" },
] as const;

export type SpendCategoryValue = (typeof SPEND_CATEGORIES)[number]["value"];

export const MAX_SPEND_CENTS = 10_000_000_000n; // $100 million per entry
export const FIRST_SPEND_YEAR = 2020;

export function categoryLabel(v: string) {
  return SPEND_CATEGORIES.find((c) => c.value === v)?.label ?? v;
}

// The AER reports closure spend by calendar year; the current year and the
// previous few are the only ones a licensee is still reporting or correcting.
// Today's date in Alberta as YYYY-MM-DD, so the year doesn't roll over at 5pm on Dec 31.
export function albertaToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Edmonton",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function spendYears(now = new Date()) {
  const current = Number(albertaToday(now).slice(0, 4));
  const years: number[] = [];
  for (let y = current; y >= Math.max(FIRST_SPEND_YEAR, current - 5); y--) years.push(y);
  return years;
}

export const centsToDollars = (c: bigint) => Number(c) / 100;
export const fmtMoney = (dollars: number) =>
  `$${dollars.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
