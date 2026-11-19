"use client";

import { useEffect } from "react";

/**
 * Poziva `callback` u mikrotasku posle commita, umesto sinhrono u telu
 * effect-a. Time se izbegava kaskadni render koji prijavljuje
 * `react-hooks/set-state-in-effect` kod fetch-on-mount obrazaca.
 *
 * `callback` mora biti stabilan (npr. `useCallback`), jer je jedina zavist.
 */
export function useDeferredEffect(callback: () => void) {
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) callback();
    });
    return () => {
      active = false;
    };
  }, [callback]);
}
