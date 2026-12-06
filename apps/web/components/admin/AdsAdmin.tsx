"use client";
import { useState, type ReactNode } from "react";
import { AD_PLACEMENTS, validateAdsConfig, type AdPlacement, type AdsConfig } from "@zandar/shared-types";
import { resolveApiBase } from "@/lib/platform";

/**
 * `/admin/oglasi` — upravljanje Android oglasima bez novog paketa
 * (docs/Specs/ANDROID_ADS_STAGING.md). Obrazac nad istim `AdsConfig` ugovorom;
 * server i dalje sve provjerava (`validateAdsConfig`), a na produkciji gasi nagrade.
 */
type Settings = { revision: number; config: AdsConfig; draft: AdsConfig; environment: string; available: boolean; history: { revision: number; at: number; note: string; config: AdsConfig }[] };
type Game = AdsConfig["games"][number];

const GAMES: { id: Game; name: string }[] = [
  { id: "zandar", name: "Žandar" }, { id: "raub", name: "Raub" }, { id: "bela", name: "Bela" }, { id: "poker", name: "Poker" }, { id: "remi", name: "Remi" },
];
const PLACEMENTS: Record<AdPlacement, { name: string; tip: string }> = {
  "IN-01": { name: "Oglas preko cijelog ekrana poslije brze partije", tip: "Pojavljuje se kad igrač poslije završene BRZE partije traži novi sto; sto se traži tek kad zatvori oglas. Nikad tokom partije, na revanšu privatnog stola, poslije izlaska ili prekinute partije. Koliko često: odjeljak 4." },
  "BN-01A": { name: "Traka (banner) na početnoj, ispod liste igara", tip: "Standardna traka 320×50 na kraju liste igara na početnoj. Ne može zajedno sa BN-01B." },
  "BN-01B": { name: "Traka (banner) na početnoj, između 2. i 3. igre", tip: "Ista traka, ali u sredini liste (samo ako postoje bar 3 igre). Vidljivija, pa i nametljivija. Ne može zajedno sa BN-01A." },
  "RW-01": { name: "Nagrada: podloga Aurora", tip: "Igrač dobrovoljno pogleda oglas i dobija podlogu Aurora na neko vrijeme. Samo staging i samo za testere." },
  "RW-02": { name: "Nagrada: ukrasni okvir avatara", tip: "Dobrovoljan oglas za ukrasni okvir na profilu. Samo staging i samo za testere." },
  "RW-03": { name: "Nagrada: novčići na kraju partije", tip: "Na rezultatu brze partije: novčići uz dobrovoljan oglas. Novčići su kozmetički i ne mogu se unovčiti. Samo staging i samo za testere." },
  "RW-04": { name: "Nagrada: vrijeme bez automatskih oglasa", tip: "Igrač pogleda oglas i neko vrijeme nema automatske oglase. Samo staging i samo za testere." },
};
const AUDIENCE: { id: AdsConfig["audience"]; name: string; tip: string }[] = [
  { id: "testers", name: "Samo testeri", tip: "Samo nalozi sa spiska „Testeri” ispod. Za provjeru prije puštanja." },
  { id: "all", name: "Svi igrači", tip: "Svi igrači u aplikaciji sa modulom oglasa (uz postotak i uslove ispod)." },
  { id: "registered", name: "Samo igrači sa nalogom", tip: "Samo registrovani (e-mail ili Google), ne gosti." },
  { id: "guests", name: "Samo gosti", tip: "Samo igrači bez naloga." },
];
const audienceName = (a: AdsConfig["audience"]) => AUDIENCE.find(x => x.id === a)?.name ?? a;
const split = (e: AdsConfig["experiment"]) => e.enabled ? `${e.id}: kontrola ${e.controlPercent} % · A ${e.aPercent} % · B ${100 - e.controlPercent - e.aPercent} %` : "isključen";

/** Mali „?" sa objašnjenjem: hover na računaru, dodir/fokus na telefonu. */
function Tip({ children }: { children: string }) {
  return <span className="ads-tip" tabIndex={0} role="note" aria-label={children} onClick={e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.focus(); }}>?<span className="ads-tip__bubble" aria-hidden="true">{children}</span></span>;
}
function Field({ label, tip, help, children }: { label: string; tip?: string; help?: ReactNode; children: ReactNode }) {
  return <div className="ads-field">
    <div className="ads-field__label"><span>{label}</span>{tip ? <Tip>{tip}</Tip> : null}</div>
    {children}
    {help ? <p className="ads-help">{help}</p> : null}
  </div>;
}
function Num({ value, min, max, onChange, suffix }: { value: number; min: number; max: number; onChange: (n: number) => void; suffix?: string }) {
  return <span className="ads-num"><input type="number" inputMode="numeric" min={min} max={max} step={1} value={Number.isFinite(value) ? value : ""}
    onChange={e => onChange(e.target.value === "" ? NaN : Math.trunc(Number(e.target.value)))} /><span>{suffix ? `${suffix} · ` : ""}{min}–{max}</span></span>;
}

/** Čitljiv spisak razlika uživo → obrazac. */
function describeChanges(live: AdsConfig, next: AdsConfig): string[] {
  const out: string[] = [];
  const onOff = (b: boolean) => (b ? "uključeno" : "isključeno");
  if (live.enabled !== next.enabled) out.push(`Oglasi: ${onOff(live.enabled)} → ${onOff(next.enabled)}`);
  for (const p of AD_PLACEMENTS) if (live.placements[p] !== next.placements[p]) out.push(`${p}: ${onOff(live.placements[p])} → ${onOff(next.placements[p])}`);
  if (live.audience !== next.audience) out.push(`Publika: ${audienceName(live.audience)} → ${audienceName(next.audience)}`);
  if (live.testers.join() !== next.testers.join()) out.push(`Testeri: ${live.testers.length} → ${next.testers.length}`);
  if (live.excluded.join() !== next.excluded.join()) out.push(`Izuzeti: ${live.excluded.length} → ${next.excluded.length}`);
  if (live.rolloutPercent !== next.rolloutPercent) out.push(`Postotak igrača: ${live.rolloutPercent} % → ${next.rolloutPercent} %`);
  if (live.minCompletedMatches !== next.minCompletedMatches) out.push(`Najmanje partija: ${live.minCompletedMatches} → ${next.minCompletedMatches}`);
  if (live.maxCompletedMatches !== next.maxCompletedMatches) out.push(`Najviše partija: ${live.maxCompletedMatches ?? "bez granice"} → ${next.maxCompletedMatches ?? "bez granice"}`);
  if (live.minVersion !== next.minVersion) out.push(`Najmanja verzija aplikacije: ${live.minVersion} → ${next.minVersion}`);
  if (live.games.join() !== next.games.join()) out.push(`Igre: ${live.games.join(", ") || "nijedna"} → ${next.games.join(", ") || "nijedna"}`);
  const i = live.interstitial, j = next.interstitial;
  const iText = (x: AdsConfig["interstitial"]) => `najviše ${x.dailyCap}/dan, razmak ${x.cooldownMinutes} min, svaka ${x.everyMatches}. partija, zaštita ${x.graceHours} h / ${x.graceMatches} partije`;
  if (JSON.stringify(i) !== JSON.stringify(j)) out.push(`Oglas poslije partije: ${iText(i)} → ${iText(j)}`);
  if (JSON.stringify(live.experiment) !== JSON.stringify(next.experiment)) out.push(`A/B test: ${split(live.experiment)} → ${split(next.experiment)}`);
  if (JSON.stringify(live.rewards) !== JSON.stringify(next.rewards)) out.push("Katalog nagrada promijenjen");
  return out;
}
function validationError(c: AdsConfig): string | null {
  try { validateAdsConfig(c); return null; } catch (e) { return e instanceof Error ? e.message : "Nevažeća konfiguracija"; }
}
const ids = (s: string) => s.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);

export function AdsAdmin() {
  const [token, setToken] = useState(""); const [state, setState] = useState<Settings | null>(null);
  const [cfg, setCfg] = useState<AdsConfig | null>(null);
  const [testersText, setTestersText] = useState(""); const [excludedText, setExcludedText] = useState("");
  const [rawJson, setRawJson] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState<{ text: string; tone: "ok" | "err" } | null>(null); const [note, setNote] = useState("");

  function load(s: Settings) {
    setState(s); setCfg(structuredClone(s.draft)); setTestersText(s.draft.testers.join("\n")); setExcludedText(s.draft.excluded.join("\n")); setRawJson(null);
  }
  async function api(action?: string, body: Record<string, unknown> = {}): Promise<Settings> {
    const res = await fetch(`${resolveApiBase()}/api/admin/ads`, {
      method: action ? "POST" : "GET", cache: "no-store",
      headers: { Authorization: `Bearer ${token.trim()}`, ...(action ? { "Content-Type": "application/json" } : {}) },
      ...(action ? { body: JSON.stringify({ action, ...body }) } : {}), signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 404) throw new Error("Pogrešan token (ili ADMIN_TOKEN nije postavljen na ovom serveru).");
    if (!res.ok) throw new Error(data.error ?? "Server nije odgovorio. Pokušaj ponovo.");
    return action ? await api() : data as Settings;
  }
  async function run(work: () => Promise<string>) {
    if (busy) return; setBusy(true); setMessage(null);
    try { setMessage({ text: await work(), tone: "ok" }); } catch (e) { setMessage({ text: e instanceof Error ? e.message : "Greška", tone: "err" }); }
    finally { setBusy(false); }
  }
  const loadConfig = () => run(async () => { load(await api()); return "Učitano."; });

  if (!state || !cfg) return <main className="ads-admin ph-no-capture">
    <header className="ads-admin__head"><h1>Android oglasi</h1></header>
    <p className="ads-help">Ovdje se oglasi u Android aplikaciji pale, gase i podešavaju bez novog paketa. Web nema oglase.</p>
    <section className="ads-card">
      <Field label="Admin token" tip="Vrijednost ADMIN_TOKEN iz Railway → servis → Variables (staging i produkcija imaju svaki svoj; ova stranica gađa server ovog weba). Ne čuva se nigdje.">
        <form className="ads-row" onSubmit={e => { e.preventDefault(); void loadConfig(); }}>
          <input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} placeholder="Zalijepi token" />
          <button className="ads-button ads-button--primary" disabled={busy || !token.trim()}>Učitaj</button>
        </form>
      </Field>
    </section>
    {message ? <p role="status" className={`ads-msg ads-msg--${message.tone}`}>{message.text}</p> : null}
  </main>;

  const live = state.config;
  const isProd = state.environment === "production";
  const form: AdsConfig = { ...cfg, testers: ids(testersText), excluded: ids(excludedText) };
  const error = validationError(form);
  const changes = describeChanges(live, form);
  const draftDiffers = JSON.stringify(state.draft) !== JSON.stringify(live);
  const liveOn = AD_PLACEMENTS.filter(p => live.placements[p]);
  const b = 100 - (cfg.experiment.controlPercent || 0) - (cfg.experiment.aPercent || 0);

  const save = (validated: AdsConfig) => api("draft", { revision: state.revision, config: validated, note: note || "nacrt" });
  const saveDraft = () => run(async () => {
    load(await save(validateAdsConfig(form)));
    return "Nacrt sačuvan. Igrači ga ne vide dok ga ne objaviš.";
  });
  const publish = () => run(async () => {
    const validated = validateAdsConfig(form);
    if (!window.confirm(`Objaviti na ${isProd ? "PRODUKCIJI (pravi igrači)" : state.environment.toUpperCase()}?\n\n${changes.join("\n") || "Bez promjena u odnosu na uživo."}`)) return "Objava otkazana.";
    const saved = await save(validated);
    load(await api("publish", { revision: saved.revision, note: note || "objava" }));
    setNote("");
    return "Objavljeno. Aplikacija je preuzima pri sljedećem osvježavanju (najkasnije za ~5 minuta).";
  });
  const kill = () => run(async () => {
    if (!window.confirm("Odmah isključiti SVE oglase za sve igrače?")) return "Otkazano.";
    load(await api("kill", { revision: state.revision, note: "kill switch" }));
    return "Svi oglasi isključeni. Aplikacije to preuzimaju za najviše ~5 minuta; oglas koji je već otvoren se završava normalno.";
  });
  const rollback = (rev: number) => run(async () => {
    if (!window.confirm(`Vratiti stanje iz verzije ${rev} i odmah ga objaviti?`)) return "Otkazano.";
    load(await api("rollback", { revision: state.revision, targetRevision: rev, note: `vraćena verzija ${rev}` }));
    return `Vraćeno stanje iz verzije ${rev}.`;
  });

  const set = (patch: Partial<AdsConfig>) => setCfg(c => c && ({ ...c, ...patch }));
  const setI = (patch: Partial<AdsConfig["interstitial"]>) => setCfg(c => c && ({ ...c, interstitial: { ...c.interstitial, ...patch } }));
  const setE = (patch: Partial<AdsConfig["experiment"]>) => setCfg(c => c && ({ ...c, experiment: { ...c.experiment, ...patch } }));
  const setR = (patch: Partial<AdsConfig["rewards"]>) => setCfg(c => c && ({ ...c, rewards: { ...c.rewards, ...patch } }));
  function togglePlacement(p: AdPlacement) {
    setCfg(c => {
      if (!c) return c;
      const placements = { ...c.placements, [p]: !c.placements[p] };
      if (p === "BN-01A" && placements[p]) placements["BN-01B"] = false;
      if (p === "BN-01B" && placements[p]) placements["BN-01A"] = false;
      return { ...c, placements };
    });
  }

  return <main className="ads-admin ph-no-capture">
    <header className="ads-admin__head">
      <h1>Android oglasi</h1>
      <span className={`ads-badge ${isProd ? "ads-badge--prod" : ""}`}>{isProd ? "PRODUKCIJA" : state.environment.toUpperCase()}</span>
    </header>

    <section className={`ads-card ads-live ${live.enabled ? "ads-live--on" : ""}`}>
      <div className="ads-live__main">
        <span className="ads-live__title">Uživo: {live.enabled ? "oglasi UKLJUČENI" : "oglasi ISKLJUČENI"}</span>
        <span>{live.enabled
          ? `Publika: ${audienceName(live.audience)}${live.audience === "testers" ? ` (${live.testers.length})` : ""} · ${live.rolloutPercent} % igrača · mjesta: ${liveOn.join(", ") || "nijedno"} · A/B ${split(live.experiment)}`
          : "Niko ne vidi oglase ni dijalog za saglasnost."}</span>
        <span className="ads-help">Verzija {state.revision} · {state.available ? "baza dostupna" : "server ne servira oglase (nema trajne baze)"}{draftDiffers ? " · postoji sačuvan nacrt koji nije objavljen" : ""}</span>
      </div>
      <button className="ads-button ads-button--danger" disabled={busy || !state.available || !live.enabled} onClick={() => void kill()}>Odmah isključi sve</button>
    </section>

    <p className="ads-help">Obrazac ispod počinje od sačuvanog nacrta. Izmijeni šta treba, provjeri „Objava” na dnu, pa objavi. Pređi mišem ili dodirni <b>?</b> za objašnjenje.</p>

    <section className="ads-card">
      <h2>1. Ko vidi oglase</h2>
      <label className="ads-switch">
        <input type="checkbox" checked={cfg.enabled} onChange={e => set({ enabled: e.target.checked })} />
        <span>Oglasi uključeni</span>
        <Tip>Glavni prekidač. Isključeno = niko ne vidi nijedan oglas, bez obzira na ostala polja. Ni dijalog za saglasnost (EU) se ne prikazuje.</Tip>
      </label>
      <Field label="Publika" tip="Kojoj grupi igrača se oglasi uopšte nude. Uslovi iz odjeljka 3 i postotak važe dodatno.">
        <div className="ads-choices">{AUDIENCE.map(a => <label key={a.id} className="ads-choice">
          <input type="radio" name="audience" checked={cfg.audience === a.id} onChange={() => set({ audience: a.id })} />
          <span>{a.name}</span><Tip>{a.tip}</Tip>
        </label>)}</div>
      </Field>
      <Field label="Testeri" tip="ID naloga (Firebase UID), jedan po redu. Igrač ga nalazi u aplikaciji: Profil → „Podaci za podršku”. Važi kad je publika „Samo testeri”; na stagingu testeri jedini dobijaju i nagrade."
        help={`${form.testers.length} na spisku (najviše 200).`}>
        <textarea className="ads-ids" rows={3} spellCheck={false} value={testersText} onChange={e => setTestersText(e.target.value)} placeholder="jedan ID po redu" />
      </Field>
      <Field label="Postotak igrača" tip="Od igrača koji ispunjavaju sve uslove, koliki dio dobija oglase. Isti igrač uvijek ostaje unutra ili vani (stabilno po nalogu). Za postepeno puštanje: 10 → 50 → 100."
        help="100 % = svi koji ispunjavaju uslove.">
        <Num value={cfg.rolloutPercent} min={0} max={100} suffix="%" onChange={n => set({ rolloutPercent: n })} />
      </Field>
    </section>

    <section className="ads-card">
      <h2>2. Gdje se oglasi prikazuju</h2>
      <div className="ads-choices ads-choices--column">{AD_PLACEMENTS.map(p => {
        const locked = p.startsWith("RW") && isProd;
        return <label key={p} className={`ads-choice ${locked ? "ads-choice--locked" : ""}`}>
          <input type="checkbox" checked={cfg.placements[p]} disabled={locked && !cfg.placements[p]} onChange={() => togglePlacement(p)} />
          <span><code>{p}</code> {PLACEMENTS[p].name}{locked ? " (na produkciji ugašeno)" : ""}</span>
          <Tip>{locked ? `${PLACEMENTS[p].tip} Na produkciji server nagrade uvijek gasi (odluka 5.12.2026), i kad su ovdje označene.` : PLACEMENTS[p].tip}</Tip>
        </label>;
      })}</div>
    </section>

    <section className="ads-card">
      <h2>3. Uslovi</h2>
      <div className="ads-grid">
        <Field label="Najmanje završenih partija" tip="Igrač ulazi u oglase (i u A/B grupu, i u EU dobija dijalog za saglasnost) tek kad završi ovoliko partija. Odluka vlasnika: 2.">
          <Num value={cfg.minCompletedMatches} min={0} max={1000000} onChange={n => set({ minCompletedMatches: n })} />
        </Field>
        <Field label="Najviše završenih partija" tip="Prazno = bez granice. Korisno za test samo na novim igračima." help="Prazno = bez granice.">
          <span className="ads-num"><input type="number" min={cfg.minCompletedMatches} value={cfg.maxCompletedMatches ?? ""} placeholder="—"
            onChange={e => set({ maxCompletedMatches: e.target.value === "" ? null : Math.trunc(Number(e.target.value)) })} /></span>
        </Field>
        <Field label="Najmanja verzija aplikacije" tip="versionCode aplikacije; starije verzije ne dobijaju oglase. 1.6.0 = 20 (prva sa pravim oglasima). Niže verzije nemaju produkcijske oglase u paketu.">
          <Num value={cfg.minVersion} min={16} max={100000} onChange={n => set({ minVersion: n })} />
        </Field>
      </div>
      <Field label="Igre" tip="Oglas poslije partije (IN-01) samo poslije ovih igara. Traka na početnoj ne zavisi od ovoga.">
        <div className="ads-choices">{GAMES.map(g => <label key={g.id} className="ads-choice">
          <input type="checkbox" checked={cfg.games.includes(g.id)} onChange={e => set({ games: e.target.checked ? [...cfg.games, g.id] : cfg.games.filter(x => x !== g.id) })} />
          <span>{g.name}</span>
        </label>)}</div>
      </Field>
      <Field label="Izuzeti igrači" tip="ID naloga koji NIKAD ne vide oglase, bez obzira na ostalo (npr. igrač koji se žalio)." help={`${form.excluded.length} na spisku.`}>
        <textarea className="ads-ids" rows={2} spellCheck={false} value={excludedText} onChange={e => setExcludedText(e.target.value)} placeholder="jedan ID po redu" />
      </Field>
    </section>

    <section className="ads-card">
      <h2>4. Oglas poslije partije (IN-01)</h2>
      <p className="ads-help">Preporuka za prave igrače: najviše 2 dnevno, razmak 20 min, svaka 2. partija, zaštita 24 h / 2 partije. Zaštita novog igrača važi i za trake.</p>
      <div className="ads-grid">
        <Field label="Najviše dnevno" tip="Najviše ovoliko oglasa preko cijelog ekrana po igraču dnevno. U A/B grupi A uvijek najviše 1.">
          <Num value={cfg.interstitial.dailyCap} min={0} max={100} onChange={n => setI({ dailyCap: n })} />
        </Field>
        <Field label="Najmanji razmak" tip="Najmanje vremena između dva oglasa preko cijelog ekrana (računa se i oglas sa nagradom). 0 = bez razmaka.">
          <Num value={cfg.interstitial.cooldownMinutes} min={0} max={1440} suffix="min" onChange={n => setI({ cooldownMinutes: n })} />
        </Field>
        <Field label="Svaka N-ta partija" tip="Oglas samo poslije svake N-te brze partije tog dana (1 = poslije svake, 2 = poslije druge, četvrte…).">
          <Num value={cfg.interstitial.everyMatches} min={1} max={100} onChange={n => setI({ everyMatches: n })} />
        </Field>
        <Field label="Zaštita novog igrača: sati" tip="Automatski oglasi (preko cijelog ekrana i traka) najranije ovoliko sati poslije prvog susreta igrača sa oglasima. Za prave igrače 24; 0 = bez čekanja, za provjeru sa testerima.">
          <Num value={cfg.interstitial.graceHours} min={0} max={8760} suffix="h" onChange={n => setI({ graceHours: n })} />
        </Field>
        <Field label="Zaštita novog igrača: partije" tip="Automatski oglasi (preko cijelog ekrana i traka) tek kad igrač ima VIŠE od ovoliko završenih partija.">
          <Num value={cfg.interstitial.graceMatches} min={0} max={1000} onChange={n => setI({ graceMatches: n })} />
        </Field>
      </div>
    </section>

    <section className="ads-card">
      <h2>5. A/B test</h2>
      <label className="ads-switch">
        <input type="checkbox" checked={cfg.experiment.enabled} onChange={e => setE({ enabled: e.target.checked })} />
        <span>A/B test uključen</span>
        <Tip>Igrači se trajno dijele u grupe. Kontrola nikad ne vidi automatske oglase, pa se poredi povratak i igranje (PLAN_ANALITIKA_OGLASA.md). Isključeno = svi koji ispunjavaju uslove su u grupi B.</Tip>
      </label>
      <div className="ads-grid">
        <Field label="ID testa" tip="Grupa igrača se pamti po ovom ID-ju. Novi omjer dok test traje traži novi ID (server inače odbija), da se postojeći igrači ne premještaju. Slova, brojevi, - i _.">
          <input value={cfg.experiment.id} onChange={e => setE({ id: e.target.value })} />
        </Field>
        <Field label="Kontrola (bez oglasa)" tip="Postotak igrača koji ne vide automatske oglase. Plan: 50 %.">
          <Num value={cfg.experiment.controlPercent} min={0} max={100} suffix="%" onChange={n => setE({ controlPercent: n })} />
        </Field>
        <Field label="Grupa A (najviše 1 dnevno)" tip="Postotak igrača sa najviše 1 oglasom preko cijelog ekrana dnevno. Plan: 0 % (dvije grupe zbog malog uzorka).">
          <Num value={cfg.experiment.aPercent} min={0} max={100} suffix="%" onChange={n => setE({ aPercent: n })} />
        </Field>
        <Field label="Grupa B (ostatak)" tip="Ostatak do 100 %, računa se sam. Oglasi po pravilima iz odjeljka 4.">
          <span className="ads-num"><strong>{Number.isFinite(b) && b >= 0 ? `${b} %` : "—"}</strong></span>
        </Field>
      </div>
    </section>

    <details className="ads-card">
      <summary><h2>6. Nagrade{isProd ? " (na produkciji ugašene)" : ""}</h2><Tip>Trajanje i cijene nagrada za RW-01–04. Na produkciji nemaju efekta dok nagrade ne budu puštene.</Tip></summary>
      <div className="ads-grid">
        <Field label="Aurora podloga" tip="Koliko sati traje podloga dobijena oglasom (RW-01)."><Num value={cfg.rewards.themeHours} min={1} max={168} suffix="h" onChange={n => setR({ themeHours: n })} /></Field>
        <Field label="Okvir avatara" tip="Koliko dana traje okvir (RW-02)."><Num value={cfg.rewards.frameDays} min={1} max={30} suffix="dana" onChange={n => setR({ frameDays: n })} /></Field>
        <Field label="Bez automatskih oglasa" tip="Koliko minuta bez automatskih oglasa (RW-04)."><Num value={cfg.rewards.noAdsMinutes} min={15} max={1440} suffix="min" onChange={n => setR({ noAdsMinutes: n })} /></Field>
        <Field label="Bonus novčići" tip="Novčići uz oglas na kraju partije (RW-03). Kozmetički, ne mogu se unovčiti."><Num value={cfg.rewards.bonusCoins} min={1} max={100} onChange={n => setR({ bonusCoins: n })} /></Field>
        <Field label="Cijena zlatnog okvira" tip="Koliko novčića košta zlatni okvir u Profilu."><Num value={cfg.rewards.goldFrameCoins} min={10} max={10000} onChange={n => setR({ goldFrameCoins: n })} /></Field>
      </div>
    </details>

    <section className="ads-card ads-publish">
      <h2>Objava</h2>
      {error ? <p className="ads-msg ads-msg--err">Ne može se sačuvati: {error}</p>
        : changes.length ? <><p>Šta se mijenja u odnosu na ono što je uživo:</p><ul>{changes.map(c => <li key={c}>{c}</li>)}</ul></>
        : <p className="ads-help">Obrazac je isti kao ono što je uživo.</p>}
      <Field label="Bilješka" tip="Kratko, zašto mijenjaš (npr. „test vlasnik”, „A/B za sve”). Vidi se u Historiji.">
        <input value={note} onChange={e => setNote(e.target.value)} maxLength={250} placeholder="npr. test vlasnik" />
      </Field>
      <div className="ads-row">
        <button className="ads-button ads-button--primary" disabled={busy || !!error || !state.available || changes.length === 0} onClick={() => void publish()}>Objavi uživo</button>
        <button className="ads-button" disabled={busy || !!error || !state.available} onClick={() => void saveDraft()}>Sačuvaj kao nacrt</button>
        <button className="ads-button" disabled={busy} onClick={() => load(state)}>Odbaci izmjene</button>
        <Tip>„Objavi uživo” sačuva i odmah primijeni; aplikacije je preuzimaju za najviše ~5 minuta. „Sačuvaj kao nacrt” čuva za kasnije, igrači ga ne vide. „Odbaci izmjene” vraća obrazac na sačuvan nacrt.</Tip>
      </div>
    </section>

    {message ? <p role="status" className={`ads-msg ads-msg--${message.tone}`}>{message.text}</p> : null}

    <details className="ads-card">
      <summary><h2>Historija i vraćanje</h2><Tip>Prije svake objave čuva se stanje koje je do tada bilo uživo (zadnjih 50). „Vrati” ga odmah objavljuje.</Tip></summary>
      {state.history.length === 0 ? <p className="ads-help">Još nema objava.</p> : <ul className="ads-history">{state.history.slice().reverse().map(h => <li key={h.revision}>
        <span><strong>Prije objave {h.revision}</strong> · {new Date(h.at).toLocaleString("bs-BA")} · {h.note || "bez bilješke"}<br />
          <span className="ads-help">{h.config.enabled ? `uključeno · ${audienceName(h.config.audience)} · ${AD_PLACEMENTS.filter(p => h.config.placements[p]).join(", ") || "bez mjesta"}` : "isključeno"}</span></span>
        <button className="ads-button" disabled={busy || !state.available} onClick={() => void rollback(h.revision)}>Vrati ovo</button>
      </li>)}</ul>}
    </details>

    <details className="ads-card">
      <summary><h2>Napredno: sirovi JSON</h2><Tip>Isti podaci kao obrazac, za kopiranje ili masovnu izmjenu. Izmjena ovdje ide u obrazac tek dugmetom ispod.</Tip></summary>
      <textarea className="ads-json" spellCheck={false} value={rawJson ?? JSON.stringify(form, null, 2)} onChange={e => setRawJson(e.target.value)} />
      <div className="ads-row">
        <button className="ads-button" disabled={rawJson === null} onClick={() => {
          try { const c = validateAdsConfig(JSON.parse(rawJson ?? "")); setCfg(c); setTestersText(c.testers.join("\n")); setExcludedText(c.excluded.join("\n")); setRawJson(null); setMessage({ text: "JSON prenesen u obrazac.", tone: "ok" }); }
          catch (e) { setMessage({ text: e instanceof Error ? e.message : "Neispravan JSON", tone: "err" }); }
        }}>Prenesi JSON u obrazac</button>
      </div>
    </details>
  </main>;
}
