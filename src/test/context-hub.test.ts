import { describe, expect, it } from "vitest";
import { hubContextUsed, isOwner, resolveCompanyNames, type HubCompany } from "@/lib/context-hub";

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
