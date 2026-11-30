'use client';
// The demo workspace is saved in this browser (localStorage) so a refresh or a closed tab loses nothing.
// Text only (transcripts, drafts, form fields); audio is never stored. Nothing is sent to or kept on the server.
// "Reset demo" clears it (clearSaved).
import { useEffect, useState, useSyncExternalStore } from 'react';

const PREFIX = 'clinicalvoice:v1:';

export function load<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or blocked (private mode): the session still works, it is just not saved.
  }
}

export function clearSaved() {
  try {
    for (const key of Object.keys(window.localStorage)) if (key.startsWith(PREFIX)) window.localStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}

/** useState that starts from the saved value and saves every change. Only use under <Hydrated>. */
export function usePersistentState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => load(key, typeof initial === 'function' ? (initial as () => T)() : initial));
  useEffect(() => { save(key, value); }, [key, value]);
  return [value, setValue] as const;
}

/** False while rendering on the server and during hydration, true in the browser after that. */
export function useHydrated() {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}
