import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Mail, RefreshCw, Upload } from "lucide-react";

import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/empty-state";
import api from "@/lib/api";
import { useServerFn } from "@tanstack/react-start";
import { useContextHub } from "@/hooks/use-context-hub";
import { findHubCompany, hubContextUsed } from "@/lib/context-hub";
import { getHubOutreachContext, logHubRunResult } from "@/lib/context-hub.functions";
import { useStore, store } from "@/lib/store";

export const Route = createFileRoute("/_authenticated/email-outreach")({
  head: () => ({ meta: [{ title: "Email Outreach — Wavelength" }] }),
  component: EmailOutreachPage,
});

type Draft = {
  id: string;
  lead_id: string;
  subject: string;
  body: string;
  status: string;
  leads?: { name: string; company: string; email?: string };
};

type Positioning = { id: string; content: string; updated_at: string };

type LeadGroup = {
  lead_id: string;
  lead: { name: string; company: string; email?: string } | undefined;
  drafts: Draft[];
};

function EmailOutreachPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [settingsOpen, setSettingsOpen] = useState(true);
  const [positioningText, setPositioningText] = useState("");
  const lemlistCampaignId = useStore((s) => s.emailSettings.lemlistCampaignId);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  // localDrafts: per-draft edits keyed by draft id
  const [localDrafts, setLocalDrafts] = useState<Record<string, { subject: string; body: string }>>({});
  // activeDraft: which draft id is selected per lead group
  const [activeDraft, setActiveDraft] = useState<Record<string, string>>({});

  const { data: positioning } = useQuery<Positioning>({
    queryKey: ["positioning"],
    queryFn: () => api.get("/api/outreach/positioning").then((r) => r.data),
    retry: false,
  });

  useEffect(() => {
    if (positioning?.content && !positioningText) {
      setPositioningText(positioning.content);
    }
  }, [positioning]);

  const { data: drafts = [], isLoading } = useQuery<Draft[]>({
    queryKey: ["drafts"],
    queryFn: () =>
      api.get("/api/outreach/drafts", { params: { status: "draft", limit: 100 } }).then((r) => r.data.data ?? []),
  });

  const { data: approvedLeads = [] } = useQuery({
    queryKey: ["leads", "Approved"],
    queryFn: () =>
      api.get("/api/leads", { params: { status: "Approved", limit: 100 } }).then((r) => r.data.data ?? []),
  });

  // Group drafts by lead, preserving insertion order
  const leadGroups: LeadGroup[] = (() => {
    const map = new Map<string, LeadGroup>();
    for (const d of drafts) {
      if (!map.has(d.lead_id)) {
        map.set(d.lead_id, { lead_id: d.lead_id, lead: d.leads, drafts: [] });
      }
      map.get(d.lead_id)!.drafts.push(d);
    }
    return Array.from(map.values());
  })();

  const draftedLeadIds = new Set(drafts.map((d) => d.lead_id));
  const leadsWithoutDraft = approvedLeads.filter((l: { id: string }) => !draftedLeadIds.has(l.id));

  // For a group, which draft is currently active
  const getActiveDraftId = (group: LeadGroup) =>
    activeDraft[group.lead_id] && group.drafts.find((d) => d.id === activeDraft[group.lead_id])
      ? activeDraft[group.lead_id]
      : group.drafts[0]?.id;

  const getEdited = (draft: Draft) => localDrafts[draft.id] ?? { subject: draft.subject, body: draft.body };

  // Upload positioning file
  const uploadMutation = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.post("/api/outreach/positioning/upload", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
    },
    onSuccess: (res) => {
      setPositioningText(res.data.content);
      setUploadedFilename(res.data.filename);
      toast.success(`Positioning extracted from ${res.data.filename}`);
      queryClient.invalidateQueries({ queryKey: ["positioning"] });
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "Upload failed";
      toast.error(msg);
    },
  });

  const saveCampaignIdMutation = useMutation({
    mutationFn: (id: string) => api.put("/api/outreach/settings", { lemlist_campaign_id: id }),
    onSuccess: () => toast.success("Campaign ID saved"),
    onError: (err: unknown) => {
      const serverMsg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      const status = (err as { response?: { status?: number } })?.response?.status;
      const msg = serverMsg ?? (err as Error)?.message ?? "Unknown error";
      console.error("[saveCampaignId] failed", { status, msg, err });
      toast.error(`Failed to save campaign ID: ${msg}`);
    },
  });

  const saveTextMutation = useMutation({
    mutationFn: (content: string) => api.put("/api/outreach/positioning", { content }),
    onSuccess: () => {
      toast.success("Positioning saved");
      queryClient.invalidateQueries({ queryKey: ["positioning"] });
    },
    onError: () => toast.error("Failed to save positioning"),
  });

  // For a company in the Context Hub list, fetch the hub's writing context first and pass it to
  // the drafting server, then log the finished draft back to the hub once the server confirms it used that context. Other companies draft as
  // before. Nothing is sent to the lead here: the result is only a draft.
  const hub = useContextHub();
  const fetchHubContext = useServerFn(getHubOutreachContext);
  const logHubRun = useServerFn(logHubRunResult);

  const generateDraftMutation = useMutation({
    mutationFn: async ({ lead_id, company }: { lead_id: string; company?: string | undefined }) => {
      const hubCompany = company ? findHubCompany(hub.companies, company) : undefined;
      if (!hubCompany) return api.post("/api/outreach/draft", { lead_id });
      const ctx = await fetchHubContext({
        data: { language: "en", company: hubCompany.name, channel: "email" },
      }).catch(() => null);
      if (!ctx?.ok) return api.post("/api/outreach/draft", { lead_id });
      const res = await api.post("/api/outreach/draft", {
        lead_id,
        hub_context: ctx.text,
        hub_run_id: ctx.runId,
      });
      const d = (res.data?.data ?? res.data ?? {}) as Record<string, unknown>;
      const body = typeof d["body"] === "string" ? d["body"] : "";
      // Log to the hub only when the server confirms it used the hub text.
      if (body && hubContextUsed(res.data)) {
        const subject = typeof d["subject"] === "string" ? d["subject"] : "";
        const usage = (d["usage"] ?? {}) as Record<string, unknown>;
        const num = (v: unknown) => (typeof v === "number" ? v : undefined);
        const model = typeof d["model"] === "string" ? d["model"] : undefined;
        const input_tokens = num(d["input_tokens"] ?? usage["input_tokens"]);
        const output_tokens = num(d["output_tokens"] ?? usage["output_tokens"]);
        await logHubRun({
          data: {
            runId: ctx.runId,
            draft: subject ? `Subject: ${subject}\n\n${body}` : body,
            ...(model ? { model } : {}),
            ...(input_tokens !== undefined ? { input_tokens } : {}),
            ...(output_tokens !== undefined ? { output_tokens } : {}),
          },
        }).catch(() => null);
      }
      return res;
    },
    onSuccess: () => {
      toast.success("Draft generated");
      queryClient.invalidateQueries({ queryKey: ["drafts"] });
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "Failed to generate draft";
      toast.error(msg);
    },
  });

  const updateDraftMutation = useMutation({
    mutationFn: ({ id, subject, body }: { id: string; subject: string; body: string }) =>
      api.patch(`/api/outreach/drafts/${id}`, { subject, body }),
  });

  const saveEdit = (draft: Draft) => {
    const edited = localDrafts[draft.id];
    if (edited) updateDraftMutation.mutate({ id: draft.id, ...edited });
  };

  const approveMutation = useMutation({
    mutationFn: (draftId: string) => api.post(`/api/outreach/approve/${draftId}`, {}),
    onSuccess: (res, draftId) => {
      const draft = drafts.find((d) => d.id === draftId);
      const name = draft?.leads?.name ?? "Lead";
      const pushed: boolean = res.data?.pushed;
      const skipReason: string | undefined = res.data?.lemlist?.reason;
      if (pushed) {
        toast.success(`${name} — pushed to Lemlist`);
      } else {
        toast.info(`${name} — approved but not pushed: ${skipReason ?? "check Railway logs"}`);
      }
      queryClient.invalidateQueries({ queryKey: ["drafts"] });
      queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error ?? "Approval failed";
      toast.error(msg);
    },
  });

  const deleteDraftMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/outreach/drafts/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["drafts"] }),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadMutation.mutate(file);
    e.target.value = "";
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <div>
        <h1 className="text-2xl font-semibold">Email Outreach</h1>
        <p className="text-sm text-muted-foreground">
          Review Claude-drafted emails for approved leads and push them into your Lemlist sequence.
        </p>
      </div>

      {/* Settings */}
      <Card className="p-6">
        <button
          className="flex w-full items-center justify-between"
          onClick={() => setSettingsOpen((o) => !o)}
        >
          <div className="text-left">
            <h2 className="text-base font-semibold">Settings</h2>
            <p className="text-xs text-muted-foreground">Positioning file for Claude context.</p>
          </div>
          {settingsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {settingsOpen && (
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-medium">Positioning file</label>
              <div className="flex items-center gap-2">
                {uploadedFilename && (
                  <span className="text-xs text-muted-foreground">{uploadedFilename}</span>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadMutation.isPending}
                >
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                  {uploadMutation.isPending ? "Extracting…" : uploadedFilename ? "Replace file" : "Upload PDF / DOCX"}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.txt"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>
            </div>
            <Textarea
              rows={7}
              placeholder="Paste your positioning here, or upload a PDF/DOCX above."
              value={positioningText}
              onChange={(e) => setPositioningText(e.target.value)}
            />
            <Button
              size="sm"
              className="mt-2"
              variant="outline"
              onClick={() => saveTextMutation.mutate(positioningText)}
              disabled={saveTextMutation.isPending || !positioningText}
            >
              {saveTextMutation.isPending ? "Saving…" : "Save positioning"}
            </Button>

            <div className="mt-5">
              <label className="mb-1.5 block text-xs font-medium">Lemlist campaign ID</label>
              <Input
                placeholder="cam_xxxxxxxxxxxx"
                value={lemlistCampaignId}
                onChange={(e) =>
                  store.set((s) => ({
                    ...s,
                    emailSettings: { ...s.emailSettings, lemlistCampaignId: e.target.value },
                  }))
                }
              />
              <Button
                size="sm"
                className="mt-2"
                variant="outline"
                onClick={() => saveCampaignIdMutation.mutate(lemlistCampaignId)}
                disabled={saveCampaignIdMutation.isPending}
              >
                {saveCampaignIdMutation.isPending ? "Saving…" : "Save campaign ID"}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Approved leads without any draft */}
      {leadsWithoutDraft.length > 0 && (
        <Card className="p-6">
          <h2 className="mb-3 text-base font-semibold">Approved — no draft yet</h2>
          <div className="space-y-2">
            {leadsWithoutDraft.map((l: { id: string; name: string; company: string }) => (
              <div key={l.id} className="flex items-center justify-between rounded-md border px-4 py-3">
                <div>
                  <span className="font-medium">{l.name}</span>
                  <span className="ml-2 text-sm text-muted-foreground">· {l.company}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => generateDraftMutation.mutate({ lead_id: l.id, company: l.company })}
                  disabled={generateDraftMutation.isPending}
                >
                  <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${generateDraftMutation.isPending ? "animate-spin" : ""}`} />
                  {generateDraftMutation.isPending ? "Drafting…" : "Generate draft"}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Draft review queue */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">
          Draft review queue
          {leadGroups.length > 0 && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {leadGroups.length} lead{leadGroups.length !== 1 ? "s" : ""}
            </span>
          )}
        </h2>
      </div>

      {isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Loading drafts…</p>
      ) : leadGroups.length === 0 ? (
        <EmptyState
          icon={Mail}
          message="No drafts ready. Approve leads in Lead Discovery first, then generate drafts."
        />
      ) : (
        <div className="space-y-4">
          {leadGroups.map((group) => {
            const activeDraftId = getActiveDraftId(group);
            const activeDraftData = group.drafts.find((d) => d.id === activeDraftId)!;
            const edited = getEdited(activeDraftData);
            const hasMultiple = group.drafts.length > 1;

            return (
              <Card key={group.lead_id} className="p-6">
                {/* Lead header */}
                <div className="mb-4">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{group.lead?.name}</h3>
                    <span className="text-sm text-muted-foreground">· {group.lead?.company}</span>
                  </div>
                  {group.lead?.email && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{group.lead.email}</p>
                  )}
                </div>

                {/* Option tabs — only shown when multiple drafts exist */}
                {hasMultiple && (
                  <div className="mb-4 flex gap-1 rounded-md border p-1 w-fit">
                    {group.drafts.map((d, i) => (
                      <button
                        key={d.id}
                        onClick={() => setActiveDraft((prev) => ({ ...prev, [group.lead_id]: d.id }))}
                        className={`rounded px-3 py-1 text-sm font-medium transition-colors ${
                          d.id === activeDraftId
                            ? "bg-foreground text-background"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Option {i + 1}
                      </button>
                    ))}
                  </div>
                )}

                {/* Editable draft */}
                <div className="space-y-2">
                  <Input
                    value={edited.subject}
                    onChange={(e) =>
                      setLocalDrafts((prev) => ({
                        ...prev,
                        [activeDraftId]: { ...getEdited(activeDraftData), subject: e.target.value },
                      }))
                    }
                    onBlur={() => saveEdit(activeDraftData)}
                    placeholder="Subject"
                  />
                  <Textarea
                    rows={8}
                    value={edited.body}
                    onChange={(e) =>
                      setLocalDrafts((prev) => ({
                        ...prev,
                        [activeDraftId]: { ...getEdited(activeDraftData), body: e.target.value },
                      }))
                    }
                    onBlur={() => saveEdit(activeDraftData)}
                  />
                </div>

                {/* Actions */}
                <div className="mt-4 flex items-center justify-between">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => generateDraftMutation.mutate({ lead_id: group.lead_id, company: group.lead?.company })}
                    disabled={generateDraftMutation.isPending}
                  >
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    {hasMultiple ? "Generate another" : "Regenerate"}
                  </Button>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteDraftMutation.mutate(activeDraftId)}
                      disabled={deleteDraftMutation.isPending}
                    >
                      {hasMultiple ? "Discard this option" : "Skip"}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => approveMutation.mutate(activeDraftId)}
                      disabled={approveMutation.isPending}
                    >
                      Approve and push to Lemlist
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <div className="flex justify-end pt-2">
        <Link
          to="/sequence-monitor"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-pink hover:underline"
        >
          Next step <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

