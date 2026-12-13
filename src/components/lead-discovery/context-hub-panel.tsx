import type { ContextHubState } from "@/hooks/use-context-hub";
import { searchValuesChanged, type HubSearchValues } from "@/lib/context-hub";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

export function HubSourceLabel({ hub, edited = false }: { hub: ContextHubState; edited?: boolean }) {
  if (edited) return <span className="text-xs text-brand-blue">edited for this search</span>;
  if (hub.loading) return <span className="text-xs text-muted-foreground">Loading Context Hub…</span>;
  if (hub.unavailable || !hub.loadedAt)
    return <span className="text-xs text-amber-700">Context Hub unavailable, using saved data</span>;
  return <span className="text-xs text-brand-turquoise">from Context Hub</span>;
}

export function ContextHubPanel({ hub, values, baseline, onChange, onReset, resetting }: {
  hub: ContextHubState;
  values: HubSearchValues;
  baseline: HubSearchValues;
  onChange: (values: HubSearchValues) => void;
  onReset: () => void;
  resetting: boolean;
}) {
  return (
    <div className="mb-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Change these values for this search only. Your Context Hub stays unchanged.</p>
          <HubSourceLabel hub={hub} edited={searchValuesChanged(values, baseline)} />
        </div>
        <Button variant="outline" size="sm" onClick={onReset} disabled={hub.loading || resetting}>
          {resetting ? "Reloading Context Hub…" : "Reset to Context Hub"}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-md border bg-muted/30 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="search-icp" className="text-sm font-semibold">ICP text (optional)</label>
            <HubSourceLabel hub={hub} edited={values.icpText !== baseline.icpText} />
          </div>
          <Textarea id="search-icp" value={values.icpText} onChange={(e) => onChange({ ...values, icpText: e.target.value })}
            className="min-h-48" placeholder="Describe your ideal customer for this search" />
        </div>
        <div className="rounded-md border bg-muted/30 p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="search-companies" className="text-sm font-semibold">Company names (optional)</label>
            <HubSourceLabel hub={hub} edited={values.companyText !== baseline.companyText} />
          </div>
          <Textarea id="search-companies" value={values.companyText} onChange={(e) => onChange({ ...values, companyText: e.target.value })}
            className="min-h-48" placeholder="One company per line, or separated by commas" />
        </div>
      </div>
    </div>
  );
}