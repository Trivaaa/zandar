"use client";

import * as Sentry from "@sentry/nextjs";
import NextError from "next/error";
import { useEffect } from "react";
import "./globals.css";
import { fontVars } from "./fonts";
import { isNative } from "@/lib/platform";
import { sr } from "@/lib/sr";

/**
 * Pad cijele stranice. Zamjenjuje root layout, pa sam nosi `<html>`, CSS i
 * fontove. Samo web: aplikacija zadržava Nextov ekran, jer u Capacitoru nema
 * tvrdog učitavanja rute (servira korijenski `index.html`).
 */
export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  if (isNative) {
    return (
      <html lang="en">
        <body>
          <NextError statusCode={0} />
        </body>
      </html>
    );
  }

  return (
    <html lang="bs" translate="no" className="h-full antialiased" style={fontVars}>
      <body className="min-h-full flex flex-col">
        <title>{sr.crash.title}</title>
        <main className="screen items-center justify-center gap-4 text-center">
          <h1 style={{ font: "400 1.75rem / 1.2 var(--font-display-stack)" }}>{sr.crash.title}</h1>
          <p className="max-w-xs" style={{ color: "var(--text-soft)" }}>
            {sr.crash.body}
          </p>
          <button
            type="button"
            className="home__cta w-full max-w-xs rounded-token-lg"
            onClick={() => window.location.reload()}
          >
            {sr.crash.reload}
          </button>
          {/* Tvrdo učitavanje namjerno: `Link` bi ostao u stanju koje je palo. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="flex min-h-12 items-center px-4 underline">
            {sr.crash.home}
          </a>
        </main>
      </body>
    </html>
  );
}
