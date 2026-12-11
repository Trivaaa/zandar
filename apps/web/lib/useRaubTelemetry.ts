"use client";
import { useEffect, useRef } from "react";
import type { RaubContinueRequest } from "@zandar/shared-types";
import { RaubTelemetryObserver, type RaubTelemetrySnapshot, type RaubTelemetrySink } from "./raubTelemetry";
import { track } from "./track";
import { isNative } from "./platform";

/**
 * Klijentski Raub događaji (`raub_hand_review`, `raub_continue_*`, `raub_presence_changed`)
 * su bili ~45 % PostHog obima, pa se šalju tek uz `NEXT_PUBLIC_RAUB_TELEMETRY=1`.
 * Posmatrač radi i bez slanja: `actionId` nastavka i dalje ide serveru.
 */
const RAUB_TELEMETRY = process.env.NEXT_PUBLIC_RAUB_TELEMETRY === "1";
const silent: RaubTelemetrySink = () => {};

export function useRaubTelemetry(snapshot: Omit<RaubTelemetrySnapshot, "foreground">) {
  const observer = useRef<RaubTelemetryObserver | null>(null);
  const latest = useRef(snapshot);
  const nativeActive = useRef(true);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    latest.current = snapshot;
    observer.current ??= new RaubTelemetryObserver(RAUB_TELEMETRY ? track as RaubTelemetrySink : silent);
    observer.current.update({ ...snapshot, foreground: !document.hidden && nativeActive.current });
  });
  useEffect(() => {
    let disposed = false;
    let removeNative: (() => void) | undefined;
    const refresh = () => observer.current?.update({ ...latest.current, foreground: !document.hidden && nativeActive.current });
    const pagehide = () => {
      nativeActive.current = false;
      refresh();
    };
    const pageshow = () => { nativeActive.current = true; refresh(); };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pagehide", pagehide);
    window.addEventListener("pageshow", pageshow);
    if (isNative) void import("@capacitor/app").then(async ({ App }) => {
      const handle = await App.addListener("appStateChange", ({ isActive }) => { nativeActive.current = isActive; refresh(); });
      if (disposed) void handle.remove();
      else removeNative = () => { void handle.remove(); };
    }).catch(() => undefined);
    const pendingTimers = timers.current;
    return () => {
      disposed = true; removeNative?.();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pagehide", pagehide);
      window.removeEventListener("pageshow", pageshow);
      observer.current?.close("navigation");
      for (const timer of pendingTimers) clearTimeout(timer);
      pendingTimers.clear();
    };
  }, []);

  return async (next: (request?: RaubContinueRequest) => Promise<void>) => {
    const request = observer.current?.request();
    // Observe a missing ACK without changing the existing socket or game behaviour.
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      if (request) observer.current?.result(request.actionId, "timeout", new Error("ACK_TIMEOUT"));
    }, 10_000);
    timers.current.add(timer);
    try {
      await next(request);
      if (request) observer.current?.result(request.actionId, "accepted");
    } catch (err) {
      if (request) observer.current?.result(request.actionId, "rejected", err);
      throw err;
    } finally { clearTimeout(timer); timers.current.delete(timer); }
  };
}
