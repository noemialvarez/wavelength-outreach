import type { DraftLanguage } from "@/lib/outreach-draft";

export function DraftLanguageChoice({
  language,
  onChange,
  name,
}: {
  language: DraftLanguage;
  onChange: (language: DraftLanguage) => void;
  name: string;
}) {
  return (
    <select
      aria-label={`Draft language for ${name}`}
      title="Draft language"
      className="h-8 shrink-0 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      value={language}
      onChange={(event) => onChange(event.target.value === "de" ? "de" : "en")}
    >
      <option value="en">EN</option>
      <option value="de">DE</option>
    </select>
  );
}
