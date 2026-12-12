# Weekly Raub League — Claude Code Discovery Brief & UX References

Companion to `kartaonica-weekly-raub-league-prd-v0.4.md` (source of truth).

## 1. Prompt for Claude Code

You are acting as a senior Product Designer and Technical Lead on Kartaonica.

Read the attached Weekly Raub League PRD v0.4 in full and inspect the actual repository before proposing a solution. Our primary objective is to create a genuinely enjoyable, highly visible and extremely easy-to-understand competition for traditional card players. Engagement, retention and acquisition should follow from that experience. Keep the player journey and operational workload simple.

**This is a discovery assignment, not an implementation request. Do not modify production code, deploy, send real notifications or emails, or launch campaigns.**

Treat the PRD's confirmed decisions and acceptance criteria as authoritative. The wireframes below are illustrative references to communicate intent and information hierarchy only. They do not represent the current application or approved layouts, styling, navigation or final copy. If a reference conflicts with the PRD, follow the PRD and flag the discrepancy. Do not reopen confirmed rules merely to simplify implementation; raise genuine blockers explicitly.

### A. Audit the existing product

- Map the actual Web and Android flows: Home, game selection, public Raub configuration, account registration/sign-in, matchmaking, game completion/replay, notifications and feedback. Identify reusable UI components, routes and responsive patterns, with repository paths and screenshots if available. Distinguish verified behavior from assumptions.
- Investigate the existing game lifecycle and authoritative match configuration/outcome data. Verify how four-player public Raub to 21, bot seats, private tables, win/non-win/abandonment, reconnect and technical cancellation are represented.
- Review the identity, leaderboard, storage, push, newsletter and analytics capabilities. If the Winning Streak Sharing and Soft Invitation PRDs are available, identify practical reuse without making either feature a prerequisite. Do not assume that systems or credentials are available.

### B. Mandatory UX discovery — high priority

Compare at least three distinct integration models: prominent Home entry, dedicated League tab/section, and hybrid Home + dedicated destination. Consider a Raub-specific entry if supported by the current UX. The exact placement is not decided.

For each viable model, show annotated user flows and low-fidelity wireframes grounded in the actual application, on Web and Android. Compare visibility, simplicity, navigation effort, space constraints, accessibility/readability, spectator conversion, and impact on existing game discovery, play, replay and ads. Recommend one model and explain why; include tradeoffs and alternatives. Do not treat the reference layouts in section 2 as chosen solutions.

Cover all of these states: guest/non-participant viewing rules and standings; account creation and return to enrollment; joining an active league at any point; successful enrollment and push-permission guidance; active participant with zero attempts, ongoing progress and exhausted allowance; finalized results and previous winners; next-league signup before a date is known; already signed up; activation and launch notification without a repeat signup; league-specific feedback. Include a clear Play Raub route using existing eligible gameplay where possible.

Design the 2–3-slide rules tutorial so new users can read it before enrollment without an account, and participants can reopen it at any time. The key message is that every eligible match start uses one of 20 opportunities; a win earns 3, finishing without winning earns 1, and abandonment earns 0 and consumes the opportunity. Keep the rules and user-facing language extremely simple. Do not force repeated tutorials or interrupt active gameplay.

### C. Validate scoring, lifecycle and feasibility

Preserve the confirmed seven-day window, Raub only, public four-player matches to 21 (humans and/or bots), exclusion of private tables, first 20 eligible starts after enrollment, no daily cap, 3–1–0 scoring and shared ranks. Late entrants receive all 20 opportunities within the original deadline. Ordinary play is unaffected by the cap. Enrollment is explicit and requires an account. Every league is manually initiated, but scoring, closing, final publication and results push are automatic. Advance signup is binding for the next manually launched league: no reconfirmation; grant a fresh 20-attempt allowance and notify when it starts, subject to permissions.

Investigate correctness and abuse risks: authoritative per-player outcome, duplicate events/retries, concurrent matches, enrollment and deadline boundaries, disconnect/reconnect and technical invalidation, deterministic attempt ordering, tied winners, preserving historical results and idempotent next-league activation. Propose the simplest operator workflow. Do not build a new competition engine, dedicated queue or scheduling system unless evidence establishes a need and the Product Owner approves it.

If reliable historical data is available, simulate the proposed 20-start / 3–1–0 rule against recent public Raub activity. Report sample, time window, eligibility definition, missing data and limitations; estimate participation potential, score distribution, ties, cap attainment and repeat winners. The reported average of approximately three completed Raub matches per player per day is not a verified distribution. If data access is missing, provide the exact queries or extraction plan instead of inventing results. The approved 20 limit remains the MVP rule.

### D. Communications, acquisition and feedback

Map existing launch channels (in-app, push, newsletter, organic social and boosted post) and required user journeys/deep links. Separate software work from manual campaign activities. Plan participant segmentation, permission states and safe delivery; registration is not marketing consent. Final-results push must automatically reach eligible enrolled participants and link to the correct final screen; the Product Owner prepares the final newsletter manually. Daily personalized progress push is required but its detailed timing, logic and copy are explicitly deferred for a later Product Owner specification; do not finalize or implement them now. Reuse existing feedback with league-specific copy and only one editable description field. Optional league sharing is not an MVP prerequisite; monthly leagues and monthly leaderboards are out of scope.

### E. Required outputs and review gate

Return a Markdown discovery report (proposed filename `weekly-raub-league-discovery.md`) containing:

1. Executive summary and recommended approach.
2. Evidence-based current UX and codebase audit (file paths, actual flows, reusable components, gaps and unknowns).
3. Placement alternatives and comparison matrix, with annotated user flows and provisional wireframes covering the states above.
4. Scoring/lifecycle feasibility, data simulation or extraction plan, risks and proposed edge-case policies.
5. Communication, analytics and operational plan, clearly distinguishing confirmed requirements from deferred details.
6. Product decisions still needed, with recommended defaults and tradeoffs; trace findings to PRD acceptance criteria and flag any proposed scope changes.

Stop at discovery and request Product Owner review. Only after approval, prepare a technical specification and an independently testable implementation plan mapped to acceptance criteria. No implementation before approval. Prioritize simplicity and reuse, not speculative abstractions.

## 2. Illustrative UX references (not approved design)

All names, scores and countdowns are fictitious examples. The layouts below are text-based sketches, not screenshots of the current product. Local-language copy is illustrative. Adapt to existing components and actual visual identity after the UX audit.

### Wireframe 1 — Placement alternatives

```text
 A. HOME-FIRST           B. DEDICATED TAB        C. HYBRID
 +------------------+    +------------------+    +------------------+
 | Kartaonica       |    | Kartaonica       |    | Kartaonica       |
 | +--------------+ |    | [Raub]           |    | +--------------+ |
 | | RAUB LIGA    | |    | [Bela]           |    | | RAUB LIGA    | |
 | | [Pogledaj]   | |    | [Žandar]         |    | | Ti si #5     | |
 | +--------------+ |    | [Remi]           |    | | [Pogledaj]   | |
 | [Raub]           |    |                  |    | +--------------+ |
 | [Bela]           |    |                  |    | [Raub]           |
 | [Žandar]         |    |                  |    | [Bela]           |
 | [Remi]           |    | Home  Liga  ...  |    | Home  Liga  ...  |
 +------------------+    +------------------+    +------------------+
```

Intent: high visibility without burying or displacing ordinary play. The tab labels and navigation are placeholders. Explore alternative entry points; adapt the Home message to announced, active, signed-up and between-league states.

### Wireframe 2 — Active league, non-participant / guest

```text
 +----------------------------------------+
 | <   Sedmična Raub liga       [Pravila]  |
 |     Do kraja: 3 dana                    |
 |                                        |
 |  #   Igrač          Partije   Bodovi   |
 |  1   Mićo            20/20       40    |
 |  2   Dragan          15/20       35    |
 |  3   Nikola          14/20       28    |
 |  ...                                   |
 | +------------------------------------+ |
 | | Misliš da možeš bolje?             | |
 | | Imaš svojih 20 partija do kraja.   | |
 | | [Pridruži se ligi]                 | |
 | | [Pogledaj pravila]                 | |
 | +------------------------------------+ |
 | Prethodni pobjednici >                 |
 +----------------------------------------+
```

Rules and scoreboard are accessible before joining, including for guests. Join routes guests through the existing account flow and resumes enrollment. During an active league, the CTA should join that competition, not force a wait for the next one.

### Wireframe 3 — Rules tutorial (three-slide sketch)

```text
 +----------------------+  +----------------------+  +----------------------+
 | RAUB LIGA      1/3   |  | RAUB LIGA      2/3   |  | RAUB LIGA      3/3   |
 |                      |  |                      |  |                      |
 | 7 dana. 20 partija.  |  | Koje se računaju?   |  | Svaki start troši   |
 |                      |  |                      |  | jednu od 20 prilika. |
 | Igraj kad želiš.     |  | + Javni Raub do 21  |  |                      |
 | Skupljaj bodove.     |  | + U četvoro         |  | +3  Pobjeda          |
 |                      |  | + I sa botovima     |  | +1  Završiš bez      |
 |                      |  | - Privatni stolovi  |  |     pobjede          |
 |                      |  |                      |  |  0  Napustiš i       |
 |                      |  |                      |  |     gubiš priliku    |
 |                      |  |                      |  | Igraj do kraja!      |
 | [Zatvori]   [Dalje]  |  | [Nazad]     [Dalje]  |  | [Nazad] [Razumijem] |
 +----------------------+  +----------------------+  +----------------------+
```

Same reusable slider before enrollment and on demand. Closing returns to the originating screen; no enrollment occurs just by reading rules. Investigate the best initial presentation and accessibility on narrow screens.

### Wireframe 4 — Active participant scoreboard and progress

```text
 +----------------------------------------+
 | <   Sedmična Raub liga       [Pravila]  |
 |     Do kraja: 3 dana                    |
 | +------------------------------------+ |
 | | Pozicija     Bodovi      Partije   | |
 | |    #5          18          8/20    | |
 | | [========------------]             | |
 | | Još 12 ligaških prilika.           | |
 | +------------------------------------+ |
 |  #   Igrač          Partije   Bodovi   |
 |  1   Mićo            20/20       40    |
 |  2   Dragan          15/20       35    |
 |  3   Nikola          14/20       28    |
 |  4   Zoran           10/20       22    |
 |  5   Ti               8/20       18    |
 |                                        |
 | [            Zaigraj Raub            ] |
 | Prethodni pobjednici >    Prijedlozi > |
 +----------------------------------------+
```

The displayed attempt count includes abandoned attempts. Investigate how to make the personal row and nearby competitors easy to locate without overwhelming the player. For a zero-attempt participant use an accurate unplayed state; at 20/20 explain the cap and preserve ordinary play. Lightweight post-match example: `Raub liga: +3 boda · 8/20 prilika` after authoritative finalization, with existing Play Again and ad sequence preserved.

### Wireframe 5 — Final results and next-league conversion

```text
 +----------------------------------------+
 | <   Raub liga #001            [Pravila] |
 |              LIGA ZAVRŠENA             |
 |                  TROFEJ                |
 |                  Mićo                  |
 |               52 boda                  |
 |                                        |
 |  1. Mićo                           52   |
 |  2. Dragan                         48   |
 |  3. Nikola                         46   |
 |  [Pogledaj konačnu tabelu]              |
 | +------------------------------------+ |
 | | Tvoj rezultat                     | |
 | | #12     32 boda     18/20 prilika | |
 | +------------------------------------+ |
 | Vidimo se u sljedećoj ligi?             |
 | [Prijavi se za sljedeću ligu]           |
 | Prethodni pobjednici >                 |
 | Kako možemo poboljšati ligu? >         |
 +----------------------------------------+
```

Automatic final-results push opens this competition's actual finalized results. Spectators see standings and signup CTA, but no invented personal result. Previous champions should be visible even between competitions. Shared first place must not be arbitrarily broken by visual order. The precise co-winner presentation is open. The feedback form reuses the existing flow with a league-specific title and a single description input.

### Wireframe 6 — Next-league signup confirmation

```text
 +----------------------------------------+
 |                 [check]                |
 |              Prijavljen si!            |
 |                                        |
 | Vidimo se u sljedećoj Raub ligi.        |
 | Obavijestićemo te kada počne.           |
 | Ne moraš se ponovo prijavljivati.       |
 |                                        |
 | Uključi obavještenja da ne propustiš    |
 | početak lige.                          |
 | [         Uključi obavještenja        ] |
 | [Pogledaj pravila]      [Nazad]         |
 +----------------------------------------+
```

This is a binding account-linked advance signup for the next manually launched league, not a waitlist requiring reconfirmation. Replace the CTA with a signed-up state; if push is already enabled show that state. Denial or lack of support does not cancel signup. Show no invented start date. When the operator manually launches the next competition, activate the signup once, notify through permitted channels and give the participant the full 20 opportunities.

## 3. Reminder

The UX objective is not to reproduce these boxes. It is to find the best integration in the current Kartaonica experience and present alternatives for approval. Keep the PRD unchanged unless the Product Owner explicitly approves a product revision.
