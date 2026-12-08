"use client";
import { useEffect, useState } from "react";

export function useNow(boundaries?: number[], intervalMs = 15000) {
  const [now, setNow] = useState(() => Date.now());
  const nextBoundary = boundaries
    ?.filter((ts) => Number.isFinite(ts) && ts > now)
    .sort((a, b) => a - b)[0];

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), intervalMs);
    let boundaryTimer: ReturnType<typeof setTimeout> | undefined;
    if (nextBoundary !== undefined) {
      const delay = Math.max(
        50,
        Math.min(nextBoundary - Date.now() + 50, 2147483647),
      );
      boundaryTimer = setTimeout(() => setNow(Date.now()), delay);
    }
    return () => {
      clearInterval(interval);
      if (boundaryTimer !== undefined) clearTimeout(boundaryTimer);
    };
  }, [intervalMs, nextBoundary]);

  return now;
}
