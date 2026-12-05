// Demo-tenant seed. Called once when a stub-login tenant has zero wells.
//
// IMPORTANT: this seeds OPERATOR-ENTERED well records only. It never populates
// aerOfficialLiabilityCents or aerDerivedLiabilityCents, because inventing
// AER-published figures would violate the project's data-integrity rule.
// matchConfidence stays NO_MATCH until a real AER reconciliation runs.

import type { PrismaClient } from "@prisma/client";

type DemoWell = {
  licenceNumber: string;
  uwi: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED" | "ABANDONED";
  inactiveYearsAgo: number | null;
  operatorAssumptionDollars: number | null;
};

const DEMO_WELLS: DemoWell[] = [
  { licenceNumber: "0123456", uwi: "100/01-02-034-05W4/0",  status: "ACTIVE",    inactiveYearsAgo: null, operatorAssumptionDollars: null },
  { licenceNumber: "0234567", uwi: "100/03-14-036-08W4/0",  status: "ACTIVE",    inactiveYearsAgo: null, operatorAssumptionDollars: null },
  { licenceNumber: "0345678", uwi: "100/07-22-038-11W4/0",  status: "INACTIVE",  inactiveYearsAgo: 3,    operatorAssumptionDollars: 85000 },
  { licenceNumber: "0456789", uwi: "100/09-05-041-14W4/0",  status: "INACTIVE",  inactiveYearsAgo: 7,    operatorAssumptionDollars: 112000 },
  { licenceNumber: "0567890", uwi: "100/11-18-043-16W4/0",  status: "INACTIVE",  inactiveYearsAgo: 11,   operatorAssumptionDollars: 148000 },
  { licenceNumber: "0678901", uwi: "100/16-29-045-19W4/0",  status: "SUSPENDED", inactiveYearsAgo: 2,    operatorAssumptionDollars: 92000 },
  { licenceNumber: "0789012", uwi: "100/04-33-047-22W4/0",  status: "INACTIVE",  inactiveYearsAgo: 15,   operatorAssumptionDollars: 167000 },
  { licenceNumber: "0890123", uwi: "100/06-08-049-24W4/0",  status: "ABANDONED", inactiveYearsAgo: 22,   operatorAssumptionDollars: null },
  { licenceNumber: "0901234", uwi: "100/13-11-051-01W5/0",  status: "ACTIVE",    inactiveYearsAgo: null, operatorAssumptionDollars: null },
  { licenceNumber: "1012345", uwi: "100/15-23-053-03W5/0",  status: "INACTIVE",  inactiveYearsAgo: 5,    operatorAssumptionDollars: 101000 },
  { licenceNumber: "1123456", uwi: "100/02-26-055-06W5/0",  status: "INACTIVE",  inactiveYearsAgo: 9,    operatorAssumptionDollars: 134000 },
  { licenceNumber: "1234567", uwi: "100/08-01-058-09W5/0",  status: "SUSPENDED", inactiveYearsAgo: 1,    operatorAssumptionDollars: 78000 },
];

export async function seedDemoWells(client: PrismaClient, tenantId: string): Promise<number> {
  const now = new Date();
  const rows = DEMO_WELLS.map((w) => ({
    tenantId,
    licenceNumber: w.licenceNumber,
    uwi: w.uwi,
    status: w.status,
    matchConfidence: "NO_MATCH" as const,
    inactiveSince:
      w.inactiveYearsAgo === null
        ? null
        : new Date(now.getFullYear() - w.inactiveYearsAgo, 0, 1),
    operatorAssumptionCents:
      w.operatorAssumptionDollars === null
        ? null
        : BigInt(w.operatorAssumptionDollars * 100),
  }));

  const result = await client.well.createMany({
    data: rows,
    skipDuplicates: true,
  });
  return result.count;
}
