import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getHubTargeting } from "@/lib/context-hub.functions";
import type { HubCompany, HubFact } from "@/lib/context-hub";

export type ContextHubState = {
  loading: boolean;
  /** True when the hub did not answer (in time); callers then use their saved data. */
  unavailable: boolean;
  facts: HubFact[];
  companies: HubCompany[];
  /** When the hub data was loaded, or null when it is not in use. */
  loadedAt: Date | null;
  /** Fetch fresh hub values; callers decide whether to replace their search edits. */
  reload: () => Promise<import("@/lib/context-hub").HubTargeting | undefined>;
};

/** The owner's ICP and target companies from the Context Hub. */
export function useContextHub(): ContextHubState {
  const fetchHub = useServerFn(getHubTargeting);
  const q = useQuery({
    queryKey: ["context-hub", "targeting"],
    queryFn: () => fetchHub(),
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const ok = q.data?.ok ? q.data : null;
  return {
    loading: q.isPending,
    unavailable: !q.isPending && !ok,
    facts: ok?.facts ?? [],
    companies: ok?.companies ?? [],
    loadedAt: ok ? new Date(q.dataUpdatedAt) : null,
    reload: async () => {
      const result = await q.refetch();
      return result.isError ? undefined : result.data;
    },
  };
}
