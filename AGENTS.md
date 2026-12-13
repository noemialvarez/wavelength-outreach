
## Sign-in and Context Hub
- Supabase Auth email/password with public sign-up disabled; app pages live under `src/routes/_authenticated/` (gate in `route.tsx`). Why: single-owner tool, no shared password.
- The Context Hub is reached only through `src/lib/context-hub.functions.ts` (one server function per allowed hub endpoint, each with `requireSupabaseAuth` + `assertOwner`, owner from the `OWNER_EMAIL` secret). Why: the hub key must never reach the browser; do not add a generic proxy or an Edge Function.
- Hub data is never written into `src/lib/store.ts`; the saved ICP there is the fallback when the hub is unavailable.
- Lead Discovery keeps editable hub text, company names and filters in component state; only explicit reset replaces edits with fresh hub data. Why: targeting overrides belong to one search and must not persist or mutate the hub.
- Drafting stays on the external Wavelength server (`/api/outreach/draft`); the app passes `hub_context` and `hub_run_id` and logs the result to the hub only when the draft response carries `hub_context_used: true`. Nothing is sent automatically.
- Every draft is created through `useCreateDraft` (`src/hooks/use-create-draft.ts`, logic in `src/lib/outreach-draft.ts`); no other file posts to the draft endpoint. Why: hub-aware drafting must behave the same wherever a draft starts; `src/test/outreach-draft.test.ts` enforces it.

- Company matching uses equal normalized names/aliases only, stripping cosmetic differences and a trailing legal form; never partial matches. Why: avoid context from a different company.
- Draft language is shared via `useDraftLanguage` and `DraftLanguageChoice`; access browser storage only in effects/events and send language through `createDraft` on every path. Why: a remembered choice must stay consistent across drafting controls and services.
