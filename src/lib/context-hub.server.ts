import process from "node:process";
import { isOwner } from "./context-hub";

const HUB_URL = "https://context-hub-production-d250be01.up.railway.app";
export const HUB_TIMEOUT_MS = 10_000;

/** Throws unless the signed-in user is the app's owner. */
export function assertOwner(claims: Record<string, unknown>) {
  if (!isOwner(claims["email"], process.env["OWNER_EMAIL"])) {
    throw new Error("Unauthorized: this account may not use the Context Hub");
  }
}

export class HubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Calls the hub with the secret key. The key stays on the server. */
export async function hubFetch(
  path: string,
  init?: { method?: "GET" | "POST"; body?: unknown },
): Promise<unknown> {
  const key = process.env["CONTEXT_HUB_API_KEY"];
  if (!key) throw new HubError(500, "Context Hub key is not configured");
  const res = await fetch(`${HUB_URL}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    signal: AbortSignal.timeout(HUB_TIMEOUT_MS),
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      json && typeof json === "object" && "error" in json && typeof json.error === "string"
        ? json.error
        : `Context Hub answered ${res.status}`;
    throw new HubError(res.status, msg);
  }
  return json;
}
