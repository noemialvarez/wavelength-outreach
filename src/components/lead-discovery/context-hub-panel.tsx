import type { ContextHubState } from "@/hooks/use-context-hub";
import { StatusBadge } from "@/components/status-badge";

const time = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Small "from Context Hub" label with the load time, or the fallback note. */
export function HubSourceLabel({ hub }: { hub: ContextHubState }) {
  if (hub.loading) return <span className="text-xs text-muted-foreground">Loading Context Hub…</span>;
  if (hub.unavailable || !hub.loadedAt)
    return (
      <span className="text-xs text-amber-700">Context Hub unavailable, using saved data</span>
    );
  return (
    <span className="text-xs text-brand-turquoise">
      from Context Hub · loaded {time(hub.loadedAt)}
    </span>
  );
}

const statusTone = (s: string) =>
  s === "in conversation"
    ? "turquoise"
    : s === "contacted"
      ? "pink"
      : s === "not a fit"
        ? "muted"
        : "blue";

const factLabel = (key: string) =>
  key
    .replace(/^target-criteria-/, "")
    .replace(/-/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

/** The ICP and target companies as they are written in the Context Hub. */
export function ContextHubPanel({ hub }: { hub: ContextHubState }) {
  if (!hub.loadedAt) return null;
  return (
    <div className="mb-5 grid grid-cols-2 gap-4">
      <div className="rounded-md border bg-muted/30 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">ICP</h3>
          <HubSourceLabel hub={hub} />
        </div>
        <dl className="max-h-64 space-y-2 overflow-y-auto text-sm">
          {hub.facts.map((f) => (
            <div key={f.key}>
              <dt className="text-xs font-medium text-muted-foreground">{factLabel(f.key)}</dt>
              <dd>{f.content}</dd>
            </div>
          ))}
          {hub.facts.length === 0 && <p className="text-muted-foreground">No ICP in the hub yet.</p>}
        </dl>
      </div>
      <div className="rounded-md border bg-muted/30 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Target companies</h3>
          <HubSourceLabel hub={hub} />
        </div>
        <ul className="max-h-64 space-y-1.5 overflow-y-auto text-sm">
          {hub.companies.map((c) => (
            <li key={c.key} className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">
                <span className="font-medium">{c.name}</span>
                {c.segment && <span className="text-muted-foreground"> · {c.segment}</span>}
              </span>
              <StatusBadge label={c.status} tone={statusTone(c.status)} />
            </li>
          ))}
          {hub.companies.length === 0 && (
            <p className="text-muted-foreground">No target companies in the hub yet.</p>
          )}
        </ul>
      </div>
    </div>
  );
}
