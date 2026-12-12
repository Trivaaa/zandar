# Weekly Raub League — Discovery Report (draft for Product Owner review)

> **Status:** discovery complete, waiting for Product Owner review of the decisions in §7. No product code was changed. Source of truth: `kartaonica-weekly-raub-league-prd-v0.4.md` (same folder); brief: `kartaonica-weekly-raub-league-claude-discovery-brief.md`.
>
> Sources: repository audit (12.12.2026, `main` @ `88199a2`), `docs/` specs and changelog, PostHog production data (read-only queries). Facts are marked **[verified]** (read in code / measured) or **[inference]** (reading of code, not tested).

---

## 0. Executive summary

- **Feasible with almost no new systems.** The server already knows everything eligibility needs, in one place: `room.isPublic`, 4 seats, `startScore 21`, and per-player win/loss/abandon. The league becomes a thin layer on two existing hooks (match start, match end), plus a small Firestore store, one public read endpoint, an admin page copied from `/admin/oglasi`, and one in-process timer for automatic finalization.
- **Recommended UX: "Hybrid without a new tab".** Add a state-aware **league strip at the top of Home** (web and app, the slot where "Vrati se za sto" lives), a dedicated **`/liga` page**, and two Raub touchpoints: a line on the Raub card and a row on the Raub end-of-match screen. Push, newsletter and social links all deep-link to `/liga`. A 4th tab is not recommended for the MVP, because leagues run manually and the tab would sit empty between them.
- **The data supports 20 / 3–1–0, with caveats.** In the week of 30.11–6.12, **90 registered accounts** played public 4-player Raub to 21 (the pool that could enroll today). 18% of them reached 20 starts. The top simulated score was 38–46 points. The winner was unique in both simulated weeks, while ties are dense from 3rd place down. "~3 completed matches per day" is really **~3 starts per active day, ~2–2.4 completed**.
- **Abandonment is the main thing that will make players unhappy.** About 35% of public Raub starts end without a completed match (left, idle, disconnected). With "every start counts", many players will burn opportunities. The rules slide and the existing "Napusti partiju?" confirmation must carry this message.
- **Three conflicts with standing rules need your call** (§7): (1) the PRD's slide copy "bots count" breaks **HARD RULE 5**, which forbids the word "bot" in the UI; (2) a public table of strangers was an explicit non-goal in `SPEC_STATISTIKA` §3 and `SPEC_RANG` §5.7; (3) the web has **no push at all**, so on web the final-results push can only reach participants through the app.

---

## 1. Current product and codebase assessment

### 1.1 Navigation and Home [verified]

| Surface | Web | Android app |
|---|---|---|
| Home component | `apps/web/components/home/web/WebHome.tsx` (host `components/HomePage.tsx`) | `components/funnel/HomeScreen.tsx` → `components/home/GameList.tsx` |
| Top slot | `resumeSlot ?? WebAppStrip` (one slot) | `topSlot` (unused today) + `resumeSlot` |
| Game order | `HOME_ORDER` in `lib/games.ts`: **Raub is first** for new players; pinned or last-played game goes first | same |
| Bottom nav | `components/nav/TabBar.tsx`: Igraj · Prijatelji · Profil; desktop ≥960px uses `WebTopNav` on Home only | same TabBar |
| Strip patterns | `ResumeBar` (tinted strip + card fan), `SaveProfileStrip`, `PushPrompt` card | same + inline ad BN-01 between cards |

A 4th tab is technically possible (about 90px per tab at 360px). It would need changes to `TabBar.tsx`, `WebTopNav.tsx` and `NativeShell` `TAB_PATHS`.

### 1.2 Raub entry and match flow [verified]

- **Quick play** is one tap from the card (`playGameNow` → `lib/startQuickPlay.ts`). The server **always uses 4 seats** (`seatGameQuickPlay`, `apps/server/src/index.ts:1419-1537`). It matches other real players for 2s (`RAUB_MATCH_WINDOW_MS`), then fills the remaining seats with tier-2 bots.
- **Start score** is 21 by default (`RAUB_QUICK_START_SCORE`, `packages/game-core/src/raub/config.ts:77`). 11 can be chosen in Profil → Moje igre (`kartaonica:quickplay:raub`). Players are matched only with others who chose the same start score. In PostHog, 11 is under 1% of quick-play starts.
- **Private table** `/create?game=raub`: 2/3/4 seats, 11/21, bots possible. A private 4P/21 table looks identical to quick play except for **`room.isPublic`**, which is the only authoritative public/private flag (`rooms.ts:59`, set only in quick play at `index.ts:1522`).
- **Rematch** ("Revanš", host only, needs at least 2 humans) happens in the **same room**, so it stays public. It gets a new `matchId = ${room.id}-rematch-${ts}`.
- **Bug, outside league scope:** "Igraj ponovo" always sends `targetScore: 21` (`components/RoomScreen.tsx` ~628) and ignores a saved 11. It does no harm to the league, but it is wrong.
- **End screen:** `RaubMatchEnd` in `components/raub/RaubParts.tsx:630-729`. It shows place rows, `FriendOffer`, `MatchStatsRow` (waits up to 3s for the server's `stats:update`), Igraj ponovo / Revanš, and `PushPrompt match_end` on the app. Android shows the IN-01 interstitial only on "Igraj ponovo" or leaving a public table (`lib/ads.ts beforeNextMatch`).

### 1.3 Authoritative outcomes [verified]

- `apps/server/src/profile/outcomes.ts` `matchOutcomes()` classifies each human with a `uid`: **win** (place 1; Raub ties share place 1, `game-core/src/raub/match.ts:719-726`), **loss**, or **abandon** (left, AFK under 50% manual moves, `connectionStatus === "abandoned"`, i.e. the 10-minute solo pause expired).
- **The player who stays at a table abandoned by someone else gets no record at all** (`continue`, line 91). The same applies to a solo player who idled 10 minutes after a hand ("stalled") while still connected.
- `results/{matchId__uid}` is written idempotently (`exists:false`) **at match end only**. Nothing is written at start.
- **The match id is not unique over time:** the first match's id is the 6-hex room id, and room ids are reused after a room is deleted. [inference] A later match could therefore be silently dropped as a "duplicate".
- **Registered vs anonymous** is known only while a token is being verified (`auth/idToken.ts` → `/api/me.anonymous`). It is **not stored** on `Player` or on the profile.
- **`uid`** comes from a verified Firebase token at `/api/quickplay` and can be filled in later, mid-match, through `room:subscribe`.

### 1.4 Lifecycle facts that matter for scoring [verified]

| Situation | What happens today | Recorded as |
|---|---|---|
| Solo + 3 bots, presses Napusti | match abandoned immediately | abandon (`left`) |
| Solo disconnects mid-hand | 10-min pause, then abandoned | abandon (`away`) |
| Solo idles 10 min on "Sljedeća ruka" | abandoned (`stalled`) | **nothing** (still connected) |
| 2+ humans, one leaves | leaver can't return → vote → abandoned | leaver: abandon · **stayers: nothing** |
| <50% manual moves in a completed match | turned into abandoned | abandon (`afk`) |
| Server restart | rooms hydrate and continue (file snapshot) | n/a |
| Sweeper (12h idle / 1h after finish) | abandoned | stayers: nothing |
| Bot replacing a human mid-match | **never happens** in Raub (decision 3) | — |

### 1.5 Identity, push, email, feedback, admin, analytics [verified]

- **Accounts:** `components/account/AccountEntry.tsx` `useAccountEntry` (Google or e-mail). An anonymous guest links to the **same uid**. Registration always sets a unique nickname. **There is no `returnTo` mechanism:** e-mail registration always ends on `/profil`. Google sign-in stays on the current screen through a callback.
- **Push is Android only.** `pushEnabled = isNative && NEXT_PUBLIC_PUSH`, and there is no web push anywhere. `notifyUser(uid, msg, dedupeKey)` already sends to all of a uid's devices (`push/notify.ts`). It respects the `prefs.table` toggle and deduplicates in memory for 1h. Message types are a fixed union (`push/messages.ts`). Tap routing lives in `components/NativePush.tsx`. A new type plus a deep link needs a new AAB, and so does a new channel. Campaign pushes are sent by hand from the Firebase console (`reason=campaign`).
- **Email:** `mail/resend.ts` sends transactional mail only. The newsletter is a manual CSV → Resend Broadcast process (`docs/marketing/NEWSLETTER.md`). There is no segment sync.
- **Signups** (`_signups`, per email+topic, consent text id) have **no uid link**, so they are not a good fit for an account-linked league signup.
- **Feedback:** `POST /api/feedback` already takes the uid from the token, plus `context` and `topic`. `FeedbackForm` always shows kind, images and e-mail. A **custom title and a description-only mode do not exist** (gap: a small prop addition).
- **Admin:** `/admin/oglasi` (`components/admin/AdsAdmin.tsx`) offers a Bearer `ADMIN_TOKEN`, draft/publish/rollback and history, stored in Firestore `ads_${env}` with compare-and-set. It is the right template for a league operator page.
- **Periodic jobs** are in-process `setInterval(...).unref()`. They survive restarts because their state lives in files or Firestore (pattern: `push/scheduler.ts`).
- **Firestore client** is REST only: get, single-field EQUAL query, `commit` with preconditions and increments. **No range or composite queries.** Firestore quota is a known constraint (the 7.12 quota incident), so reads must be cached in memory.
- **Analytics:** server `match_started` / `match_ended` already carry `game, mode, player_count, human_count, start_score, is_winner, placement, left, afk, stalled, away`. Events are keyed by `guestId` (device), not uid. Production only. Event budget is about 750k/month (cap 1M), so league events must be low-volume.
- **Rules UI:** `RulesModal` plus per-game bodies, and the tutorial dialog (`components/home/TutorialDialog.tsx`, full-screen modal with dots, focus trap and back handler). **There is no carousel component.** A 3-slide rules sheet is a small new component that reuses the `.tutorial` modal shell.
- **Standings-like UI to reuse:** `.pk-card__list` rows (place, avatar, name, "ti", points; `data-first`/`data-me`), `ScoreTableSheet` (sticky header table), `FriendsList` rows with `Avatar`.

### 1.6 Prior decisions in docs that touch this feature

- `docs/Specs/SPEC_RANG.md` (draft, not approved): a monthly multi-game "Liga" ladder with Raub "saldo" scoring and a Mon–Sun `Europe/Sarajevo` week. It says **no stranger tables until ~500 weekly actives** and **only nicknamed accounts in tables**.
- `docs/Specs/SPEC_STATISTIKA.md` §3: "Javna globalna rang lista" is a non-goal. §9 defines the Raub saldo. `results/` was built "for the Liga later".
- **Interpretation:** the Weekly Raub League (PRD v0.4) is a different and simpler product. **Recommendation:** park `SPEC_RANG` and treat this as the first league product. Decision D18.

---

## 2. Data analysis and validation (PostHog, production, read-only)

**Sample:**
- Events: `match_started` + `match_ended`, `game=raub`, `mode=quick_play`, `player_count=4`, `start_score` 21 or missing (before ~3.12 the property did not exist; 11 is under 1%).
- Weeks: two complete weeks, 23–29.11 and 30.11–6.12 (Monday start, PostHog project timezone).
- Owner's person excluded.
- Unit = device (`distinct_id`), not account. A person with two devices counts twice.
- **Simulation assumption:** every player was "enrolled" at Monday 00:00. This is an upper bound on participation.
- Points: completed + `is_winner` = 3, completed non-win = 1, everything else = 0. Only the first 20 starts per player per week count.

### 2.1 Activity baseline

| Week | Players (devices) | Starts | Starts / player: P25 · P50 · P75 · P90 · P95 | Reach 20 | Reach 10 | Active days P50 / P90 |
|---|---:|---:|---|---:|---:|---|
| 23–29.11 (campaign spike) | 1,043 | 5,297 | 1 · 2 · 6 · 13 · 20 | 55 (5%) | 169 | 1 / 4 |
| 30.11–6.12 | 574 | 5,303 | 1 · 4 · 12 · 25 · 34 | 78 (14%) | 177 | 2 / 6 |

**Registered accounts only (`person.registered = true`, the realistic enrollment pool):**

| Week | Registered players | Starts | Starts / active day | Completed / active day | Starts P50 · P75 · P90 | Reach 20 | Capped score P50 · P90 · max |
|---|---:|---:|---:|---:|---|---:|---|
| 23–29.11 | 90 | 680 | 3.0 | 2.0 | 5 · 11 · 18 | 8 (9%) | 5 · 21 · 37 |
| 30.11–6.12 | 90 | 1,043 | 3.5 | 2.4 | 7 · 14 · 30 | 16 (18%) | 5 · 25 · 38 |
| 7–11.12 (partial week) | 95 | 764 | — | — | — | — | — |

- **Owner's "~3 completed per player per day":** the right reading is **~3 starts per active day**, of which **~2–2.4 are completed**. Most players are active 1–2 days a week, so 20 starts is a cap only for the most engaged ~15–18%. **The cap does not bind most players, and it does bind the heavy ones.** One device made 105 starts in the 30.11 week (171 uncapped points vs 35 capped).
- **Human tables are rare:** only ~5% of public Raub starts have 2 or more humans. The league will be played overwhelmingly against bots, which is allowed by the PRD.

### 2.2 Outcome mix (public 4P Raub, per player, 23.11–11.12)

| Outcome | Count | Share |
|---|---:|---:|
| Completed: win | 3,990 | 28% |
| Completed: non-win | 5,290 | 37% |
| Abandoned, own fault: `left` | 1,147 | 8% |
| Abandoned, own fault: `stalled` (solo idle 10 min) | 1,049 | 7% |
| Abandoned, own fault: `away` (solo disconnected >10 min) | 663 | 5% |
| Abandoned, no flag | 2,185 | 15% |
| AFK | 13 | ~0% |

The "no flag" rows are mostly from before the solo pause shipped on 1.12, plus players who stayed at abandoned multi-human tables. In the 7.12 week there were only 54 of them, so **outcome classification is now clean**.

**Implication:** about a third of league attempts would score 0. Win share among completed matches is ~43% (bots are fixed tier 2), so an average player who finishes all 20 scores about 0.43×3 + 0.57×1 ≈ **36.6 points**.

### 2.3 Simulated leaderboards (all devices enrolled, upper bound)

| | 23–29.11 | 30.11–6.12 |
|---|---|---|
| Top scores (pos 1–15) | 41, 40, 39, 37, 37, 36, 36, 35, 35, 34, 33, 32, 32, 32, 32 | 46, 44, 39, 39, 38, 38, 38, 38, 37, 37, 37, 36, 35, 35, 35 |
| Winner unique? | yes (1-point margin) | yes (2-point margin) |
| Ties | dense from 4th place down | 4-way tie at 38 (positions 5–8) |
| Volume vs capped | #1 had 36 starts | players with 70 and 105 starts finish 5th and 14th |

**Findings:**
1. **The cap works as intended:** extreme volume (70–105 starts) does not win.
2. **Ties are frequent in the middle of the table and possible at the top.** Scores move in 1- and 3-point steps with a 60 maximum, so shared ranks (1,2,2,4) and co-winners must be designed in from day one.
3. **There is a lot of luck:** the best bot beats the weakest only ~64% of the time (`SPEC_RANG` §1). The league measures "finish your matches + some skill", which matches the PRD's hypothesis.
4. **The participation potential is small:** ~90 registered public-Raub players per week today. A realistic first league is maybe 25–60 enrolled. The league is also a registration driver, since joining requires an account.

**Limitations:**
- Device ≠ account.
- Behavior will change once points matter (fewer abandons, more 21-point games).
- Ties among `is_winner` count as wins.
- Week boundary is the project timezone, not necessarily `Europe/Sarajevo`.
- `start_score` is assumed to be 21 when missing.
- Two weeks of data, one of them with a campaign spike.

Exact queries: Appendix A.

---

## 3. UX alternatives, flows and provisional wireframes

### 3.1 Integration models compared

| | A. Home-first card | B. Dedicated 4th tab "Liga" | C. Hybrid: Home strip + `/liga` page + Raub touchpoints, **no tab** (recommended) | D. Raub-anchored (league lives inside the Raub card and end screen) | E. Full hybrid: strip + 4th tab |
|---|---|---|---|---|---|
| Visibility | High on Home only | Medium (a tab label everyone sees, but needs a tap) | **High**: Home is where 100% of sessions start, plus push/deep links | Medium–high for Raub players, invisible to others | Highest |
| Navigation effort | 1 tap to `/liga` | 1 tap | 1 tap from strip, 0 from push/newsletter links | 1 tap from the Raub card | 1 tap |
| Between leagues | Card shows winners and "Prijavi se" | **Empty or "no league" tab most weeks**: leagues are manual, not continuous | Strip shows last winner + signup, then quietly hides after N days | Line on card | Tab still empty |
| Space (360×640) | Pushes game cards down ~80px | No cost on Home | ~56–64px strip (same as `ResumeBar`) | ~20px line on card | Both costs |
| Spectator conversion | Good | Weak (spectators rarely open tabs) | **Good**: state-aware CTA in the strip | Raub players only | Good |
| Impact on play / ads | Slight delay to the Raub card | None | Minimal; Raub card stays one tap | None | Slight |
| Build cost | Low | Medium (tab, routing, desktop header, back handling, AAB) | **Low–medium** | Low | Highest |
| Consistency with current UX | `ResumeBar` precedent | New paradigm for a periodic feature | Reuses the `ResumeBar` slot, `Sheet`, list rows | Fits game card | — |

**Recommendation: C.** It gives the visibility of A without permanently changing the navigation for a feature that runs only when you launch it. It also adds the Raub-specific touchpoints of D (card line + end-of-match row), where league players actually are. If leagues become continuous, promoting `/liga` to a tab later is cheap (E). The desktop web header (`WebTopNav`) gets a "Liga" link **only while a league is announced, active or recently finished**.

**Slot priority on Home:** when "Vrati se za sto" is showing, the league strip goes directly under it (both visible). The web `WebAppStrip` (Android browsers) yields to the league strip during an active league.

### 3.2 Home strip states (one component, server-driven state)

```text
NOT PARTICIPANT, ACTIVE          PARTICIPANT, ACTIVE              CAP REACHED
┌──────────────────────────────┐ ┌──────────────────────────────┐ ┌──────────────────────────────┐
│ [trophy] Sedmična Raub liga  │ │ [trophy] Raub liga · još 3d  │ │ [trophy] Raub liga · još 3d  │
│ Još 3 dana · 41 igrač        │ │ #5 · 18 bod. · 8/20 partija  │ │ #5 · 34 bod. · 20/20 ✓       │
│              [Pridruži se ›] │ │                   [Tabela ›] │ │                   [Tabela ›] │
└──────────────────────────────┘ └──────────────────────────────┘ └──────────────────────────────┘
ZERO ATTEMPTS: "Prijavljen si · 0/20 · Zaigraj prvu partiju ›"

FINISHED (shown ~3 days)         SIGNED UP FOR NEXT               NO LEAGUE, PAST WINNER
┌──────────────────────────────┐ ┌──────────────────────────────┐ ┌──────────────────────────────┐
│ [trophy] Liga #1 završena    │ │ [check] Prijavljen si za     │ │ [trophy] Pobjednik lige #1:  │
│ Pobijedio Mićo · Ti si #12   │ │ sljedeću Raub ligu           │ │ Mićo · 52 boda               │
│                [Rezultati ›] │ │ Javićemo kad počne.          │ │ [Prijavi se za sljedeću ›]   │
└──────────────────────────────┘ └──────────────────────────────┘ └──────────────────────────────┘
```

The strip hides when there is no league history and nothing is announced. "41 igrač" is optional (decision D10).

### 3.3 Raub card line (app `GameList`, web `WebGameCard`)

The existing subtitle slot gets one extra line, `Liga: #5 · 8/20` (participant) or `Liga u toku`. It is tappable and opens `/liga`. There is no second button, so the Igraj / Napravi sto layout is unchanged.

### 3.4 `/liga` page — participant (active)

```text
┌──────────────────────────────────────────┐
│ ‹  Sedmična Raub liga #1     [Pravila ⓘ] │
│    Do kraja: 3 dana 4 h                  │
│ ┌──────────────────────────────────────┐ │
│ │ Tvoja pozicija   Bodovi    Partije   │ │
│ │      #5            18       8/20     │ │
│ │ ████████░░░░░░░░░░░░  još 12 prilika │ │
│ └──────────────────────────────────────┘ │
│  #   Igrač              Partije  Bodovi  │
│  1   [av] Mićo           20/20     40    │
│  2   [av] Dragan         15/20     35    │
│  3   [av] Nikola         14/20     28    │
│  4   [av] Zoran          10/20     22    │
│  5   [av] Ti              8/20     18  ◄ │ highlighted (data-me)
│  6   [av] Jelena          9/20     18    │ shared rank shown as "5"
│  …                                       │
│ ── sticky "Ti #5 · 18" when scrolled away │
│ [            Zaigraj Raub            ]   │ sticky; forces 21, public
│ Prethodni pobjednici ›    Prijedlog ›    │
└──────────────────────────────────────────┘
```

- **Shared ranks:** 1, 2, 2, 4 (standard competition ranking). Equal scores are sorted by nickname only for display, with an "=" marker and no hidden tie-breaker.
- **"Partije" counts started attempts**, including a match in progress and abandoned ones. The detail sheet (tap on own card) splits them: "6 završeno · 1 napušteno · 1 u toku".
- **Zero attempts:** the card shows "Još nisi igrao ligašku partiju" instead of a rank. The row is not in the table until the first settled attempt (no minimum threshold).
- **Cap reached:** the card shows "Iskoristio si svih 20 prilika. Igraj dalje za zabavu — bodovi se više ne mijenjaju." The button changes to "Igraj Raub" (ordinary play).

### 3.5 `/liga` — spectator or guest (active)

Same table without the personal card. In its place:

```text
│ ┌──────────────────────────────────────┐ │
│ │ Misliš da možeš bolje?               │ │
│ │ Imaš svojih 20 partija do kraja lige.│ │
│ │ [ Pridruži se ligi ]  [ Pravila ]    │ │
│ └──────────────────────────────────────┘ │
```

### 3.6 Rules slider (3 slides) — new small component, `.tutorial` modal shell

```text
1/3  Sedmična Raub liga            2/3  Koje partije se računaju?     3/3  Svaka partija se računa!
     [calendar icon]                    ✓ Brza igra Rauba (Igraj)          Svaka partija koju započneš
     7 dana. 20 partija.                ✓ Sto za četvoro, od 21            troši 1 od 20 prilika.
     Igraj kad hoćeš.                   ✓ Bez obzira ko sjedi za stolom    +3  Pobijediš
     Skupljaj bodove —                  ✗ Privatni sto se ne računa        +1  Izgubiš, ali završiš
     najviše bodova pobjeđuje.          ✗ Partija od 11 se ne računa        0  Napustiš — prilika je
                                                                               izgubljena
                                                                           Zato uvijek igraj do kraja!
[Zatvori]      [Dalje ›]           [‹ Nazad]      [Dalje ›]          [‹ Nazad]  [Razumijem / Pridruži se]
```

- **Slide 2 deliberately does not say "botovi"** (HARD RULE 5). "Bez obzira ko sjedi za stolom" plus the absence of any requirement carries the meaning. Decision D11.
- **Slide 3 matches your screenshot**, plus the missing line "Svaka partija koju započneš troši 1 od 20 prilika". Your draft only said that abandoning loses an opportunity.
- **Presentation:**
  - Auto-opens **once**, the first time a person taps "Pridruži se" or "Prijavi se". The last button then performs the action, so reading and joining is one flow.
  - Always available from "Pravila ⓘ" on `/liga` and from the strip's detail sheet, for guests, participants and capped players.
  - Never opens during a match.
  - Closing returns to the origin.
  - Large type, works with swipe or buttons, Android back closes it.

### 3.7 Key flows

**F1 — Guest discovers and joins (active league)**

1. Home strip "Pridruži se" → rules slides (first time) → last slide: "Pridruži se".
2. Account sheet: "Za ligu ti treba nalog — da te nađemo u tabeli i javimo kad počne." [Google] [E-mail]. Uses `useAccountEntry`. The anonymous uid is linked, so progress and the nickname survive.
3. A league intent is stored in sessionStorage, e.g. `kartaonica:intent=league_join:<id>`. Google returns in place. E-mail registration ends on `/profil` today, so a small change sends it to `/liga?join=1` when an intent exists.
4. Server enrollment check (registered, league active) → confirmation: "U ligi si! Imaš 20 partija do <dan, sat>."
5. Push prompt (§3.8) → `/liga` with an "Zaigraj Raub" emphasis.

**F2 — Registered user joins:** strip → slides (first time) → enrolled → push prompt. Three taps.

**F3 — Participant plays:** "Zaigraj Raub" → normal quick-play table, **forced to 21** even if the saved preference is 11 → the end screen shows a league row under `MatchStatsRow`:

```text
│ Raub liga: +3 boda · 9/20 · #4  ›│   (appears only after the server settles the attempt)
```

- Cap reached: "Raub liga: 20/20 — sve prilike iskorištene".
- Enrolled player at an 11-point table: "Partija od 11 se ne računa za ligu".
- "Igraj ponovo", the ad sequence and Revanš are unchanged.
- No modal, no extra step.

**F4 — Abandon:** the existing "Napusti partiju?" confirmation (`B1`) gets one line for enrolled players: "Ova partija se računa za ligu — ako izađeš, dobijaš 0 i gubiš priliku." No new dialog (decision D14).

**F5 — League ends:** automatic finalization → results push (Android) → `/liga/<id>` final results:

```text
│ Sedmična Raub liga #1 · ZAVRŠENA          │
│        [trophy]  Mićo · 52 boda           │  co-winners: "Mićo i Dragan · 52 boda"
│  1 Mićo 52 · 2 Dragan 48 · 3 Nikola 46    │
│  [Cijela tabela ›]                         │
│ ┌ Tvoj konačni rezultat ─────────────────┐│  spectator: block omitted
│ │ #12 · 32 boda · 18/20                  ││  zero-match participant:
│ └────────────────────────────────────────┘│   "Nisi odigrao nijednu ligašku partiju"
│ Vidimo se u sljedećoj ligi?                │
│ [ Prijavi se za sljedeću ligu ]            │  → signed-up state after tap
│ Prethodni pobjednici ›                     │
│ Kako možemo poboljšati ligu? ›             │
```

**F6 — Next-league signup:** "Prijavi se za sljedeću ligu" → account (if guest, the same intent return as F1) → server stores an account-linked signup → "Prijavljen si! Javićemo kad počne. Ne moraš se ponovo prijavljivati." → push prompt → later a "Odjavi me" link. **At manual launch** the signup becomes an enrollment with 20 opportunities, the player gets a launch push, and the strip shows the participant state on next open.

**F7 — Feedback:** "Kako možemo poboljšati ligu?" → `FeedbackForm` in a new `variant="league"`:
- Title "Kako možemo poboljšati Raub ligu?"
- Only the text field.
- Kind fixed to `idea`, `topic: "liga"`, `context: "league:<id>"`.
- Uid from the token; e-mail is already known from the account.
- The existing operator export applies.

### 3.8 Push-permission states after enrollment or signup (AC-47)

| State | What the user sees |
|---|---|
| App, permission granted | "✓ Obavještenja su uključena — javićemo ti rezultate." |
| App, not yet asked / soft | `PushPrompt` card with league copy, "Uključi obavještenja" (existing `pushAsk` logic) |
| App, denied | "Obavještenja su isključena. Ligu prati ovdje." + link to settings (existing Obavještenja row) |
| Web (no push exists) | "Na webu ne šaljemo obavještenja. Rezultate vidiš ovdje" + "Otvori u aplikaciji" on Android browsers (`AppOffer` pattern) |

None of these states blocks participation.

---

## 4. Technical feasibility and dependencies (proposal, for approval)

### 4.1 Eligibility (pure function, server)

`isLeagueMatch(room) = room.game === "raub" && room.isPublic === true && room.raub.seats.length === 4 && room.raub.rules.startScore === 21`

A player gets an attempt when their **`uid` was present at match start**, they are enrolled in the active league, `startedAt ∈ [max(enrolledAt, league.startsAt), league.endsAt)`, and fewer than 20 attempts have been used. Bots and guests without a uid never get an attempt.

### 4.2 Hooks: reuse, no new engine

- **Start:** `RaubTables.start` → `deps.onMatchStarted` (`raub/table.ts:217`) → `index.ts emitMatchStarted`. Add `league.onMatchStarted(room)`, which **reserves** attempts.
- **End:** `index.ts emitMatchEnded` already computes `matchOutcomes`. Add `league.onMatchEnded(room, outcomes)`, which **settles** attempts: win 3 / loss 1 / abandon 0 / void (§5).
- **Attempt key** (own, not `matchId`): `${room.id}:${raub.matchId}:${raubTelemetry.startedAt}`. This avoids the room-id reuse collision.
- **Fail-safe:** if Firestore is down at start, nothing is reserved and that match simply doesn't count. Never penalize the player for an infrastructure failure. End-settlement retries a few times. An attempt left "open" at finalization is settled per §5 D5.

### 4.3 Storage (Firestore, server-only, existing REST client)

| Doc | Content |
|---|---|
| `leagues_${env}/{leagueId}` | name "Sedmična Raub liga #N", game, frozen rules `{cap 20, win 3, loss 1, abandon 0, eligibility}`, `startsAt`, `endsAt`, `launchedAt`, `finalizedAt`, `winners[]`, final standings snapshot (inline array; ~300 rows fit easily) |
| `league_entries_${env}/{leagueId__uid}` | `leagueId`, `uid`, nickname + avatar (snapshot), `enrolledAt`, `source: active\|advance`, `attempts[≤20]: {key, startedAt, state, points}`, `points`, `used`, `finalPushAt?` |
| `league_signups_${env}/{uid}` | `email` (from verified token claim), `createdAt`, `status: pending\|converted\|cancelled`, `leagueId?` |

- **Concurrency:** per-entry write with an `updateTime` precondition plus retries (the existing profile-stats pattern). The attempt key is unique inside the array, which makes the write idempotent (AC-13).
- **Reads:** standings come from one single-field query (`leagueId == X`), **cached in server memory** and refreshed on every attempt write. Public views never hit Firestore. This matters given the Firestore quota.
- Railway runs a single instance, so the in-memory cache is consistent.

### 4.4 API

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/league/current` | public (rate-limited) | state (`none\|announced\|active\|finished`), dates, standings `{rank, nickname, avatar, used, points}`, last winners |
| `GET /api/league/me` | token | own entry, used/remaining, signup status |
| `POST /api/league/join` | token, **non-anonymous** | enroll in active league (idempotent) |
| `POST /api/league/signup` / `DELETE` | token, non-anonymous | next-league signup / cancel |
| `GET /api/league/:id` | public | finalized results (deep-link target) |
| `/api/admin/league` | Bearer `ADMIN_TOKEN` | create, launch (activates pending signups exactly once + launch push), view, export participants/signups CSV |

Plus a socket event `league:update` to the player at the table after settlement, the same pattern as `stats:update`.

### 4.5 Lifecycle and operator

- **States:** Draft (admin only) → Active (launched) → Finished. "Announced" means a launched league with a future `startsAt`: it shows the date, and "Pridruži se" enrolls immediately. Pre-launch timing is decision D8.
- **Manual creation and launch only.** There is no scheduler that creates leagues. A guard prevents two active or announced leagues at once (AC-24, AC-44).
- **Automatic close:** an in-process 60s interval, like `push/scheduler.ts`. Once `now ≥ endsAt + grace` it finalizes with a precondition on `finalizedAt`, so it is restart-safe and double-run-safe. Then the **results push** goes per participant with a dedupe stamp `finalPushAt` (AC-27, AC-48).
- **Admin page** `/admin/liga`: a copy of `AdsAdmin` (web only, `page.web.tsx`).
- **New dependency on account deletion:** the existing deletion flow must remove league entries and signups (or anonymize them in finalized snapshots).

### 4.6 Client work (after approval)

- **Web:**
  - `/liga` and `/liga/[id]` pages, the Home strip, the Raub card line, the end-screen row (copying `MatchStatsRow`).
  - Rules slider, auth intent return, `FeedbackForm` league variant, a leave-confirmation line, and a `?liga=1` start that forces 21.
  - `/dev/liga?s=…` harness.
- **App:** the same UI, plus push type `league` routed in `NativePush` to `/liga` or `/liga/<id>`. This ships with **a new AAB (versionCode 24+)**.
  - Older app versions still show the strip and the page, because both are server-driven web UI in the bundle. But they only get those from the new bundle, so **all app UI needs the new AAB**.
  - A league push on an old app opens the app without the deep link. Exact fallback to be verified in `NativePush`.

### 4.7 Analytics (low volume, production only, existing `track()`)

- **Client:** `league_viewed{surface, state, participant}`, `league_rules_opened{source}` + `league_rules_completed`, `league_join_started{auth}`, `league_final_result_viewed`, `league_feedback_submitted`.
- **Server:** `league_joined{league_id, source}`, `league_attempt_settled{league_id, outcome, points, used}`, `league_cap_reached`, `league_next_signup`, `league_signup_activated`, `league_finalized`. Push opens via existing `push_opened` with `reason=league_launch|league_final`.
- **Estimated volume:** under 5k events per league week.
- Newsletter and social links: `utm_source=newsletter|facebook`, `utm_campaign=raub_liga_1`, landing on `/liga`.

### 4.8 Effort sense (rough, for planning only)

Server ≈ 3–4 days with tests; web UI ≈ 4–5 days; app wiring + AAB ≈ 1 day; admin page ≈ 1 day; copy, runbook, QA ≈ 1–2 days.

---

## 5. Edge cases, risks and proposed policies

| # | Case | Proposed policy (needs approval where marked D-x) |
|---|---|---|
| 1 | Player leaves / AFK / solo idle 10 min (`stalled`) / solo disconnect >10 min (`away`) | **0 points, attempt consumed** (attributable) |
| 2 | Player stays, match ends abandoned because another human left / vote / sweeper | **Void: attempt refunded, 0 points**, listed as "prekinuta". Not the player's fault; ~5% of tables have 2+ humans. **D4** |
| 3 | Disconnect within grace, reconnects | nothing special; the match continues normally |
| 4 | Match starts before enrollment | never counts, even if it ends after enrollment (AC-45) |
| 5 | Match starts before the deadline, ends after | counts by start time; settled until `endsAt + 2h` grace (Raub P90 31 min; pauses ≤15 min); still open then → 0 consumed. **D5** |
| 6 | Rematch in a public room | counts (still public 4P/21, new start). **D6** |
| 7 | Saved preference 11 | doesn't count; league CTAs force 21; note on the end screen. **D7** |
| 8 | Two devices, two simultaneous matches | both count, in start order, until 20 |
| 9 | Duplicate end events, restarts, retries | attempt key + precondition → exactly once (AC-13) |
| 10 | uid only arrives mid-match | doesn't count (uid required at start); current clients send the token at `/api/quickplay` |
| 11 | Player capped, others at the table still eligible | independent per player (AC-11) |
| 12 | Tie at the top | shared rank 1, co-winners named together (AC-29). **D9** |
| 13 | Participant deletes account | entry removed; finalized snapshot shows "Izbrisan nalog" |
| 14 | **[inference] Rematch re-seats a human who left after `match_finished`** and auto-plays them, so they'd lose an attempt | **verify before launch** and fix in `RaubTables.rematch` if confirmed |
| 15 | **Raub rules or bot-tier change during an active league** (Raub has had 39 rule decisions) | freeze Raub gameplay deploys during an active league; store `rules_version` per attempt. **D15** |
| 16 | Alternate accounts / arranged public matches | low incentive (max 3 vs 1 per match, no prizes); arrangement needs 4 humans hitting the same 2s window; monitor `opponents` in `results/`; no new mitigation for the MVP |
| 17 | Bot leak (HARD RULE 3/5) | league UI never shows opponents; copy never says "bot"; attempt docs and `opponents` stay server-only |
| 18 | Small field (~25–60) looks empty | optional: hide the participant count (D10); the strip uses "još N dana" instead |
| 19 | Firestore quota | in-memory standings cache; about 2 writes per attempt; no per-view reads |
| 20 | Web has no push | AC-48 is met for Android; web gets in-app state, plus email via the manual newsletter (subject to D12) |

---

## 6. Communication, operations and acquisition

### 6.1 Software vs manual work

| Moment | Built (automatic) | Manual (operator) |
|---|---|---|
| Launch | `/admin/liga` create + Pokreni; pending signups activated once; launch push to them | Firebase console campaign push to all players (existing process); Resend newsletter from the admin CSV export; social post + boost (approval & budget) |
| During | standings, strip, end-of-match row | none required; **daily progress push deferred** to a separate spec (AC-32/33) |
| End | finalization + publication + results push to all participants (incl. zero-match) | final newsletter (owner); review feedback export |
| Between | winners + signup CTA, signup list in admin | decide the next launch |

Expected operator time per league: ~30–45 min, mostly marketing.

### 6.2 Consent and email

Registration is not marketing consent. Proposal: the enrollment and signup screen has an **optional** checkbox, "Javite mi mejlom vijesti o ligi". Only those accounts go into the league newsletter segment (CSV from admin → Resend). Decision D12, with legal review for HR/SI.

---

## 7. Open product decisions for your approval

| ID | Decision | Recommended default | Tradeoff |
|---|---|---|---|
| **D1** | Placement model | **C: Home strip + `/liga` + Raub card line + end-of-match row; no 4th tab** (desktop header link only while relevant) | A tab is more permanent but empty between manual leagues |
| **D2** | Platforms and release | Server first, then web and app together; app UI needs AAB vc 24+ | Web-first is faster, but Android is the main audience |
| **D3** | "Registered account" | Email/Google only (PRD) | Nicknamed guests would double the pool, but give no email or durable identity; registration is part of the value |
| **D4** | Stayer at a table abandoned by someone else / technical abandonment | **Void + refund attempt** | Alternative "0 + consumed" is simpler to explain but punishes the innocent |
| **D5** | Deadline | Count by start time; settle until `endsAt + 2h`; open → 0 | Longer grace delays results |
| **D6** | Rematch counts | Yes | — |
| **D7** | 11-point games | Don't count; league CTAs force 21; show "ne računa se" | — |
| **D8** | Pre-launch enrollment | Signups always go to a pending pool; optional announced date; launch activates | A separate announced state adds UI states |
| **D9** | Ranks and winners | 1,2,2,4; co-winners shown together; no minimum; unranked until first settled attempt | — |
| **D10** | Public scoreboard | Everyone (incl. guests, web) sees nickname + avatar + partije + bodovi; **hide total participant count** | Conflicts with the earlier `SPEC_STATISTIKA` §3 non-goal; PRD v0.4 overrides it, please confirm |
| **D11** | Rules copy | **Never "botovi"** (HARD RULE 5): "Bez obzira ko sjedi za stolom" | Replaces PRD slide 2 wording |
| **D12** | League emails | Optional consent checkbox at enrollment/signup | Without it, the league newsletter segment can't be used |
| **D13** | Push channel | New push type `league` (Android, AAB); web shows "unsupported" state with app offer | — |
| **D14** | Leave confirmation | Add one league line to the existing "Napusti partiju?" dialog | Not a new interruption |
| **D15** | Gameplay freeze | No Raub rule / bot-tier deploys during an active league | Slows Raub iteration for 7 days |
| **D16** | Naming | "Sedmična Raub liga #1", numbering continues | — |
| **D17** | Signup cancellation | "Odjavi me" in the signed-up state; account deletion removes all league data | — |
| **D18** | `SPEC_RANG` | Park it; the Weekly Raub League is the first league product | — |
| **D19** | Usability check | 5 real players walk through the 3 slides and explain the rules before launch | Not possible inside discovery |

### PRD discrepancies flagged (PRD unchanged)

1. "Bots count" copy vs HARD RULE 5 (D11).
2. Public stranger leaderboard vs earlier owner non-goal (D10).
3. "3 completed/day" is really ~3 starts/day, 2–2.4 completed.
4. No web push, so AC-34/47/48 are Android-only for push.
5. Description-only feedback needs a small `FeedbackForm` variant.
6. No auth return-to-intent today (small addition).
7. Newsletter segments are manual CSV, not synced.
8. `results/` is written only at match end and skips stayers, so league attempts need their own start-time record.

### AC traceability (where each group is addressed)

| AC | Section |
|---|---|
| AC-01–04, AC-10–11 | §4.1 |
| AC-05–06, AC-45–46 | §3.7 F1/F2/F6, §4.4 |
| AC-07–09, AC-12–13 | §4.2–4.3, §5 |
| AC-14–17 | §3.4, D9/D10 |
| AC-18, AC-30, AC-51 | §3.1–3.3 |
| AC-19–20 | §3.6 |
| AC-21–23, AC-49, AC-52–54 | §3.5, §3.7 F5/F6, §4.4–4.5 |
| AC-24–27, AC-44 | §4.5 |
| AC-28–29 | §3.7 F5 |
| AC-31–36, AC-50 | §6 (daily push deferred) |
| AC-37 | F7 |
| AC-38, AC-43 | F3, §4.2 |
| AC-39–40 | §4.2, §4.7 |
| AC-41 | out of MVP |
| AC-42 | this review |
| AC-47–48 | §3.8, §4.5 |

---

## 8. Next steps

After your review: revise this document with your decisions on D1–D19, then write `weekly-raub-league-technical-spec.md` and `weekly-raub-league-implementation-plan.md`, mapped to the acceptance criteria. Nothing is implemented before that approval.

---

## Appendix A — PostHog queries used in §2 (HogQL, production, read-only, 12.12.2026)

**A1. Raub starts by week, mode, seats and start score**

```sql
SELECT toStartOfWeek(timestamp, 1) AS wk, properties.mode AS mode, properties.player_count AS pc,
       properties.start_score AS ss, count() AS starts, uniq(distinct_id) AS players
FROM events
WHERE event = 'match_started' AND properties.game = 'raub'
  AND timestamp >= toDateTime('2026-11-09 00:00:00') AND timestamp < toDateTime('2026-12-12 00:00:00')
GROUP BY wk, mode, pc, ss ORDER BY wk, starts DESC
```

**A2. Outcome classes of public Raub (per player)**

```sql
SELECT properties.end_reason AS er, properties.is_winner AS w, properties.left AS l, properties.afk AS afk,
       properties.stalled AS st, properties.away AS aw, count() AS n
FROM events
WHERE event = 'match_ended' AND properties.game = 'raub' AND properties.mode = 'quick_play'
  AND timestamp >= toDateTime('2026-11-23 00:00:00') AND timestamp < toDateTime('2026-12-12 00:00:00')
GROUP BY er, w, l, afk, st, aw ORDER BY n DESC
```

**A3. League simulation (first 20 starts per device per week, 3–1–0).** A4 adds `row_number() OVER (PARTITION BY wk ORDER BY cap_pts DESC)` on `pw` for the top 15; A5 adds `any(toString(person.properties.registered))` to split registered accounts.

```sql
WITH starts_t AS (
  SELECT distinct_id AS pid, toString(properties.match_id) AS mid, min(timestamp) AS ts
  FROM events
  WHERE event = 'match_started' AND properties.game = 'raub' AND properties.mode = 'quick_play'
    AND toFloat(properties.player_count) = 4
    AND (properties.start_score IS NULL OR toFloat(properties.start_score) = 21)
    AND timestamp >= toDateTime('2026-11-23 00:00:00') AND timestamp < toDateTime('2026-12-07 00:00:00')
    AND toString(person_id) NOT LIKE 'c0b97962%'
  GROUP BY pid, mid),
ends_t AS (
  SELECT distinct_id AS pid2, toString(properties.match_id) AS mid2,
         max(multiIf(properties.end_reason = 'completed' AND properties.is_winner = true, 3,
                     properties.end_reason = 'completed', 1, 0)) AS pts
  FROM events
  WHERE event = 'match_ended' AND properties.game = 'raub' AND properties.mode = 'quick_play'
    AND timestamp >= toDateTime('2026-11-23 00:00:00') AND timestamp < toDateTime('2026-12-08 00:00:00')
  GROUP BY pid2, mid2),
joined_t AS (
  SELECT starts_t.pid AS pid, toStartOfWeek(starts_t.ts, 1) AS wk, starts_t.ts AS ts,
         ends_t.pts AS pts, ends_t.mid2 AS mid2
  FROM starts_t LEFT JOIN ends_t ON starts_t.pid = ends_t.pid2 AND starts_t.mid = ends_t.mid2),
ranked_t AS (
  SELECT pid, wk, ts, coalesce(pts, 0) AS p, if(mid2 = '' OR mid2 IS NULL, 1, 0) AS miss,
         row_number() OVER (PARTITION BY pid, wk ORDER BY ts) AS rn
  FROM joined_t),
pw AS (
  SELECT pid, wk, count() AS n_starts, sumIf(p, rn <= 20) AS cap_pts, sum(p) AS unl_pts,
         countIf(rn <= 20 AND p = 3) AS w20, countIf(rn <= 20 AND p = 0) AS z20,
         sum(miss) AS missing, uniq(toDate(ts)) AS days
  FROM ranked_t GROUP BY pid, wk)
SELECT wk, count() AS players, sum(n_starts) AS total_starts, sum(missing) AS no_end,
       quantiles(0.25, 0.5, 0.75, 0.9, 0.95)(n_starts) AS q_starts,
       countIf(n_starts >= 20) AS reach20, countIf(n_starts >= 10) AS reach10,
       quantiles(0.5, 0.9, 0.99)(cap_pts) AS q_cap, max(cap_pts) AS max_cap, max(unl_pts) AS max_unl,
       quantiles(0.5, 0.9)(days) AS q_days, sum(w20) AS wins_in20, sum(z20) AS zero_in20
FROM pw GROUP BY wk ORDER BY wk
```

Note: in HogQL, a CTE must not be named `e` or `s` (clashes with internal aliases).
