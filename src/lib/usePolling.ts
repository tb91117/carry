"use client";

import { useEffect, useState } from "react";

/** Fetch JSON now and every `ms`; keeps the last good data if a refresh fails. */
export function usePolling<T>(url: string | null, ms: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(url);
        const body = await res.json();
        if (!alive) return;
        if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
        setData(body as T);
        setError(null);
        setUpdatedAt(Date.now());
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    };
    load();
    const id = setInterval(load, ms);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [url, ms]);
  return { data, error, updatedAt };
}
