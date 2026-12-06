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
export function spendYears(now = new Date()) {
  const current = now.getUTCFullYear();
  const years: number[] = [];
  for (let y = current; y >= Math.max(FIRST_SPEND_YEAR, current - 5); y--) years.push(y);
  return years;
}

export const centsToDollars = (c: bigint) => Number(c) / 100;
export const fmtMoney = (dollars: number) =>
  `$${dollars.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
