// The columns customers fill in. Header matching ignores case, spaces and
// punctuation, and accepts common alternatives.

export type FieldKey =
  | "licence"
  | "uwi"
  | "status"
  | "inactiveSince"
  | "operatorEstimate"
  | "surfaceLat"
  | "surfaceLon"
  | "notes";

export const TEMPLATE_COLUMNS: {
  key: FieldKey;
  header: string;
  required: boolean;
  help: string;
  example: string;
  aliases: string[];
}[] = [
  {
    key: "licence",
    header: "Licence number",
    required: true,
    help: "AER well licence number. Leading zeros optional.",
    example: "0412345",
    aliases: ["licence", "license", "licencenumber", "licensenumber", "licenceno", "licenseno", "wellicence", "welllicence", "welllicense"],
  },
  {
    key: "uwi",
    header: "UWI",
    required: false,
    help: "Unique Well Identifier, e.g. 100/06-12-045-12W5/00. Strongly recommended.",
    example: "100/06-12-045-12W5/00",
    aliases: ["uwi", "uniquewellidentifier", "wellid", "wellidentifier"],
  },
  {
    key: "status",
    header: "Status",
    required: false,
    help: "Active, Inactive, Suspended, Abandoned or Reclaimed.",
    example: "Inactive",
    aliases: ["status", "wellstatus", "currentstatus"],
  },
  {
    key: "inactiveSince",
    header: "Inactive since",
    required: false,
    help: "Date the well stopped producing or injecting, YYYY-MM-DD.",
    example: "2019-03-01",
    aliases: ["inactivesince", "inactivedate", "lastproduction", "lastproductiondate", "shutindate"],
  },
  {
    key: "operatorEstimate",
    header: "Your closure cost estimate (CAD)",
    required: false,
    help: "Your own estimate to abandon and reclaim this well, in dollars.",
    example: "185000",
    aliases: ["yourclosurecostestimatecad", "closurecostestimate", "costestimate", "operatorestimate", "estimate", "closurecost", "abandonmentcost"],
  },
  {
    key: "surfaceLat",
    header: "Surface latitude",
    required: false,
    help: "Decimal degrees, e.g. 53.5461.",
    example: "53.5461",
    aliases: ["surfacelatitude", "latitude", "lat", "surfacelat"],
  },
  {
    key: "surfaceLon",
    header: "Surface longitude",
    required: false,
    help: "Decimal degrees, negative for west, e.g. -113.4938.",
    example: "-113.4938",
    aliases: ["surfacelongitude", "longitude", "lon", "long", "surfacelon"],
  },
  {
    key: "notes",
    header: "Notes",
    required: false,
    help: "Anything else. Kept with the well, not matched.",
    example: "",
    aliases: ["notes", "note", "comments", "comment"],
  },
];

export function headerKey(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function mapHeaders(headers: string[]): {
  map: Map<number, FieldKey>;
  missingRequired: string[];
  ignored: string[];
} {
  const map = new Map<number, FieldKey>();
  const taken = new Set<FieldKey>();
  const ignored: string[] = [];
  headers.forEach((h, i) => {
    const k = headerKey(h);
    if (!k) return;
    const col = TEMPLATE_COLUMNS.find((c) => headerKey(c.header) === k || c.aliases.includes(k));
    if (col && !taken.has(col.key)) {
      map.set(i, col.key);
      taken.add(col.key);
    } else ignored.push(h);
  });
  const missingRequired = TEMPLATE_COLUMNS.filter((c) => c.required && !taken.has(c.key)).map((c) => c.header);
  return { map, missingRequired, ignored };
}
