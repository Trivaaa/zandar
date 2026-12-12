"use client";

import { useState } from "react";

import { resolveApiBase } from "@/lib/platform";

/**
 * `/admin/liga` — operater Sedmične Raub lige (discovery §4.5, §6.1). Isti
 * obrazac kao `/admin/oglasi`: Bearer `ADMIN_TOKEN`, ne čuva se nigdje; bez
 * tokena server vraća 404. Liga se pokreće SAMO ovdje — ništa je ne pokreće samo.
 */

type Participant = {
  uid: string;
  nickname: string;
  rank: number;
  used: number;
  points: number;
  email?: string;
  emailConsent: boolean;
  source: string;
  ranked: boolean;
};
type View = {
  status: string;
  league: { id: string; number: number; name: string; startsAt: number; endsAt: number; finalizedAt?: number } | null;
  participants: Participant[];
  signups: { uid: string; nickname: string; email?: string; emailConsent: boolean; createdAt: number }[];
  history: { id: string; number: number; winners: { nickname: string; points: number }[] }[];
  durable: boolean;
  graceMs: number;
};

const fmt = (ms: number) => new Intl.DateTimeFormat("sr-Latn", { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
const toLocalInput = (ms: number) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};

export function LeagueAdmin() {
  const [token, setToken] = useState("");
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [startsAt, setStartsAt] = useState(() => toLocalInput(Date.now()));
  const [days, setDays] = useState(7);

  async function api(body?: Record<string, unknown>): Promise<View> {
    const res = await fetch(`${resolveApiBase()}/api/admin/league`, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      headers: { Authorization: `Bearer ${token.trim()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 404) throw new Error("Pogrešan token (ili ADMIN_TOKEN nije postavljen na ovom serveru).");
    if (!res.ok) throw new Error(ERRORS[data.error as string] ?? data.error ?? "Server nije odgovorio.");
    return body ? api() : (data as View);
  }

  async function run(work: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ text: await work(), tone: "ok" });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : "Greška", tone: "err" });
    } finally {
      setBusy(false);
    }
  }

  async function downloadCsv() {
    const res = await fetch(`${resolveApiBase()}/api/admin/league?format=csv`, { headers: { Authorization: `Bearer ${token.trim()}` }, cache: "no-store" });
    if (!res.ok) throw new Error("Izvoz nije uspio.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `liga-${view?.league?.id ?? "prijave"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    return "CSV preuzet.";
  }

  /** Mejling lista jedne lige (`r1`…) ili prijava za sljedeću (`next`): CSV `email,nadimak`. */
  async function downloadEmails(id: string) {
    const res = await fetch(`${resolveApiBase()}/api/admin/league/emails?id=${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${token.trim()}` },
      cache: "no-store",
    });
    if (!res.ok) throw new Error("Izvoz mejlova nije uspio.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `liga-${id === "next" ? "prijave" : id}-mejlovi.csv`;
    a.click();
    URL.revokeObjectURL(url);
    return "Mejlovi preuzeti.";
  }

  const msg = message ? <p role="status" className={`ads-msg ads-msg--${message.tone}`}>{message.text}</p> : null;

  if (!view) {
    return (
      <main className="ads-admin ph-no-capture">
        <header className="ads-admin__head">
          <h1>Sedmična Raub liga</h1>
        </header>
        <section className="ads-card">
          <form
            className="ads-row"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                setView(await api());
                return "Učitano.";
              });
            }}
          >
            <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ADMIN_TOKEN" />
            <button className="ads-button ads-button--primary" disabled={busy || !token.trim()}>
              Učitaj
            </button>
          </form>
        </section>
        {msg}
      </main>
    );
  }

  const l = view.league;
  const running = l && l.finalizedAt === undefined;
  const ranked = view.participants.filter((p) => p.ranked);

  return (
    <main className="ads-admin ph-no-capture">
      <header className="ads-admin__head">
        <h1>Sedmična Raub liga</h1>
        <button className="ads-button" disabled={busy} onClick={() => void run(async () => (setView(await api()), "Osvježeno."))}>
          Osvježi
        </button>
      </header>
      {!view.durable ? <p className="ads-msg ads-msg--err">Server nema Firestore (FCM_SERVICE_ACCOUNT_JSON) — liga je samo u memoriji i nestaje restartom.</p> : null}
      {msg}

      <section className="ads-card">
        <h2>{l ? l.name : "Nijedna liga još nije pokrenuta"}</h2>
        {l ? (
          <p className="ads-help">
            Stanje: <strong>{view.status}</strong> · {fmt(l.startsAt)} – {fmt(l.endsAt)}
            {l.finalizedAt ? ` · zatvorena ${fmt(l.finalizedAt)}` : ` · zatvaranje ${Math.round(view.graceMs / 60_000)} min poslije roka`}
          </p>
        ) : null}
        <p className="ads-help">
          Učesnika: {view.participants.length} (u tabeli {ranked.length}) · prijava za sljedeću: {view.signups.length}
        </p>
        <div className="ads-row">
          <button className="ads-button" disabled={busy} onClick={() => void run(downloadCsv)}>
            Izvezi CSV (učesnici i prijave)
          </button>
          {running ? (
            <button
              className="ads-button"
              disabled={busy}
              onClick={() => {
                if (!window.confirm("Samo za provjeru: rok lige postaje SADA, a zatvaranje slijedi poslije grace perioda. Nastaviti?")) return;
                void run(async () => (setView(await api({ action: "end_now" })), "Rok je postavljen na sada."));
              }}
            >
              Završi odmah (QA)
            </button>
          ) : null}
        </div>
      </section>

      {!running ? (
        <section className="ads-card">
          <h2>Pokreni ligu #{(view.history[0]?.number ?? l?.number ?? 0) + 1}</h2>
          <p className="ads-help">Pokretanje upisuje sve prijave unaprijed (tačno jednom) i šalje im push na Android. Kampanju za ostale šalješ ručno.</p>
          <label className="ads-row">
            Početak
            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </label>
          <label className="ads-row">
            Trajanje (dana)
            <input type="number" min={1} max={31} value={days} onChange={(e) => setDays(Number(e.target.value))} />
          </label>
          <button
            className="ads-button ads-button--primary"
            disabled={busy || !(days >= 1 && days <= 31)}
            onClick={() => {
              const start = new Date(startsAt).getTime();
              if (!window.confirm(`Pokrenuti ligu od ${fmt(start)} na ${days} dana?`)) return;
              void run(async () => {
                setView(await api({ action: "launch", startsAt: start, durationMs: days * 86_400_000 }));
                return "Liga je pokrenuta.";
              });
            }}
          >
            Pokreni ligu
          </button>
        </section>
      ) : null}

      <section className="ads-card">
        <h2>Mejling liste</h2>
        <p className="ads-help">Adrese naloga po ligi (CSV: email, nadimak). Saglasnost za vijesti se ne traži — slanje uz pravni pregled.</p>
        {[
          ...(l ? [{ id: l.id, label: `${l.name}${running ? " (traje)" : ""}`, count: view.participants.filter((p) => p.email).length }] : []),
          ...view.history.filter((h) => h.id !== l?.id).map((h) => ({ id: h.id, label: `Liga #${h.number}`, count: null as number | null })),
          { id: "next", label: "Prijave za sljedeću ligu", count: view.signups.filter((s) => s.email).length },
        ].map((row) => (
          <div key={row.id} className="ads-row">
            <span>
              {row.label}
              {row.count !== null ? ` · ${row.count} adresa` : ""}
            </span>
            <button className="ads-button" disabled={busy} onClick={() => void run(() => downloadEmails(row.id))}>
              Izvezi mejlove
            </button>
          </div>
        ))}
      </section>

      <section className="ads-card">
        <h2>Učesnici</h2>
        <table className="lg-admin__table">
          <thead>
            <tr>
              <th>#</th>
              <th>Nadimak</th>
              <th>Bodovi</th>
              <th>Partije</th>
              <th>Izvor</th>
              <th>Mejl</th>
            </tr>
          </thead>
          <tbody>
            {view.participants.map((p) => (
              <tr key={p.uid}>
                <td>{p.ranked ? p.rank : "–"}</td>
                <td>{p.nickname}</td>
                <td>{p.points}</td>
                <td>{p.used}</td>
                <td>{p.source}</td>
                <td>{p.email ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}

const ERRORS: Record<string, string> = {
  already_running: "Liga već traje — nova se pokreće tek kad se ova zatvori.",
  no_league: "Nema lige koja traje.",
};
