import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { HubCompany } from "@/lib/context-hub";
import { createDraft, type DraftDeps, type DraftResponse } from "@/lib/outreach-draft";

const bloom: HubCompany = {
  key: "bloom",
  name: "Bloom",
  aliases: [],
  segment: null,
  stage: null,
  fit_score: null,
  status: "target",
  pipeline_note: null,
};

function setup(response: DraftResponse, hubOk = true) {
  const post = vi.fn<DraftDeps["post"]>(async () => response);
  const fetchHubContext = vi.fn<DraftDeps["fetchHubContext"]>(async () =>
    hubOk ? { ok: true, runId: "run_1", text: "hub text" } : { ok: false },
  );
  const logHubRun = vi.fn<DraftDeps["logHubRun"]>(async () => ({ ok: true }));
  return { post, fetchHubContext, logHubRun, companies: [bloom] };
}

describe("shared draft creation", () => {
  it("sends hub context for a hub company and logs the draft when the server confirms it", async () => {
    const deps = setup({ data: { subject: "Hello", body: "Hi", hub_context_used: true } });
    await createDraft(deps, { lead_id: "l1", company: "bloom" });
    expect(deps.post).toHaveBeenCalledWith({
      lead_id: "l1",
      language: "en",
      hub_context: "hub text",
      hub_run_id: "run_1",
    });
    expect(deps.logHubRun).toHaveBeenCalledWith({
      data: { runId: "run_1", draft: "Subject: Hello\n\nHi" },
    });
  });

  it("does not log to the hub when the confirmation is missing or false", async () => {
    for (const data of [{ body: "Hi" }, { body: "Hi", hub_context_used: false }]) {
      const deps = setup({ data });
      await createDraft(deps, { lead_id: "l1", company: "Bloom" });
      expect(deps.logHubRun).not.toHaveBeenCalled();
    }
  });

  it("drafts a company outside the hub list as before, without hub context", async () => {
    const deps = setup({ data: { body: "Hi", hub_context_used: true } });
    await createDraft(deps, { lead_id: "l2", company: "New Company" });
    expect(deps.fetchHubContext).not.toHaveBeenCalled();
    expect(deps.post).toHaveBeenCalledWith({ lead_id: "l2", language: "en" });
    expect(deps.logHubRun).not.toHaveBeenCalled();
  });

  it("drafts without hub context when the hub does not answer", async () => {
    const deps = setup({ data: { body: "Hi" } }, false);
    await createDraft(deps, { lead_id: "l1", company: "Bloom" });
    expect(deps.post).toHaveBeenCalledWith({ lead_id: "l1", language: "en" });
  });
});

describe("draft language", () => {
  it.each(["en", "de"] as const)("passes %s to both services for a normalized hub match", async (language) => {
    const deps = setup({ data: { body: "Draft", hub_context_used: true } });
    await createDraft(deps, { lead_id: "l1", company: "Bloom AG", language });
    expect(deps.fetchHubContext).toHaveBeenCalledWith({ data: { language, company: "Bloom", channel: "email" } });
    expect(deps.post).toHaveBeenCalledWith({ lead_id: "l1", language, hub_context: "hub text", hub_run_id: "run_1" });
  });
  it("defaults both services to English", async () => {
    const deps = setup({ data: { body: "Draft" } });
    await createDraft(deps, { lead_id: "l1", company: "Bloom" });
    expect(deps.fetchHubContext).toHaveBeenCalledWith({ data: { language: "en", company: "Bloom", channel: "email" } });
    expect(deps.post).toHaveBeenCalledWith({ lead_id: "l1", language: "en", hub_context: "hub text", hub_run_id: "run_1" });
  });
  it.each(["en", "de"] as const)("passes %s without context for a non-hub company", async (language) => {
    const deps = setup({ data: { body: "Draft", hub_context_used: true } });
    await createDraft(deps, { lead_id: "l2", company: "Bloom Labs, Inc.", language });
    expect(deps.fetchHubContext).not.toHaveBeenCalled();
    expect(deps.post).toHaveBeenCalledWith({ lead_id: "l2", language });
    expect(deps.logHubRun).not.toHaveBeenCalled();
  });
  it("keeps German when the hub is unavailable", async () => {
    const deps = setup({ data: { body: "Draft" } }, false);
    await createDraft(deps, { lead_id: "l1", company: "Bloom", language: "de" });
    expect(deps.post).toHaveBeenCalledWith({ lead_id: "l1", language: "de" });
  });
});

describe("where drafts are created", () => {
  const src = join(process.cwd(), "src");
  const read = (rel: string) => readFileSync(join(src, rel), "utf8");
  const places = [
    "routes/_authenticated/email-outreach.tsx",
    "components/lead-discovery/by-name-search.tsx",
    "components/lead-discovery/name-email-leads.tsx",
    "components/lead-discovery/email-escalation.tsx",
  ];

  it.each(places)("%s uses the shared draft function", (rel) => {
    const code = read(rel);
    expect(code).toContain('from "@/hooks/use-create-draft"');
    expect(code).toMatch(/const createDraft = useCreateDraft\(\)/);
    expect(code).toMatch(/createDraft\(/);
    expect(code).toContain("useDraftLanguage()");
    expect(code).toContain("<DraftLanguageChoice");
    expect(code).toMatch(/createDraft\(\{[^}]*language/s);
  });

  it("no file other than the shared function reaches the draft endpoint", () => {
    const files = (readdirSync(src, { recursive: true }) as string[])
      .map((f) => f.replaceAll("\\", "/"))
      .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("test/"));
    const direct = files.filter((f) => /outreach\/draft(?![\w/])/.test(read(f)));
    expect(direct).toEqual(["lib/outreach-draft.ts"]);
    const viaConstant = files.filter((f) => read(f).includes("DRAFT_ENDPOINT")).sort();
    expect(viaConstant).toEqual(["hooks/use-create-draft.ts", "lib/outreach-draft.ts"]);
  });
});
