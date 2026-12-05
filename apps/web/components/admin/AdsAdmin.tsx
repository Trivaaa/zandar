"use client";
import { useState } from "react";
import { AD_PLACEMENTS, defaultAdsConfig, validateAdsConfig, type AdsConfig } from "@zandar/shared-types";
import { resolveApiBase } from "@/lib/platform";

type Settings = { revision: number; config: AdsConfig; draft: AdsConfig; environment: string; available: boolean; history: { revision: number; at: number; note: string; config: AdsConfig }[] };
export function AdsAdmin() {
  const [token, setToken] = useState(""); const [state, setState] = useState<Settings | null>(null);
  const [draft, setDraft] = useState(JSON.stringify(defaultAdsConfig(), null, 2));
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [note, setNote] = useState("");
  async function request(action?: string, targetRevision?: number) {
    if (busy) return; setBusy(true); setMessage("");
    try {
      const config = action === "draft" || action === "validate" ? validateAdsConfig(JSON.parse(draft)) : undefined;
      const res = await fetch(`${resolveApiBase()}/api/admin/ads`, { method: action ? "POST" : "GET", headers: { Authorization: `Bearer ${token.trim()}`, ...(action ? { "Content-Type": "application/json" } : {}) }, ...(action ? { body: JSON.stringify({ action, revision: state?.revision ?? 0, config, targetRevision, note }) } : {}), signal: AbortSignal.timeout(10000) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Provjeri token i dostupnost servera.");
      if (action === "validate") setMessage("Konfiguracija je važeća. Sačuvaj nacrt, zatim objavi.");
      else {
        const loaded = action ? await fetch(`${resolveApiBase()}/api/admin/ads`, { headers: { Authorization: `Bearer ${token.trim()}` }, cache: "no-store" }).then(r => { if (!r.ok) throw new Error("Učitaj ponovo"); return r.json(); }) as Settings : data as Settings;
        setState(loaded); setDraft(JSON.stringify(loaded.draft, null, 2)); setMessage(action ? "Sačuvano." : "Učitano.");
      }
    } catch (e) { setMessage(e instanceof Error ? e.message : "Greška"); }
    finally { setBusy(false); }
  }
  function toggle(p: typeof AD_PLACEMENTS[number]) {
    try { const c = JSON.parse(draft) as AdsConfig; c.placements[p] = !c.placements[p]; if (p === "BN-01A" && c.placements[p]) c.placements["BN-01B"] = false; if (p === "BN-01B" && c.placements[p]) c.placements["BN-01A"] = false; setDraft(JSON.stringify(c, null, 2)); } catch { setMessage("Prvo ispravi JSON."); }
  }
  return <main className="ads-admin ph-no-capture">
    <h1>Android oglasi · staging</h1>
    <p>Konfiguracija mijenja samo staging. Produkcijsko serviranje je zaključano u ovoj verziji.</p>
    <label>Admin token <input type="password" autoComplete="off" value={token} onChange={e => { setToken(e.target.value); setState(null); }} /></label>
    <button className="ads-button" disabled={busy || !token.trim()} onClick={() => void request()}>Učitaj konfiguraciju</button>
    {state && <>
      <p>Server: <strong>{state.environment}</strong> · verzija {state.revision} · {state.config.enabled ? "UKLJUČENO" : "ISKLJUČENO"} · {state.available ? "trajna baza dostupna" : "serviranje zaključano"}</p>
      <button className="ads-button" disabled={busy || !state.available} onClick={() => void request("kill")}>Odmah isključi sve oglase</button>
      <h2>Nacrt</h2>
      <p>Dodaj Firebase UID iz staging Profila → Nagrade i oglasi → Staging dijagnostika u <code>testers</code>. Testne nagrade dostupne su samo tom spisku. Za oglase postavi <code>enabled: true</code> i izaberi placemente. Za automatske oglase i testeri prolaze 24 h / 2 partije zaštite.</p>
      <div className="ads-admin__actions">{AD_PLACEMENTS.map(p => <button key={p} type="button" className="ads-button" onClick={() => toggle(p)}>Prebaci {p}</button>)}</div>
      <label htmlFor="ads-config">Konfiguracija</label><textarea id="ads-config" spellCheck={false} value={draft} onChange={e => setDraft(e.target.value)} />
      <label>Razlog izmjene <input value={note} onChange={e => setNote(e.target.value)} maxLength={250} /></label>
      <div className="ads-admin__actions">
        <button className="ads-button" disabled={busy} onClick={() => void request("validate")}>Provjeri nacrt</button>
        <button className="ads-button" disabled={busy || !state.available} onClick={() => void request("draft")}>Sačuvaj nacrt</button>
        <button className="ads-button" disabled={busy || !state.available || draft !== JSON.stringify(state.draft, null, 2)} onClick={() => void request("publish")}>Objavi sačuvani nacrt</button>
      </div>
      <h2>Historija / rollback</h2>
      {state.history.slice().reverse().map(h => <div key={h.revision}>Verzija {h.revision} · {new Date(h.at).toLocaleString("bs-BA")} · {h.note} <button className="ads-button" disabled={busy || !state.available} onClick={() => void request("rollback", h.revision)}>Vrati ovu konfiguraciju</button></div>)}
    </>}
    <p role="status">{message}</p>
  </main>;
}
