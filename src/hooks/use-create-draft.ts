import { useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import api from "@/lib/api";
import { useContextHub } from "@/hooks/use-context-hub";
import { getHubOutreachContext, logHubRunResult } from "@/lib/context-hub.functions";
import { createDraft, DRAFT_ENDPOINT, type DraftInput } from "@/lib/outreach-draft";

/** Every "write a draft" button uses this, so drafts get Context Hub context wherever they start. */
export function useCreateDraft() {
  const { companies } = useContextHub();
  const fetchHubContext = useServerFn(getHubOutreachContext);
  const logHubRun = useServerFn(logHubRunResult);
  return useCallback(
    (input: DraftInput) =>
      createDraft(
        { post: (body) => api.post(DRAFT_ENDPOINT, body), companies, fetchHubContext, logHubRun },
        input,
      ),
    [companies, fetchHubContext, logHubRun],
  );
}
