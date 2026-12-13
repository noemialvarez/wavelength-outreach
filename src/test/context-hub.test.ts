import { describe, expect, it } from "vitest";
import { findHubCompany, hubContextUsed, hubSearchValues, isOwner, resolveCompanyNames, searchCompanyNames, searchValuesChanged, type HubCompany } from "@/lib/context-hub";

const company = (name: string, status: string): HubCompany => ({
  key: name.toLowerCase(),
  name,
  aliases: [],
  segment: null,
  stage: null,
  fit_score: null,
  status,
  pipeline_note: null,
});

describe("Context Hub access", () => {
  it("only answers the owner's account", () => {
    expect(isOwner("noemis@gmail.com", "noemis@gmail.com")).toBe(true);
    expect(isOwner("someone@else.com", "noemis@gmail.com")).toBe(false);
    expect(isOwner(undefined, "noemis@gmail.com")).toBe(false);
    expect(isOwner("noemis@gmail.com", undefined)).toBe(false);
  });
});

describe("target company list", () => {
  it("comes from the hub when it answers", () => {
    const hub = { ok: true as const, facts: [], companies: [company("Bloom", "target")] };
    expect(resolveCompanyNames(hub, ["Old Co"])).toEqual(["Bloom"]);
  });
  it("falls back to the saved list when the hub is unavailable", () => {
    expect(resolveCompanyNames({ ok: false }, ["Old Co"])).toEqual(["Old Co"]);
    expect(resolveCompanyNames(undefined, ["Old Co"])).toEqual(["Old Co"]);
  });
});

describe("logging a draft to the hub", () => {
  it("happens only when the server confirms it used the hub text", () => {
    expect(hubContextUsed({ body: "Hi", hub_context_used: true })).toBe(true);
    expect(hubContextUsed({ data: { body: "Hi", hub_context_used: true } })).toBe(true);
  });
  it("is skipped when the confirmation is missing or false", () => {
    expect(hubContextUsed({ body: "Hi" })).toBe(false);
    expect(hubContextUsed({ body: "Hi", hub_context_used: false })).toBe(false);
    expect(hubContextUsed({ body: "Hi", hub_context_used: "true" })).toBe(false);
    expect(hubContextUsed(null)).toBe(false);
  });
});

describe("search-only hub values", () => {
  const facts = [{ key: "target", category: "target-criteria", content: "Swiss SaaS founders" }];
  const companies = [company("Bloom", "target"), company("Excluded", "not a fit")];
  it("prefills editable ICP text and eligible company names", () => {
    expect(hubSearchValues(facts, companies)).toEqual({ icpText: "Swiss SaaS founders", companyText: "Bloom" });
  });
  it("marks either edited field as changed and restores the source after reset", () => {
    const baseline = hubSearchValues(facts, companies);
    expect(searchValuesChanged(baseline, baseline)).toBe(false);
    expect(searchValuesChanged({ ...baseline, icpText: "New ICP" }, baseline)).toBe(true);
    expect(searchValuesChanged({ ...baseline, companyText: "New Company" }, baseline)).toBe(true);
    expect(searchValuesChanged(hubSearchValues(facts, companies), baseline)).toBe(false);
  });
  it("allows adding and removing companies without changing hub objects", () => {
    const baseline = hubSearchValues(facts, companies);
    expect(searchCompanyNames("New Company, Another\nNew Company\n")).toEqual(["New Company", "Another"]);
    expect(searchCompanyNames("")).toEqual([]);
    expect(hubSearchValues(facts, companies)).toEqual(baseline);
    expect(companies.map((c) => c.name)).toEqual(["Bloom", "Excluded"]);
  });
  it("does not give an added non-hub company hub drafting context", () => {
    expect(findHubCompany(companies, "New Company")).toBeUndefined();
    expect(findHubCompany(companies, "bloom")?.name).toBe("Bloom");
  });
});


describe("normalized company matching", () => {
  it("matches DocBox AG to the docbox alias", () => {
    const docbox = { ...company("Document Box", "target"), aliases: ["docbox"] };
    expect(findHubCompany([docbox], "DocBox AG")).toBe(docbox);
  });
  it("matches Spitch AG to Spitch", () => {
    const spitch = company("Spitch", "target");
    expect(findHubCompany([spitch], "Spitch AG")).toBe(spitch);
  });
  it("does not match Bloom Labs, Inc. to Bloom", () => {
    expect(findHubCompany([company("Bloom", "target")], "Bloom Labs, Inc.")).toBeUndefined();
    expect(findHubCompany([company("Bloom Labs, Inc.", "target")], "Bloom")).toBeUndefined();
  });
  it.each(["ag", "gmbh", "sa", "sàrl", "sarl", "sagl", "ltd", "limited", "inc", "llc", "plc", "bv", "nv", "se", "oy", "ab", "as", "co", "corp", "corporation"])("ignores trailing %s on either side", (suffix) => {
    const hub = company("Spitch", "target");
    expect(findHubCompany([hub], `Spitch ${suffix}`)).toBe(hub);
    expect(findHubCompany([company(`Spitch ${suffix}`, "target")], "Spitch")?.name).toBe(`Spitch ${suffix}`);
  });
  it("ignores accents, punctuation, case and repeated whitespace", () => {
    const hub = company("Café DocBox", "target");
    expect(findHubCompany([hub], `  CAFÉ   "Doc-Box", &. AG  `)).toBe(hub);
  });
  it("normalizes aliases on both sides", () => {
    const hub = { ...company("Document Box", "target"), aliases: ["DócBox, AG"] };
    expect(findHubCompany([hub], "docbox")).toBe(hub);
  });
  it("keeps legal-form words within the name and never matches empty names", () => {
    expect(findHubCompany([company("AG Labs", "target")], "Labs")).toBeUndefined();
    expect(findHubCompany([company("Bloom", "target")], "Bloomberg")).toBeUndefined();
    expect(findHubCompany([company("AG", "target")], "AG")).toBeUndefined();
    expect(findHubCompany([company("", "target")], " , & ")).toBeUndefined();
  });
});
