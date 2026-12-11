"use client";

import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ensureSignedIn, getAuthInstance } from "@/lib/auth";
import { isNonAppPath, track } from "@/lib/track";
import { isNative } from "@/lib/platform";
import { TUTORIAL_EXPERIMENT, tutorialActivityDue, tutorialArmFromDigest, tutorialExperimentEnabled, tutorialPreviewArm, type TutorialAssignment } from "@/lib/tutorialExperiment";

/** No unstable random assignment on render; no fallback re-bucketing on network failure. */
function useAssignment(): TutorialAssignment | null {
  const [assignment, setAssignment] = useState<TutorialAssignment | null>(null);
  useEffect(() => {
    const env = process.env.NEXT_PUBLIC_APP_ENV;
    if (!tutorialExperimentEnabled(env, process.env.NEXT_PUBLIC_TUTORIAL_EXPERIMENT)) return;
    const preview = tutorialPreviewArm(env, new URLSearchParams(window.location.search).get("help_test"));
    if (preview) {
      // Preview never contributes to real experiment measurements.
      const timer = setTimeout(() => setAssignment({ arm: preview, subject: "preview", preview: true }), 0);
      return () => clearTimeout(timer);
    }
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    let revision = 0;
    async function assign(uid: string | null) {
      const mine = ++revision;
      if (!uid) { setAssignment(null); return; }
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${TUTORIAL_EXPERIMENT}:${uid}`));
      if (cancelled || revision !== mine) return;
      const subject = [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, "0")).join("");
      setAssignment({ arm: tutorialArmFromDigest(subject), subject, preview: false });
    }
    void (async () => {
      const auth = await getAuthInstance();
      if (!auth || cancelled) return;
      await ensureSignedIn();
      if (cancelled) return;
      const { onAuthStateChanged } = await import("@firebase/auth");
      if (cancelled) return;
      unsubscribe = onAuthStateChanged(auth, (user) => { void assign(user?.uid ?? null).catch(() => { if (!cancelled) setAssignment(null); }); });
    })().catch(() => { /* Home and play remain available if auth is unavailable. */ });
    return () => { cancelled = true; unsubscribe?.(); };
  }, []);
  return assignment;
}

const AssignmentContext = createContext<TutorialAssignment | null>(null);
export function useTutorialExperiment(): TutorialAssignment | null { return useContext(AssignmentContext); }

/** Retention includes returning directly to a table, not just visits to home. */
export function TutorialExperimentProvider({ children }: { children: ReactNode }) {
  const assignment = useAssignment();
  const pathname = usePathname();
  useEffect(() => {
    if (!assignment || assignment.preview || isNonAppPath(pathname)) return;
    const key = `zandar:tutorial_activity:${assignment.subject}`;
    const activity = () => {
      if (document.visibilityState !== "visible") return;
      let last: number | null = null;
      try { const v = localStorage.getItem(key); last = v === null ? null : Number(v); } catch { /* bez storage-a: šalji */ }
      const now = Date.now();
      if (!tutorialActivityDue(last, now)) return;
      try { localStorage.setItem(key, String(now)); } catch { /* ignore */ }
      track("tutorial_activity", { experiment: TUTORIAL_EXPERIMENT, arm: assignment.arm, subject: assignment.subject });
    };
    activity();
    document.addEventListener("visibilitychange", activity);
    let disposed = false;
    let removeNative: (() => void) | undefined;
    if (isNative) void import("@capacitor/app").then(async ({ App }) => {
      const handle = await App.addListener("appStateChange", ({ isActive }) => { if (isActive) activity(); });
      if (disposed) await handle.remove();
      else removeNative = () => { void handle.remove(); };
    }).catch(() => {});
    return () => { disposed = true; document.removeEventListener("visibilitychange", activity); removeNative?.(); };
  }, [assignment, pathname]);
  return createElement(AssignmentContext.Provider, { value: assignment }, children);
}

/** Once per mounted home/subject; use earliest exposure per subject for ITT analysis. */
export function useTutorialExposure(assignment: TutorialAssignment | null, playedGames: number): void {
  useEffect(() => {
    if (!assignment || assignment.preview) return;
    const expose = () => {
      if (document.visibilityState !== "visible") return;
      track("tutorial_exposed", {
        experiment: TUTORIAL_EXPERIMENT, arm: assignment.arm, subject: assignment.subject,
        played_games_before: playedGames,
      });
      document.removeEventListener("visibilitychange", expose);
    };
    if (document.visibilityState === "visible") expose();
    else document.addEventListener("visibilitychange", expose);
    return () => document.removeEventListener("visibilitychange", expose);
  }, [assignment, playedGames]);
}
