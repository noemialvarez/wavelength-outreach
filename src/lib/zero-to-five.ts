// Link a lead into the "0 to 1 to 5" app's interviewee pipeline.
// Simple version until both apps share data through Context Hub's API.
// The person goes in the address fragment (#...), which the browser never sends to any server.
// The 0 to 1 to 5 app asks for confirmation before adding anyone; it sits behind a login.

// Online address of 0 to 1 to 5. For the local copy, set VITE_ZERO_TO_FIVE_URL=http://localhost:5180.
const BASE = (import.meta.env.VITE_ZERO_TO_FIVE_URL as string | undefined) ?? "https://zero-to-five-production.up.railway.app";

export function zeroToFiveLink(person: {
  name: string;
  role?: string | null;
  company: string;
  linkedin_url?: string | null;
}) {
  const payload = {
    name: person.name,
    role: person.role ?? "",
    company: person.company,
    linkedin: person.linkedin_url ?? "",
  };
  return `${BASE}/pmf/interviewees#add=${encodeURIComponent(JSON.stringify(payload))}`;
}
