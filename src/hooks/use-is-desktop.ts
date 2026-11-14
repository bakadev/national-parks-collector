"use client";

import { useSyncExternalStore } from "react";

/** The `md` breakpoint and up. */
export const DESKTOP_QUERY = "(min-width: 768px)";
const QUERY = DESKTOP_QUERY;

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

const getSnapshot = () => window.matchMedia(QUERY).matches;
// The server (and the hydrating first render) assumes a phone; the client re-renders with the
// real answer right after hydration, so the markup never mismatches.
const getServerSnapshot = () => false;

/** True at the `md` breakpoint and up. Hydration-safe. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
