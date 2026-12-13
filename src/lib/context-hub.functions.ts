import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertOwner, hubFetch, HubError } from "./context-hub.server";
import type { HubCompany, HubFact, HubProofPoint, HubTargeting } from "./context-hub";

// The only doors to the Context Hub. Each one maps to exactly one allowed hub endpoint, requires
// a signed-in session, and checks that the session belongs to the owner.

/** ICP + positioning facts and the target company list. */
export const getHubTargeting = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<HubTargeting> => {
    assertOwner(context.claims);
    try {
      const [facts, companies] = await Promise.all([
        hubFetch("/profile-facts?category=target-criteria,target-role,positioning"),
        hubFetch("/companies"),
      ]);
      return {
        ok: true,
        facts: ((facts as { profile_facts?: HubFact[] }).profile_facts ?? []) as HubFact[],
        companies: ((companies as { companies?: HubCompany[] }).companies ?? []).map((c) => ({
          ...c,
          aliases: c.aliases ?? [],
        })),
      };
    } catch (err) {
      console.error("[context-hub] targeting unavailable", err instanceof Error ? err.message : err);
      return { ok: false };
    }
  });

export const getHubProofPoints = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertOwner(context.claims);
    try {
      const r = (await hubFetch("/proof-points")) as { proof_points?: HubProofPoint[] };
      return { ok: true as const, proofPoints: r.proof_points ?? [] };
    } catch {
      return { ok: false as const };
    }
  });

/** Ready-made context and writing instructions for one outreach message. */
export const getHubOutreachContext = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        language: z.enum(["en", "de"]),
        company: z.string().min(1).max(200),
        goal: z.string().max(2000).optional(),
        channel: z.enum(["email", "linkedin", "whatsapp", "other"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    assertOwner(context.claims);
    try {
      const r = (await hubFetch("/context/outreach_email", { method: "POST", body: data })) as {
        run_id?: string;
        text?: string;
      };
      if (!r.run_id || !r.text) return { ok: false as const, error: "Context Hub sent no context" };
      return { ok: true as const, runId: r.run_id, text: r.text };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof HubError && err.status === 400 ? err.message : "Context Hub unavailable",
      };
    }
  });

/** Logs what was written with a context run. */
export const logHubRunResult = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        runId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/),
        draft: z.string().min(1).max(50_000),
        model: z.string().max(200).optional(),
        input_tokens: z.number().int().nonnegative().optional(),
        output_tokens: z.number().int().nonnegative().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    assertOwner(context.claims);
    const { runId, ...body } = data;
    try {
      await hubFetch(`/runs/${runId}/result`, { method: "POST", body });
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  });
