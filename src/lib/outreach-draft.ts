// The one way a draft gets written. For a company in the Context Hub list it fetches the hub's
// writing context, passes it to the drafting server, and logs the finished draft back to the hub
// only when the server confirms it used that context. Other companies draft without hub context.
// Nothing is sent to the lead: the result is only a draft.
import { findHubCompany, hubContextUsed, type HubCompany } from "./context-hub";

/** The drafting endpoint on the Wavelength server. Only `useCreateDraft` may post to it. */
export const DRAFT_ENDPOINT = "/api/outreach/draft";

export type DraftLanguage = "en" | "de";
export type DraftInput = {
  lead_id: string;
  company?: string | null | undefined;
  language?: DraftLanguage;
};
export type DraftRequest = {
  lead_id: string;
  language: DraftLanguage;
  hub_context?: string;
  hub_run_id?: string;
};
export type DraftResponse = { data?: unknown };

type HubContextResult = { ok: true; runId: string; text: string } | { ok: false; error?: string };
type HubRunLog = {
  runId: string;
  draft: string;
  model?: string;
  input_tokens?: number;
  output_tokens?: number;
};

export type DraftDeps = {
  /** Posts to the drafting endpoint. */
  post: (body: DraftRequest) => Promise<DraftResponse>;
  companies: HubCompany[];
  fetchHubContext: (opts: {
    data: { language: "en" | "de"; company: string; channel: "email" };
  }) => Promise<HubContextResult>;
  logHubRun: (opts: { data: HubRunLog }) => Promise<unknown>;
};

export async function createDraft(deps: DraftDeps, input: DraftInput): Promise<DraftResponse> {
  const { lead_id, company, language = "en" } = input;
  const hubCompany = company ? findHubCompany(deps.companies, company) : undefined;
  if (!hubCompany) return deps.post({ lead_id, language });
  const ctx = await deps
    .fetchHubContext({ data: { language, company: hubCompany.name, channel: "email" } })
    .catch(() => null);
  if (!ctx?.ok) return deps.post({ lead_id, language });
  const res = await deps.post({ lead_id, language, hub_context: ctx.text, hub_run_id: ctx.runId });
  const outer = (res.data ?? {}) as Record<string, unknown>;
  const d = (outer["data"] ?? outer) as Record<string, unknown>;
  const body = typeof d["body"] === "string" ? d["body"] : "";
  // Log to the hub only when the server confirms it used the hub text.
  if (body && hubContextUsed(res.data)) {
    const subject = typeof d["subject"] === "string" ? d["subject"] : "";
    const usage = (d["usage"] ?? {}) as Record<string, unknown>;
    const num = (v: unknown) => (typeof v === "number" ? v : undefined);
    const model = typeof d["model"] === "string" ? d["model"] : undefined;
    const input_tokens = num(d["input_tokens"] ?? usage["input_tokens"]);
    const output_tokens = num(d["output_tokens"] ?? usage["output_tokens"]);
    await deps
      .logHubRun({
        data: {
          runId: ctx.runId,
          draft: subject ? `Subject: ${subject}\n\n${body}` : body,
          ...(model ? { model } : {}),
          ...(input_tokens !== undefined ? { input_tokens } : {}),
          ...(output_tokens !== undefined ? { output_tokens } : {}),
        },
      })
      .catch(() => null);
  }
  return res;
}
