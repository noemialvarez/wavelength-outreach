import { describe, expect, it } from "vitest";
import { isOwner, resolveCompanyNames, type HubCompany } from "@/lib/context-hub";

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
