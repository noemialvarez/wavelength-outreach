import { useEffect, useSyncExternalStore } from "react";
import type { DraftLanguage } from "@/lib/outreach-draft";

const STORAGE_KEY = "wavelength-draft-language";
let currentLanguage: DraftLanguage = "en";
const listeners = new Set<() => void>();

function updateLanguage(language: DraftLanguage) {
  currentLanguage = language;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setLanguage(language: DraftLanguage) {
  updateLanguage(language);
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    /* The choice still works if browser storage is unavailable. */
  }
}

/** A shared browser preference; storage is accessed only after hydration or on a user action. */
export function useDraftLanguage() {
  const language = useSyncExternalStore(
    subscribe,
    () => currentLanguage,
    () => "en" as const,
  );
  useEffect(() => {
    try {
      updateLanguage(localStorage.getItem(STORAGE_KEY) === "de" ? "de" : "en");
    } catch {
      /* Keep the in-memory choice. */
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) updateLanguage(event.newValue === "de" ? "de" : "en");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return { language, setLanguage };
}
