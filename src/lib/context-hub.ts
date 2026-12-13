// Client-safe types and pure helpers for the Context Hub (the owner's ICP, target companies,
// proof points and writing context). The key and the HTTP calls live in context-hub.server.ts.

export type HubFact = { key: string; category: string; content: string; updated_at?: string };
export type HubCompany = {
  key: string;
  name: string;
  aliases: string[];
  segment: string | null;
  stage: string | null;
  fit_score: number | null;
  status: string;
  pipeline_note: string | null;
  updated_at?: string;
};
export type HubProofPoint = {
  key: string;
  title: string;
  situation: string;
  action: string;
  result: string;
  metric: string;
  tags: string[];
};

export type HubTargeting = { ok: true; facts: HubFact[]; companies: HubCompany[] } | { ok: false };

export type HubSearchValues = { icpText: string; companyText: string };

/** Editable starting values, never persisted or sent back to the hub. */
export function hubSearchValues(facts: HubFact[], companies: HubCompany[]): HubSearchValues {
  return {
    icpText: facts.map((f) => f.content).join("\n\n"),
    companyText: targetCompanyNames(companies).join("\n"),
  };
}

export function searchCompanyNames(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,\n]/)
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  ];
}

export function searchValuesChanged(values: HubSearchValues, baseline: HubSearchValues): boolean {
  return values.icpText !== baseline.icpText || values.companyText !== baseline.companyText;
}

/** Only the owner's account may use the hub. Fails closed when no owner is configured. */
export function isOwner(email: unknown, ownerEmail: string | undefined): boolean {
  if (typeof email !== "string" || !ownerEmail) return false;
  return email.trim().toLowerCase() === ownerEmail.trim().toLowerCase();
}

/** Names that go into the "Company names" filter: every hub company except those marked "not a fit". */
export function targetCompanyNames(companies: HubCompany[]): string[] {
  return companies.filter((c) => c.status !== "not a fit").map((c) => c.name);
}

/** The company list to use: the hub's when it answered, otherwise the saved one. */
export function resolveCompanyNames(hub: HubTargeting | undefined, saved: string[]): string[] {
  return hub?.ok ? targetCompanyNames(hub.companies) : saved;
}

/** Remove cosmetic differences and trailing legal forms, never business-name words. */
export function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\p{P}&]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      /(?:^| )(?:ag|gmbh|sa|sarl|sagl|ltd|limited|inc|llc|plc|bv|nv|se|oy|ab|as|co|corp|corporation)$/,
      "",
    )
    .trim();
}

/** Equal normalized company names or aliases only; no partial matches. */
export function findHubCompany(companies: HubCompany[], name: string): HubCompany | undefined {
  const n = normalizeCompanyName(name);
  if (!n) return undefined;
  return companies.find(
    (c) =>
      normalizeCompanyName(c.name) === n || c.aliases.some((a) => normalizeCompanyName(a) === n),
  );
}

/**
 * Did the drafting server confirm it used the hub text? Only then is the draft logged to the hub.
 * The flag must be exactly `true`, at the top of the response or inside its `data`.
 */
export function hubContextUsed(response: unknown): boolean {
  if (!response || typeof response !== "object") return false;
  const r = response as Record<string, unknown>;
  if (r["hub_context_used"] === true) return true;
  const inner = r["data"];
  return (
    !!inner &&
    typeof inner === "object" &&
    (inner as Record<string, unknown>)["hub_context_used"] === true
  );
}
