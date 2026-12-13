import { useState } from "react";
import { Search, Loader2, Send, Trash2, Plus, X, Pencil } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CollapsibleSection } from "@/components/lead-discovery/collapsible-section";
import { store, useStore, uid } from "@/lib/store";
import { errorMessage } from "@/lib/contacts";
import api from "@/lib/api";
import { useCreateDraft } from "@/hooks/use-create-draft";
import { useDraftLanguage } from "@/hooks/use-draft-language";
import { DraftLanguageChoice } from "@/components/draft-language-choice";

type NameCandidate = {
  id: string;
  firstName: string;
  lastName: string;
  company: string;
  purpose: string;
  title?: string;
  linkedin_url?: string;
};

// A person found in "email" mode. They are saved as a lead straight away (the id is the lead id), so
// "Write draft" can use them without any LinkedIn step first.
type EmailResult = {
  id: string;
  name: string;
  company: string;
  email: string;
  linkedin_url?: string;
  drafted: boolean;
};

type SearchMode = "linkedin" | "email";

type SearchRow = {
  id: string;
  firstName: string;
  lastName: string;
  linkedinProfile: string;
  company: string;
};

const PRESET_PURPOSES = [
  "Request expert interview",
  "Apply for a job",
  "Spontaneous job application",
];
const OTHER_VALUE = "__other__";
// Stable reference for the fallback case — `?? []` inline in the selector
// would create a new array every call and loop useSyncExternalStore forever.
const NO_CUSTOM_PURPOSES: string[] = [];

const emptyRow = (): SearchRow => ({
  id: uid(),
  firstName: "",
  lastName: "",
  linkedinProfile: "",
  company: "",
});

export function ByNameSearch() {
  const queryClient = useQueryClient();
  const customPurposes = useStore((s) => s.customContactPurposes ?? NO_CUSTOM_PURPOSES);
  const purposeOptions = [
    ...PRESET_PURPOSES,
    ...customPurposes.filter((p) => !PRESET_PURPOSES.includes(p)),
  ];

  const [rows, setRows] = useState<SearchRow[]>([emptyRow()]);
  // Purpose of contact is shared across every row in a search batch — it's
  // the same reason for reaching out to all of them, not per-person.
  const [purpose, setPurpose] = useState("");
  const [showCustomPurposeInput, setShowCustomPurposeInput] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<SearchMode>("linkedin");
  const [emailResults, setEmailResults] = useState<EmailResult[]>([]);
  const [draftingIds, setDraftingIds] = useState<Set<string>>(new Set());
  const navigate = useNavigate();
  const [results, setResults] = useState<NameCandidate[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [connectingIds, setConnectingIds] = useState<Set<string>>(new Set());

  const updateRow = (id: string, patch: Partial<SearchRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = () => setRows((prev) => [...prev, emptyRow()]);
  const removeRow = (id: string) => setRows((prev) => prev.filter((r) => r.id !== id));

  const handlePurposeSelect = (value: string) => {
    if (value === OTHER_VALUE) {
      setShowCustomPurposeInput(true);
      setPurpose("");
    } else {
      setShowCustomPurposeInput(false);
      setPurpose(value);
    }
  };

  const saveCustomPurpose = () => {
    const value = purpose.trim();
    if (!value || purposeOptions.includes(value)) return;
    store.set((s) => ({
      ...s,
      customContactPurposes: [...(s.customContactPurposes ?? []), value],
    }));
  };

  const searchOne = (row: SearchRow) =>
    api
      .post("/api/discovery/by-name", {
        firstName: row.firstName,
        lastName: row.lastName,
        company: row.company || undefined,
        linkedinProfileUrl: row.linkedinProfile || undefined,
        purpose,
      })
      .then((r) => {
        const d = r.data;
        const raw: Array<Record<string, string>> = Array.isArray(d)
          ? d
          : (d?.data ?? d?.results ?? [d]);
        return raw.filter(Boolean).map((item) => ({
          id:
            item.id ??
            `${row.firstName}-${row.lastName}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          firstName: row.firstName,
          lastName: row.lastName,
          company: item.company ?? row.company ?? "",
          purpose,
          title: item.title ?? item.headline,
          linkedin_url: item.linkedin_url ?? item.url,
        })) as NameCandidate[];
      });

  // Email mode: saves the person as a lead and asks Apollo for their email (about 1 credit each).
  const searchEmail = (row: SearchRow) =>
    api
      .post("/api/discovery/by-name-email", {
        firstName: row.firstName,
        lastName: row.lastName,
        company: row.company || undefined,
        linkedinProfileUrl: row.linkedinProfile || undefined,
        purpose,
      })
      .then(
        (r) =>
          r.data as {
            lead: {
              id: string;
              name: string;
              company?: string | null;
              linkedin_url?: string | null;
            };
            email: string | null;
            error?: { message: string; code?: string };
          },
      );

  const runEmailSearch = async (validRows: SearchRow[]) => {
    setIsSearching(true);
    let found = 0;
    let missing = 0;
    for (const row of validRows) {
      try {
        const r = await searchEmail(row);
        const email = r.email ?? "";
        setEmailResults((prev) => [
          {
            id: r.lead.id,
            name: r.lead.name,
            company: r.lead.company ?? "",
            email,
            linkedin_url: r.lead.linkedin_url ?? undefined,
            drafted: false,
          },
          ...prev.filter((x) => x.id !== r.lead.id),
        ]);
        if (email) found++;
        else {
          missing++;
          if (r.error) toast.error(`${r.lead.name}: ${r.error.message}`, { duration: 15000 });
        }
      } catch (err) {
        toast.error(
          `${row.firstName} ${row.lastName}: ${errorMessage(err, "Email search failed")}`,
          {
            duration: 15000,
          },
        );
      }
    }
    setIsSearching(false);
    queryClient.invalidateQueries({ queryKey: ["leads"] });
    if (found) {
      toast.success(
        `${found} email${found === 1 ? "" : "s"} found${missing ? `, ${missing} not found` : ""}`,
      );
    } else if (missing) toast.info("No email address found — you can type one in below.");
  };

  const saveEmail = (id: string, email: string) =>
    api.patch(`/api/leads/${id}`, { email }).catch(() => toast.error("Failed to save email"));

  const createDraft = useCreateDraft();
  const { language, setLanguage } = useDraftLanguage();
  const writeDraft = async (r: EmailResult) => {
    setDraftingIds((prev) => new Set(prev).add(r.id));
    try {
      await createDraft({ lead_id: r.id, company: r.company, language });
      setEmailResults((prev) => prev.map((x) => (x.id === r.id ? { ...x, drafted: true } : x)));
      queryClient.invalidateQueries({ queryKey: ["drafts"] });
      toast.success(`Draft written for ${r.name}`, {
        action: { label: "Review & send", onClick: () => navigate({ to: "/email-outreach" }) },
      });
    } catch (err) {
      toast.error(errorMessage(err, "Failed to write the draft"), { duration: 15000 });
    } finally {
      setDraftingIds((prev) => {
        const next = new Set(prev);
        next.delete(r.id);
        return next;
      });
    }
  };

  const runSearch = async () => {
    const validRows = rows.filter((r) => r.firstName.trim() && r.lastName.trim());
    if (validRows.length === 0 || !purpose.trim()) {
      // The search button shows even while the section is collapsed: open the form and say what's missing.
      setOpen(true);
      toast.info("Add a first and last name and a reason for reaching out, then search again.");
      return;
    }
    if (mode === "email") {
      await runEmailSearch(validRows);
      return;
    }
    setIsSearching(true);
    let found = 0;
    let failed = 0;
    for (const row of validRows) {
      try {
        const candidates = await searchOne(row);
        if (candidates.length) {
          setResults((prev) => [...candidates, ...prev]);
          found += candidates.length;
        }
      } catch (err: unknown) {
        failed++;
        const status = (err as { response?: { status?: number } })?.response?.status;
        const serverMsg = (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error;
        const msg =
          serverMsg ??
          (status === 404
            ? "Search failed — backend endpoint not found (404)"
            : "Search failed — check backend connection");
        toast.error(`${row.firstName} ${row.lastName}: ${msg}`);
      }
    }
    setIsSearching(false);
    if (found) toast.success(`${found} profile${found === 1 ? "" : "s"} found`);
    else if (!failed) toast.info("No LinkedIn profiles found");
  };

  const connectMutation = useMutation({
    mutationFn: (candidate: NameCandidate) =>
      api.post("/api/leads/by-name/connect", { candidate, purpose: candidate.purpose }),
  });

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelected = results.length > 0 && results.every((r) => selected.has(r.id));
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(results.map((r) => r.id)));

  const deleteSelected = () => {
    setResults((prev) => prev.filter((r) => !selected.has(r.id)));
    setSelected(new Set());
  };

  const sendConnectionRequests = async (ids: string[]) => {
    if (ids.length === 0 || connectingIds.size > 0) return;
    setConnectingIds(new Set(ids));
    let sent = 0;
    let failed = 0;
    for (const id of ids) {
      const candidate = results.find((r) => r.id === id);
      if (!candidate) continue;
      try {
        await connectMutation.mutateAsync(candidate);
        sent++;
      } catch {
        failed++;
      }
      setConnectingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
    queryClient.invalidateQueries({ queryKey: ["leads"] });
    setResults((prev) => prev.filter((r) => !ids.includes(r.id)));
    setSelected(new Set());
    toast.success(
      `${sent} connection request${sent === 1 ? "" : "s"} sent${failed ? `, ${failed} failed` : ""}`,
    );
  };

  return (
    <>
      <CollapsibleSection
        eyebrow="Option 3"
        title="By name - LinkedIn or email outreach"
        description="Search for one or more specific people, then either send them a LinkedIn connection request or write them an email."
        open={open}
        onOpenChange={setOpen}
        primaryAction={
          <Button size="sm" disabled={isSearching} onClick={runSearch}>
            {isSearching ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Search className="mr-1.5 h-4 w-4" />
            )}
            {isSearching
              ? "Searching…"
              : mode === "email"
                ? `Find email${rows.length === 1 ? "" : "s"}`
                : `Find LinkedIn profile${rows.length === 1 ? "" : "s"}`}
          </Button>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">What do you want to find?</label>
            <div className="flex w-fit gap-1 rounded-md border p-1">
              {(
                [
                  ["linkedin", "LinkedIn profile"],
                  ["email", "Email address"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMode(value)}
                  className={`rounded px-3 py-1 text-sm font-medium transition-colors ${
                    mode === value
                      ? "bg-brand-blue text-white"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {mode === "email"
                ? "Add a company name or a LinkedIn profile for each person so Apollo finds the right one. Each email search uses about 1 Apollo credit. Then write the draft from the results."
                : "Finds their LinkedIn profile; you then send the connection request from the results."}
            </p>
          </div>
          {rows.map((row, i) => (
            <div key={row.id} className="rounded-md border bg-muted/10 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Person {i + 1}</span>
                {rows.length > 1 && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={() => removeRow(row.id)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-medium">Name</label>
                  <Input
                    value={row.firstName}
                    onChange={(e) => updateRow(row.id, { firstName: e.target.value })}
                    placeholder="e.g. Lena"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Surname</label>
                  <Input
                    value={row.lastName}
                    onChange={(e) => updateRow(row.id, { lastName: e.target.value })}
                    placeholder="e.g. Krüger"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    LinkedIn profile <span className="text-muted-foreground">(optional)</span>
                  </label>
                  <Input
                    value={row.linkedinProfile}
                    onChange={(e) => updateRow(row.id, { linkedinProfile: e.target.value })}
                    placeholder="https://www.linkedin.com/in/..."
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Company name <span className="text-muted-foreground">(optional)</span>
                  </label>
                  <Input
                    value={row.company}
                    onChange={(e) => updateRow(row.id, { company: e.target.value })}
                    placeholder="e.g. Nordlys AI"
                  />
                </div>
              </div>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={addRow}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add another person
          </Button>

          {/* Shared across every person above — same reason for reaching out to all of them */}
          <div>
            <label className="mb-1 block text-xs font-medium">Purpose of contact</label>
            <Select
              value={showCustomPurposeInput ? OTHER_VALUE : purpose || undefined}
              onValueChange={handlePurposeSelect}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a purpose" />
              </SelectTrigger>
              <SelectContent>
                {purposeOptions.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
                <SelectItem value={OTHER_VALUE}>Other…</SelectItem>
              </SelectContent>
            </Select>
            {showCustomPurposeInput && (
              <Textarea
                className="mt-2"
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                onBlur={saveCustomPurpose}
                placeholder="Type your own reason — it'll be saved for next time"
              />
            )}
          </div>
        </div>
      </CollapsibleSection>

      {results.length > 0 && (
        <Card className="space-y-3 p-6">
          <div className="text-xs font-medium text-muted-foreground">
            {results.length} LinkedIn {results.length === 1 ? "profile" : "profiles"} found
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/20 p-3">
            <Button
              size="sm"
              variant="outline"
              className="border-brand-turquoise/40 text-brand-turquoise hover:bg-brand-turquoise/10"
              onClick={toggleAll}
            >
              {allSelected ? "Clear all" : "Select all"}
            </Button>
            <span className="text-xs text-muted-foreground">{selected.size} selected</span>
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground hover:text-destructive"
              disabled={selected.size === 0}
              onClick={deleteSelected}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              Delete selected
            </Button>
            <Button
              size="sm"
              className="ml-auto"
              disabled={selected.size === 0 || connectingIds.size > 0}
              onClick={() => sendConnectionRequests(Array.from(selected))}
            >
              {connectingIds.size > 0 ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Sending… ({connectingIds.size} left)
                </>
              ) : (
                <>
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  Send connection request{selected.size === 1 ? "" : "s"}
                </>
              )}
            </Button>
          </div>
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10"></TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>LinkedIn</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Checkbox
                        checked={selected.has(r.id)}
                        onCheckedChange={() => toggleSelect(r.id)}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      {r.firstName} {r.lastName}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {r.title ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {r.company || "—"}
                    </TableCell>
                    <TableCell>
                      {r.linkedin_url ? (
                        <a
                          href={r.linkedin_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm text-brand-blue hover:underline"
                        >
                          View
                        </a>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-brand-turquoise/40 text-brand-turquoise hover:bg-brand-turquoise/10"
                        disabled={connectingIds.size > 0}
                        onClick={() => sendConnectionRequests([r.id])}
                      >
                        {connectingIds.has(r.id) ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          "Send connection request"
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {emailResults.length > 0 && (
        <Card className="space-y-3 p-6">
          <div className="text-xs font-medium text-muted-foreground">
            {emailResults.length} {emailResults.length === 1 ? "person" : "people"} for email
            outreach — the lead is saved; drafts appear on Email Outreach
          </div>
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {emailResults.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {r.company || "—"}
                    </TableCell>
                    <TableCell>
                      <Input
                        className="h-7 w-56 text-sm"
                        type="email"
                        placeholder="No email found — type one"
                        aria-label={`Email of ${r.name}`}
                        value={r.email}
                        onChange={(e) =>
                          setEmailResults((prev) =>
                            prev.map((x) => (x.id === r.id ? { ...x, email: e.target.value } : x)),
                          )
                        }
                        onBlur={() => saveEmail(r.id, r.email)}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <DraftLanguageChoice
                          language={language}
                          onChange={setLanguage}
                          name={r.name}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-brand-turquoise/40 text-brand-turquoise hover:bg-brand-turquoise/10"
                          disabled={draftingIds.has(r.id) || !r.email.trim()}
                          title={r.email.trim() ? undefined : "Needs an email address first"}
                          onClick={() => writeDraft(r)}
                        >
                          {draftingIds.has(r.id) ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Pencil className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          {r.drafted ? "Rewrite draft" : "Write draft"}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          title="Remove from this list (the lead stays saved)"
                          onClick={() =>
                            setEmailResults((prev) => prev.filter((x) => x.id !== r.id))
                          }
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}
    </>
  );
}
