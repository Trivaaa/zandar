# Kartaonica | Weekly Raub League

**Document:** Product Requirements Document (PRD)  
**Version:** 0.4  
**Status:** Product requirements updated; discovery and approval required for remaining decisions  
**Platforms:** Web and Android  
**Initial game:** Raub

## 1. Overview

Introduce a manually launched, seven-day Raub league in which registered players explicitly sign up and compete on a shared leaderboard through regular public matches. Players choose when to play. No dedicated matchmaking, scheduled head-to-head fixtures or new gameplay mode is required.

The league must be enjoyable, extremely easy to understand and highly visible. The player should know how to join, which matches count, how to earn points and how to track progress without reading a long rules document.

The initial release is an experiment in competitive enjoyment. Engagement, retention and acquisition are expected benefits to validate, not reasons to add unnecessary complexity.

## 2. Problem and opportunity

- Regular Raub matches can gain additional meaning through friendly competition and visible progress.
- Unlimited cumulative scoring can give exceptionally active players an overwhelming advantage through volume alone.
- Requiring specific opponents or playing times would add coordination friction and could fragment matchmaking.
- A league is unlikely to reach its potential if players cannot discover it, understand its rules or follow their progress.
- A visible leaderboard can create interest among non-participants and provide a route into a future competition.

**Product context:** The Product Owner reports approximately three completed Raub matches per player per day. The limit of 20 is a confirmed initial decision informed by this figure, not a statistically validated optimum. Verify the denominator, time period and activity distribution during discovery.

## 3. Objectives and hypothesis

### Primary objective

Create a genuinely enjoyable and easy-to-understand competitive experience for Raub players.

### Secondary objectives

- Encourage repeat participation, completed matches and meaningful engagement.
- Increase awareness and registration through in-product discovery and coordinated communications.
- Convert interested spectators into future league participants and, where relevant, new registered players.
- Give participants clear progress feedback and a direct way to suggest improvements.
- Preserve normal gameplay, matchmaking, replay and advertising flows.
- Minimize routine operational effort without automatically launching new leagues.

**Hypothesis:** Players will enjoy regular Raub matches more and choose to compete again if the matches contribute to a simple, visible leaderboard with a common scoring limit, flexible playing times and meaningful recognition of winners.

The league measures performance under its own rules, combining participation and wins. It is not a pure skill rating.

## 4. Scope and decision status

### Confirmed product decisions

| Area | Requirement |
| --- | --- |
| Game | Raub only |
| Eligible configuration | Four-player Raub, played to 21 |
| Opponents | Public matches with humans and/or bots are eligible; bots themselves are not league participants |
| Private tables | All excluded, regardless of opponent composition |
| Duration | Seven days per competition |
| Match allowance | First 20 eligible match starts per player after enrollment; no daily limit; abandonment consumes an attempt |
| Scoring | Win = 3; completed non-win = 1; unfinished/abandoned = 0 |
| Ranking | Total league points; equal scores share position |
| Enrollment | Explicit sign-up; registered account required; join at any time while active with the full 20-attempt allowance |
| Scheduling | Play whenever desired; no fixtures or separate league queue |
| Lifecycle | Manual initiation of every league; automatic close, finalization and results push; no automatic next league |
| In-app discovery | Prominent, easy-to-find league presence |
| Communication | In-app promotion, push notifications, newsletter, social media post and paid boost |
| Participant updates | Daily personalized push progress (detailed specification TBD), participant newsletter and final-results push to all participants; Product Owner prepares final newsletter |
| Onboarding | Short in-app slider of 2–3 slides, accessible before joining (including to guests) and always available on demand to participants |
| Spectators | Non-participants can view scoreboard; join active league or sign up for the next one when finished; next-league signup requires an account, is recorded against the account/email and constitutes enrollment for the next manually launched league without reconfirmation |
| Recognition | Previous winners prominently featured |
| Feedback | Reuse existing feedback flow; league-specific copy and a single description field |
| Future scope | Monthly league and monthly leaderboard are explicitly excluded from this MVP |

### Proposed defaults and unresolved details

- No minimum number of matches for ranking; display a participant after the first eligible finalized attempt.
- Confirmed: the first 20 eligible match starts consume the allowance; abandonment awards zero and consumes one attempt. Handling of reliably invalidated technical matches remains an open technical/product policy, not a loophole for abandonment.
- Shared positions for tied scores are confirmed; recognizing all tied leaders as co-winners is the proposed display policy.
- Manual setup with a configurable seven-day start/end window; Monday-to-Sunday in Europe/Sarajevo is a possible default, not a mandatory schedule.
- Automatic scoring, automatic finalization and publication of final results are required; next-league launch remains manual. Confirm technical deadline and late-result handling.
- Active-league late joining is confirmed. General pre-launch enrollment timing, precise UX placement, detailed daily push specification and newsletter cadence remain open. Next-league signup is binding for the next manually launched competition; no repeat signup or reconfirmation is required.

Do not treat proposed defaults as approved. Resolve blocking decisions before implementation of affected functionality.

## 5. Core league rules

### 5.1 Competition lifecycle

- Each league has a unique ID, a published start/end time and a fixed seven-day competition window.
- The Product Owner or authorized operator must explicitly configure and initiate each competition. No automatic weekly rollover that creates, opens or launches another league.
- Proposed operational states: Draft, Announced/Registration Open, Active, Finished. Advance signup for the next league must carry forward into that competition when it is manually launched; discovery must recommend the simplest state model.
- The product should support preparing communications and registration before launch. Pre-launch registration timing remains open; enrollment must remain available throughout the active league until its deadline. Late entrants receive the full 20-attempt allowance, without extension of the shared deadline.
- Within an active competition, scoring is automatic from authoritative outcomes. No manual result entry by players.
- Close enrollment and the competition automatically at the configured deadline; finalize and publish results automatically under the approved late-result policy. Send a final-results push to all enrolled participants, including those with no scored matches, subject to permissions and channel availability. The push opens the finalized results screen. The Product Owner prepares the final newsletter; support the existing newsletter workflow and participant segment. No manual publication gate for results.
- Preserve finalized scores, participant records and winners. A manually initiated new league starts with fresh points and a fresh allowance. Never erase prior results as part of a reset.
- Between competitions, show the latest results/winners and a next-league signup CTA rather than inventing a next start date. A successful signup reserves participation in the next manually launched league. When that league starts, activate the existing signup with a fresh 20-attempt allowance and notify the player; do not request another signup or confirmation.

### 5.2 Scoring

| Eligible outcome | League points |
| --- | ---: |
| Win | 3 |
| Completed match without a win | 1 |
| Unfinished/abandoned match attributable to the player | 0 |

A win earns three points total, not four. League points are separate from Raub's in-game scoring.

Maximum possible score: 60 points from 20 wins.

Example: eight wins, ten completed non-wins and two abandoned attempts give 34 points and consume all 20 attempts.

### 5.3 Match allowance

- Maximum 20 scoring matches per participant per league, with no daily limit. Players may use all opportunities in one day or spread them across seven days.
- Count the first 20 eligible match starts after enrollment in deterministic chronological order, not best 20 or player-selected matches. Reserve/consume one opportunity at the authoritative start, and settle points at the authoritative outcome.
- Additional ordinary Raub matches remain available but do not increase the league score after the limit.
- Abandoned matches earn zero and consume one of the 20 opportunities. A completed non-win earns one point, so finishing a losing match is still worthwhile. Never refund an attempt merely because the player abandons or disconnects and is classified as abandoning.
- Open policy: investigate reliably canceled or technically invalidated matches; recommend an explicit exception only for authoritative invalidation, subject to approval. A disconnect is not automatically a technical invalidation; respect reconnect behavior and distinguish abandonment where possible.
- If an enrolled player has exhausted their allowance, other enrolled eligible participants at the same table can still earn points.
- No bonus matches, daily caps, protected win rates, replacement results or best-of series.

### 5.4 Eligibility

All conditions must be met for a scoring opportunity:

1. The competition is active under the approved boundary policy.
2. The human player has a registered account and has explicitly enrolled in that competition before the eligible match starts.
3. The match is Raub, with the target score set to 21 and the four-player configuration.
4. The match is public, not a private table.
5. The participant has not exhausted the allowance.

| Match configuration | Eligibility, subject to other rules |
| --- | --- |
| Public Raub to 21, four humans | Eligible |
| Public Raub to 21, four seats with humans and bots | Eligible |
| Public Raub to 21, one human and three bots | Eligible |
| Any private table, including private bot-only play | Ineligible |
| Raub with a different target score or number of seats | Ineligible |
| Other games | Ineligible |

Bots occupy seats but do not enroll or receive leaderboard entries. Opponents do not need to be enrolled. Do not introduce a new queue or require all four seats to be human. Verify the actual authoritative representation of the "to 21" and four-player settings; do not infer eligibility from UI text. Identify how bot substitutions, disconnections and changing table composition affect the eligibility and per-player outcome. Do not introduce additional exclusions without approval.

### 5.5 Ranking and winners

- Rank by total league points, descending.
- Show points and opportunities used out of 20; distinguish started attempts from completed matches, including abandonment.
- Equal scores share rank. Proposed display convention: 1, 2, 2, 4; recognize tied first-place players as co-winners. Stable display ordering must not silently determine a winner. No minimum match threshold remains a proposed default.
- Previous winners must remain visible and celebrated after a league ends. Preserve the data needed for future monthly competition discovery, without implementing monthly aggregation or rankings now.
- No entry fee, cash prize or reward economy in this PRD.

## 6. Player experience and UX

### 6.1 Prominent discovery (mandatory UX discovery)

The league must be clearly visible in the application before and during a competition and relevant between competitions. Discoverability is a product requirement, not an optional banner hidden in a menu.

Claude Code must audit current Web and Android user flows, navigation and visual hierarchy. Compare a dedicated League tab/section, a prominent Home entry point, and a combination of both. Other natural entry points may be considered, including Raub-specific screens. Do not select final placement without Product Owner approval.

Produce distinct alternatives, not minor variations of a preselected layout: Home-first, dedicated tab/section, combined Home + dedicated destination, and any additional natural entry points found in the audit. Compare visibility, navigation effort, clarity of active/finished states, spectator conversion, mobile/desktop responsiveness, consistency with current UX, and impact on the main Play flow. Include annotated user flows and provisional wireframes for each viable alternative, with tradeoffs and a recommended model. UX placement is a high-priority discovery deliverable and requires explicit Product Owner approval before implementation. Produce wireframes using existing components where possible. Final visual design remains subject to review.

### 6.2 Explicit enrollment and account creation

- Users explicitly sign up for an active league or in advance for the next league. Playing Raub does not automatically enroll anyone. An explicit advance signup is sufficient to participate in the next manually launched league.
- A registered account is required to participate. If a guest chooses to join, use the existing account creation/sign-in flow and return them to the league without losing intent where feasible.
- Communicate public leaderboard identity and the rules before enrollment. Enrollment itself must not bypass notification permissions or marketing consent preferences.
- Players can enroll at any time while the league is active and receive their full 20-attempt allowance. They must use it before the common league deadline; no prorating, daily restriction or deadline extension. Only eligible attempts started after enrollment count; no retrospective scoring. Pre-launch registration timing remains open.
- After successful enrollment, every participant must see a clear prompt explaining the value of enabling push notifications so they receive timely league information. If permission is already enabled, show the corresponding enabled state rather than requesting it again. If unavailable or declined, participation remains valid. Reuse existing permission UX and verify Web/Android behavior.
- Do not require account creation to continue ordinary gameplay or merely to inspect the scoreboard, subject to existing access/privacy constraints. Do not silently enroll prior participants into later leagues unless they have explicitly signed up for that next competition. A next-league signup applies to the next competition only, not all future leagues.

### 6.3 Tutorial slider and on-demand rules

Create a short in-app tutorial of two or three slides, with plain language, large readable text and simple visuals. Proposed content:

1. **Join the league:** sign up, compete for seven days and play whenever you want.
2. **Which matches count:** public four-player Raub to 21; bots count; private tables do not.
3. **Every start counts:** the first 20 eligible match starts use your opportunities. Win +3, finish without winning +1, abandon 0 and lose one opportunity. Finish the match even if you are losing. Most points wins.

Provide a clearly visible Rules / How to play entry point that opens the same slider on demand, rather than building a separate long tutorial. New users and non-participants, including guests, must be able to view the rules before deciding to join the active league or sign up for the next one, without having to create an account or enroll first. Enrolled players must always be able to reopen the rules from the league experience, including after reaching the match cap. Do not force repeated tutorials or interrupt active play. The player must be able to navigate and dismiss the slider and return to the originating context. The exact initial presentation (automatic display or a prominent optional entry point), placement, final copy and slide order require UX review; pre-enrollment access and ongoing access are mandatory.

Example local-language copy (draft):

> Igraj Raub kad god želiš. Računa se najviše 20 ligaških partija tokom sedam dana.
>
> Svaka započeta ligaška partija troši jednu od tvojih 20 prilika. Pobjeda: 3 boda. Ako ne pobijediš, završi partiju i osvoji 1 bod. Ako napustiš partiju, dobijaš 0 bodova i gubiš jednu priliku.
>
> Igraj javni Raub do 21, u četvoro. Partije s botovima se računaju, privatni stolovi ne.

The tutorial must explicitly communicate that starting (not only finishing) an eligible match consumes an opportunity. Use a simple visual example of a completed non-win versus abandonment. This is required both in initial onboarding and on-demand rules.

### 6.4 Scoreboard and personal progress

Participants must see the current competition, time remaining, their rank, points, used/remaining scoring opportunities and the ranked entries. Make leaders and nearby competitors easy to find without a complex dashboard. Provide a clear Play Raub action. If the existing game selection can route directly to the eligible configuration, investigate reuse; do not assume that capability exists.

Illustrative content hierarchy (not final UX or actual player data):

```text
Sedmična Raub liga                       [Pravila]
Do kraja: 3 dana
Tvoja pozicija #5     Bodovi 18     Partije 8/20

#   Igrač                   Partije   Bodovi
1   Mićo                     20/20      40
2   Dragan                   15/20      35
3   Nikola                   14/20      28
4   Zoran                    10/20      22
5   Ti                        8/20      18

[Zaigraj Raub]                         [Prijedlozi]
Prethodni pobjednici →
```

Do not use a ranking-change message or suggested target that is inconsistent with the current leaderboard or available opportunities. Clarify that normal Raub play continues after the cap.

### 6.5 Spectator experience and next-league signup

- Non-participants, including guests where the existing access model allows, can view the scoreboard without enrollment.
- During an active league, show a CTA to join it immediately. After finalization or when no league is active/open, show `Prijavi se za sljedeću ligu`. The CTA must be available from the final scoreboard and between leagues.
- Next-league signup is account-based: signed-in registered users sign up directly; guests create an account or sign in and return to complete signup. Persist the signup against the registered account ID and its email/contact record in the database, with deduplication, timestamp and pending/converted state. The operator must be able to retrieve the list and contact eligible signups when the next league starts. Do not collect a separate email unnecessarily when the account already provides it. Audit existing account/email validation and consent handling.
- After next-league signup, every user receives the same clear prompt to enable push notifications for timely notice of the next league; handle already-enabled, denied and unsupported permission states without blocking signup.
- Confirm successful next-league signup clearly (e.g. `Prijavljen si za sljedeću ligu. Obavijestićemo te kada počne.`). This is a completed advance enrollment, not merely an expression of interest. No repeat signup or reconfirmation is required. Once the operator manually launches the next league, associate each valid advance signup with that competition exactly once, activate participation with the full 20-attempt allowance, and notify the player when it starts through supported, permitted channels. Show the signed-up state instead of another signup CTA. Do not promise an unknown date or automatically create/launch a league. Permission denial must not invalidate the signup; show the active league status in-app when the player returns. The technical mapping, cancellation/opt-out handling and notification delivery workflow are for discovery.
- Proposed copy: `Želiš učestvovati u sljedećoj ligi?` / `Prijavi se za sljedeću ligu` with an accurate confirmation state.
- Public internet indexing, anonymous link sharing and external access beyond current app/web access are separate decisions; do not expose account identifiers or emails in the scoreboard.

### 6.6 Match outcome and cap feedback

Investigate lightweight feedback within the existing post-match experience (e.g. `Raub liga: +3 boda · 8/20 partija`). Preserve Play Again and the existing ad sequence; no mandatory modal or additional step. Show points only after an authoritative finalized outcome. When all 20 opportunities are used, clearly indicate that regular play is still available. Final placement and copy require review.

### 6.7 Previous winners and final results

Highlight the most recent champion(s) and make previous winners accessible from the league experience, including when no new league is open. Participants can view their own final result. Provide a final results screen with the final scoreboard, winner recognition, personal result (or accurate no-match state), and next-league signup CTA. This is the destination of the automatic final-results push. Explore a compact winners section on the league screen or Home, rather than introducing a complex history dashboard. Distinguish finalized results from provisional rankings. No monthly league or leaderboard in this release.

### 6.8 Participant suggestions

Reuse the existing feedback mechanism, with league-specific title, explanatory copy and a single user-editable description field (free text). Example: `Kako možemo poboljšati Raub ligu?` / `Napiši svoj prijedlog`. No category, rating, subject or other required player-entered fields. Associate the submission with the competition and authenticated participant through existing context or metadata, provide submission confirmation and retain the existing operator review workflow. Feedback is optional. Placement and exact copy are for UX discovery; if existing functionality cannot support the requirements, report the gap rather than building a new feedback system without approval.

## 7. League launch, communication and social acquisition

The league is not just a scoreboard. A coordinated launch and progress communication plan is part of the MVP. A manually scheduled competition must be discoverable before and during play.

### 7.1 Required communication channels

| Channel | Requirement |
| --- | --- |
| In-app | Prominent league announcement/entry point, clear CTA, rules, registration and current state |
| Push | Notify eligible users about registration/launch; daily personalized progress (details TBD); automatic final-results push to all enrolled participants, linked to final results; post-signup enable-push prompt |
| Newsletter | Announce league and registration to the appropriate subscribed audience; send league-specific updates to participants eligible to receive email |
| Social media | Publish a league announcement with clear rules, dates and route to join/view |
| Paid social | Boost the social post as a launch activity; budget, targeting, platform and timing require operator approval |

Reuse existing notifications, email tooling, deep links and attribution where feasible. Do not assume those systems or credentials are available. Social publishing and boosting are operator activities, not a requirement to build a social advertising integration. No posts, paid boosts or real messages should be sent during discovery or development without explicit authorization.

### 7.2 Proposed communication lifecycle

| Moment | Proposed communication |
| --- | --- |
| Before start | In-app announcement, launch push, newsletter, social post + boost; clear start/end and sign-up CTA |
| During league | Daily participant progress push; participant newsletter according to an approved cadence; ongoing in-app scoreboard |
| End | Automatic finalization and publication; automatic results push to all participants; Product Owner prepares final newsletter recap |
| Between leagues | Previous winners, account-based next-league signups and push-enable prompt; notify advance signups when the next manually launched league starts; no reconfirmation required |

The requirement for daily personalized progress push is confirmed; its detailed specification must be defined later in a dedicated Product Owner review. Examples below are illustrative, not approved notification rules. Final-results push is required and separate from daily progress. Other send timing, frequency, segmentation, content and newsletter automation remain open for review. Do not confuse manual launch with manual calculation or manual sending of every daily update.

### 7.3 Daily personalized push — detailed specification TBD

- Daily progress push for enrolled participants is required, subject to channel availability and permissions. No daily gameplay obligation. The following behaviors are discovery candidates; timing, copy, eligible states and exact delivery logic must be defined and approved later before implementation of this notification flow.
- Use authoritative score/rank snapshots; compare against the prior valid snapshot for the same competition using the approved tie policy. Define first-day baseline, no-rank/no-attempt and unchanged-rank states.
- Example draft messages (illustrative values): `Danas si na 5. mjestu Raub lige. Napredovao si 2 mjesta!` / `Trenutno si na 8. mjestu. Pao si 3 mjesta. Pogledaj tabelu.` / `Danas si i dalje na 5. mjestu.`
- Avoid misleading or shaming copy. For a player who has reached the cap, do not suggest they can improve their own score with another match. For unranked participants, use an accurate invitation to play rather than inventing a rank.
- Tap routes to the relevant league scoreboard, with a sensible fallback on expired or finalized competitions. Do not direct the recipient to a private table.
- Confirm local send time, snapshot cutoff, permission and platform support (Web/Android), retry and deduplication, frequency caps across existing notifications and opt-out handling. Do not send duplicate daily league updates for a player because of a retry.

### 7.4 Final-results push and participant newsletter

- Notify advance signups when the next league is manually launched, using the approved launch notification workflow and supported permissions; the notification should lead to that league, not a repeat signup form.
- Automatic final-results push is mandatory after final results are published; target all enrolled participants (including zero-match participants) with valid permission/channel support. Use a deduplicated competition-specific send and deep link to that league’s final results, even after another league begins. Verify fallback and failure handling.
- Product Owner prepares the final newsletter; do not assume automatic newsletter generation or sending. Support the existing provider/participant segment and respect email permissions.

- Include participants in a league-specific communication segment; provide registration/launch information and relevant league updates/recap according to the approved cadence.
- Respect existing subscription preferences, consent, unsubscribe and suppression handling. Registered participation does not by itself grant permission for marketing email or push.
- Investigate existing newsletter provider and segmentation workflow; prefer reuse and simple operator controls over building a new email platform.
- Exact frequency, templates, segmentation and automation are open. Do not assume a daily newsletter; only daily push is explicitly required.

### 7.5 Acquisition and attribution

Track separately in-app discovery, launch push, newsletter, organic social, boosted social and spectator interest conversion where supported. Use tagged links and existing attribution conventions. A new signup is not necessarily a new active player; measure first completed match separately. Paid social acquisition is a marketing channel, not organic PLG; report it separately.

Friend invitations and shareable league achievements remain proposed extensions, not a prerequisite to this launch. Review the Winning Streak Sharing and Soft Invitation PRDs for reusable link/sharing capabilities. If approved, optional sharing should route to the relevant scoreboard/registration and handle expired competitions. Never require sharing to compete.

## 8. Mandatory discovery before implementation

Claude Code must inspect the actual product/codebase and available data. Return evidence, alternatives, recommendations and unresolved decisions for Product Owner approval. Do not start implementation before approval of the affected requirements.

### 8.1 Current UX and user-flow audit

- Map Web and Android Home, navigation, Raub game/mode selection, matchmaking, gameplay, reconnect, results, replay, advertisements, account creation/login, notifications, feedback and existing settings.
- Compare multiple substantially different placement models: dedicated League tab/section, prominent Home entry, both, and any relevant alternative supported by the current UX. Document screenshots/code paths, annotated flows, wireframes for each viable option, discoverability, navigation cost, responsive behavior and impact on primary gameplay. Recommend one with explicit tradeoffs and obtain Product Owner approval.
- Produce provisional wireframes for announcement, registration/login return, 2–3-slide pre-enrollment tutorial (including guest access), always-available participant rules re-entry, participant scoreboard, spectator scoreboard/CTA, account-based next-league signup, signed-up confirmation, push-enable states and direct entry into the next manually launched league without reconfirmation, progress feedback, cap reached, final results, previous winners, no active league and suggestions.
- Validate the shortest understandable path to eligible Raub to 21 with four players. Assess usability with representative players; verify they can explain what counts, why every eligible start consumes an attempt, why finishing a loss earns a point, how to join and when the league ends.
- Identify existing components and local-language terminology. Do not redesign unrelated screens.

### 8.2 Game, identity and lifecycle audit

- Locate authoritative match IDs, participant IDs, public/private flag, game configuration (21 target and four seats), human/bot composition, win/non-win status and completion/abandonment states.
- Verify outcome handling for mixed tables, one-human bot tables, replacements, reconnects, timeouts and cancellation. Confirm which modes actually exist.
- Identify registered identity and guest-to-account migration; recommend public display identity and privacy-safe leaderboard access.
- Define deterministic ordering, overlap and late results. Propose cross-boundary policy (e.g. start-time assignment with defined finalization grace), including matches begun before enrollment or after close; require approval.
- Identify existing administrative tools; propose minimal manual competition creation, announcement and start controls, with automatic deadline closure, finalization and publication plus recoverable processing. Safeguard against unintended launch or duplicate competitions. No automatic next-league creation.
- Recommend authoritative, idempotent scoring, reliable snapshots, recoverable finalization and per-competition immutable rules. Avoid a generic tournament engine.
- Assess abuse: intentional abandonment, arranged public matches, repeat opponents, alternate accounts, bot farming, duplicate results and configuration spoofing. Bot eligibility is confirmed; do not remove bots as an unapproved mitigation.

### 8.3 Communication and operations audit

- Verify existing push provider, Web/Android support, permissions, notification settings, scheduling, deep links, snapshots and delivery/retry behavior.
- Verify newsletter tooling, subscriber/participant segmentation, consent/suppression and operator workflow.
- Recommend the minimum operational runbook for manual league launch, in-app announcement, launch push, newsletter, social publication/boost, daily personalized progress, advance-signup activation and launch notification, results and feedback review.
- Identify gaps between product requirements and available infrastructure. Separate product development from operator campaign tasks. Provide draft copy and a proposed communication calendar; no real sending or spending.
- Define the account-linked next-league signup data lifecycle, email/contact availability, operator list access and idempotent activation into the next manually launched competition. Verify guest account creation/sign-in return, deduplication, permission prompt after signup, signed-up state, notification at start and direct participation without repeat signup or reconfirmation. Define cancellation/opt-out handling; do not automatically enroll players into further competitions without a new explicit signup.
- Prepare a separate daily progress notification specification for later approval; verify final-results push automation/deep link independently and support the Product Owner’s final newsletter workflow.

### 8.4 Analytics and baseline audit

Use available PostHog and authoritative match data for the previous four complete weeks, where available. Do not fabricate missing data.

- Confirm the reported three completed matches per player per day: denominator, active-day definition, filters and time range.
- Filter to actual public four-player Raub to 21; segment human-only/mixed/one-human-with-bots. Report excluded modes and missing metadata.
- Calculate weekly attempts per player (P25/P50/P75/P90/P95), active days, completion/abandonment, cap reach and timing; inspect repeat opponents and bot farming risks.
- Simulate the confirmed 3–1–0 and 20-match cap using ordered eligible outcomes; compare unlimited as a diagnostic, not to reopen the approved limit automatically. Include abandonment as zero points and one consumed attempt; report missing start/outcome data and separately assess any approved technical invalidation exception.
- Report score gaps, ties, repeat winners and opportunity usage. Historical simulation does not establish how players will react to the live league.
- Audit exposure, registration, scoreboard, communication, feedback and acquisition attribution events.

### 8.5 Required outputs

1. `weekly-raub-league-discovery.md`: current state, evidence, UX alternatives/wireframes, data analysis, communication/operations runbook, recommendation and unresolved decisions.
2. `weekly-raub-league-technical-spec.md`: after product approval, technical design, match/event contracts, data model, enrollment/interest, lifecycle, scoring, notifications, feedback and reliability tests.
3. `weekly-raub-league-implementation-plan.md`: independently testable tasks mapped to acceptance criteria, rollout gates and operator responsibilities.

## 9. Acceptance criteria

Conditional criteria depend on approval of the named proposed policy. Confirmed requirements must not be reopened merely because implementation is inconvenient; report blockers and tradeoffs.

| ID | Acceptance criterion |
| --- | --- |
| AC-01 | Only Raub matches can contribute to a Raub league. |
| AC-02 | Only public matches configured to 21 with four player seats are eligible. |
| AC-03 | Public human-only, mixed and one-human-with-bots configurations are eligible when other conditions are met; bots never appear as participants. |
| AC-04 | Private matches, other target scores and other player counts do not change league points or allowance. |
| AC-05 | A registered player must explicitly enroll for the active or next competition; ordinary play does not auto-enroll them. An advance signup is sufficient consent to participate in the next manually launched competition. |
| AC-06 | A guest choosing participation is routed through existing account creation/login and can return to the enrollment flow; ordinary play is not gated by the league. |
| AC-07 | Eligible wins award exactly three points, completed non-wins one and player-attributable unfinished/abandoned matches zero. |
| AC-08 | At most 20 scoring opportunities are available per participant per competition; no daily cap or fixed fixtures. |
| AC-09 | A participant winning 20 eligible matches earns exactly 60 points; further matches do not increase the score. |
| AC-10 | Existing matchmaking is reused and opponents need not be enrolled. |
| AC-11 | One player reaching the cap does not prevent another eligible player in the same match from scoring. |
| AC-12 | Each of the first 20 eligible match starts after enrollment consumes exactly one opportunity in deterministic order; abandonment earns zero and does not refund it. Technical invalidation exceptions require separate approval. |
| AC-13 | Duplicate results, reconnects and retry processing cannot double-award points or consume an opportunity twice. |
| AC-14 | Leaderboard is ordered by total points; identical scores share position, without an undisclosed tie-breaker. |
| AC-15 | Conditional: no minimum match requirement; ranking appears after the first finalized eligible attempt. |
| AC-16 | A participant sees competition state, time remaining, own rank or unranked state, score and used/remaining opportunities. |
| AC-17 | Entries show approved display identity, points and used opportunities without exposing private account/contact data. |
| AC-18 | The league is prominently discoverable in the approved Web and Android UX before and during the competition. |
| AC-19 | A 2–3-slide in-app tutorial explains enrollment, eligibility, 20 eligible starts, flexible timing and scoring in plain language, explicitly teaching that abandonment consumes an attempt and earns zero while completing a non-win earns one point. |
| AC-20 | A visible Rules entry opens the same tutorial before joining, including for guests without an account; enrolled participants can reopen it at any time from the league experience, including after reaching the cap. It can be dismissed without blocking gameplay. |
| AC-21 | A non-participant can inspect the scoreboard without enrolling; account requirement applies to participation, not viewing, subject to approved access/privacy policy. |
| AC-22 | The scoreboard offers active-league enrollment throughout the competition and a next-league signup CTA after it ends or when none is open. |
| AC-23 | Next-league signup requires a registered account and persists a deduplicated account-linked advance enrollment record with accessible account email/contact and status; show accurate signup confirmation without inventing a start date. |
| AC-24 | An authorized operator explicitly initiates each seven-day competition; no new competition is created or launched automatically. |
| AC-25 | Active and finalized competition rules are immutable; future competitions can configure cap, points and dates with authorized controls. |
| AC-26 | The approved cross-boundary and late-result policy assigns each match at most once. |
| AC-27 | At the configured deadline the league closes and automatically finalizes and publishes results under the approved boundary policy; processing is recoverable and prior scores and winners survive subsequent manual launches. |
| AC-28 | Previous winners are prominently visible, including when no league is open; participants can inspect final results. |
| AC-29 | Conditional: tied leaders are recognized as co-winners under the approved policy. |
| AC-30 | The product supports a prominent in-app launch announcement and clear registration route. |
| AC-31 | Launch push and newsletter workflows support the approved audiences, content, schedule and link destination; respect permissions/preferences. |
| AC-32 | Daily personalized progress push is implemented only after the detailed notification specification is separately approved; it uses accurate rank/change where available and deduplicated processing. |
| AC-33 | The later daily-push specification defines first snapshot, unchanged rank, unranked and cap-reached cases, timing and copy before implementation; no misleading claims. |
| AC-34 | League push taps route to the relevant scoreboard or approved fallback; permission-denied and unsupported channels do not block participation. |
| AC-35 | Participant newsletter segmentation and delivery workflow respect subscription, consent, unsubscribe and suppression settings; cadence is approved before launch. |
| AC-36 | Launch runbook includes social post, approved paid boost and tagged destination; operator approval is required for publication/spend, with no advertising integration required. |
| AC-37 | Participants can submit optional league suggestions via the existing feedback mechanism with league-oriented copy and only a description field; confirmation and operator review remain available. |
| AC-38 | Ordinary Raub play remains available after the cap; any match feedback preserves replay and advertising sequence. |
| AC-39 | Server-authoritative outcomes determine league scores; client requests cannot award points directly. |
| AC-40 | Analytics capture exposure, enrollment, scoring, progress, cap, spectator conversion, communication and feedback without duplicate authoritative scoring or unnecessary personal data. |
| AC-41 | Conditional: approved social sharing/invitation links route correctly and support attribution and expired-league fallback. |
| AC-42 | UX discovery, operational workflow and blocking open decisions receive Product Owner approval before affected implementation. |
| AC-43 | Regression tests preserve ordinary Raub, matchmaking, guests, replay, ads and private invitations. |
| AC-44 | No monthly competition/leaderboard, automatic recurring league or dedicated tournament queue is introduced in the MVP. |
| AC-45 | A user joining at any time during the active league receives all 20 opportunities, irrespective of elapsed days; enrollment closes at the common deadline and prior matches are not scored. |
| AC-46 | A guest selecting next-league signup must create an account or sign in, then return to complete signup; a registered user signs up without repeating account creation. |
| AC-47 | After active-league enrollment or next-league signup, all users see an appropriate prompt/status explaining how to enable push for timely league updates; already-enabled, denied and unsupported states are handled without blocking participation. |
| AC-48 | After automatic publication of final results, a deduplicated final-results push targets all enrolled participants with permission and supported channels, including zero-match participants, and opens that league’s finalized results. |
| AC-49 | The finalized results screen shows final standings, winner recognition, personal final state and next-league signup CTA; previous results remain accessible. |
| AC-50 | The existing newsletter workflow supports the Product Owner’s manually prepared final-results newsletter and eligible participant segment. |
| AC-51 | UX discovery compares distinct placement alternatives with annotated user flows, provisional wireframes, tradeoffs and a recommendation; the Product Owner approves placement before implementation. |
| AC-52 | The operator can retrieve account-linked next-league signups with email/contact availability and signup status, without duplicate records; no automatic creation or launch of the next league. |
| AC-53 | When the next competition is manually launched, each valid advance signup is activated exactly once for that competition, with a fresh 20-attempt allowance and no repeat signup or reconfirmation. Ordinary play without explicit signup and participation in the previous league alone do not enroll a player. |
| AC-54 | A successful next-league signup shows a signed-up state rather than a duplicate signup CTA. At the next league start, eligible advance signups receive a launch notification leading to that competition, subject to channel permissions and availability; lack of push permission does not prevent participation. |

## 10. Success measurement and learning plan

Evaluate the first four manually launched, completed competitions if the Product Owner chooses to run four. Do not assume they happen on consecutive weeks. Set numerical success thresholds after establishing a baseline.

| Area | Metrics / questions |
| --- | --- |
| Enjoyment | Optional suggestions and qualitative feedback; would players compete again? |
| Awareness | League impressions, entry-point views, tutorial completion/reopen, scoreboard visits |
| Adoption | Signups / eligible exposed players; participants with scoring attempts / signups |
| Spectators | Non-participant scoreboard views, CTA clicks, interest signups, later actual enrollments |
| Repeat participation | Participation in the next manually launched league among eligible prior participants |
| Engagement | Completed matches and active days per player, before/after |
| Competition | Score distributions, top-10 gaps, ties, repeat winners, bot-mode mix |
| Cap | Share reaching 20, when reached, ordinary play after cap |
| Completion | Completion rate and player-attributable abandonment |
| Communications | Push/newsletter attempts, available delivery/open/click data, signups and opt-outs by channel |
| Acquisition | Attributed first-time players, registrations and first completed matches; paid vs organic separately |
| Guardrails | Replay, match start/wait time, errors, ordinary play, feedback about UX/friction |
| Operations | Time and manual steps needed to run each league; scoring and communication failures |

Suggested events (adapt to actual conventions): `league_viewed`, `league_tutorial_opened`, `league_join_started`, `league_joined`, `league_match_scored`, `league_cap_reached`, `league_scoreboard_viewed`, `league_next_interest_registered`, `league_progress_notification_sent`, `league_progress_notification_opened`, `league_final_result_viewed`, `league_feedback_submitted` and campaign attribution events. Use stable competition/game IDs, participation state, source and outcome where relevant. Avoid sending feedback text or contact information into product analytics unnecessarily.

Do not equate push send with delivery, email open with confirmed reading, or link click with acquisition. Higher retention among participants alone does not establish causation; account for self-selection and concurrent promotional campaigns. Compare pre-launch behavior and comparable non-participants where feasible.

## 11. Out of scope

- Monthly league, monthly leaderboard, other games and cross-game ranking.
- Automatic creation, opening or launch of recurring competitions, and unsolicited enrollment of prior participants. Activation of explicitly submitted advance signups into the next manually launched league is in scope.
- Dedicated matchmaking, fixed fixtures, round-robin, elimination brackets or live arenas.
- Daily caps, win-rate ranking, bonus attempts, best-of series, divisions, Elo and promotion/relegation.
- Paid entry, monetary prizes, premium scoring advantages, referral reward economy.
- New advertising platform integration, new email platform, general-purpose notification engine, public feedback forum or complex community features.
- Forced sharing or registration gates for ordinary gameplay.

## 12. Open decisions and approval checklist

| Decision | Proposed starting point / question | Required before |
| --- | --- | --- |
| Technical invalidation | Abandonment consumes one attempt and earns zero (confirmed); define verified technical invalidation exception and reconnect handling | Scoring |
| Exact eligible configuration mapping | Audit authoritative 21/four-seat/public fields and bot substitution semantics | Scoring |
| Match ordering and week boundary | First 20 eligible starts confirmed; define deadline/grace and late-result policy | Scoring/finalization |
| Pre-launch enrollment | Timing before start remains open; joining at any time during active league with full 20 attempts is confirmed | Enrollment |
| Next-league signup activation | No repeat signup or reconfirmation (confirmed); define idempotent activation, cancellation/opt-out handling, operator workflow and start notification when the next league is manually launched | Spectator CTA / lifecycle |
| Admin lifecycle | Manual creation/launch and automatic closure/finalization/publication confirmed; define date controls, recovery and final-result timing | Lifecycle |
| Ranking and winners | Shared positions confirmed; confirm display numbering, co-winner presentation and proposed no-minimum ranking threshold | Leaderboard |
| UX placement (high priority) | Compare multiple distinct models with current UX audit, user flows, wireframes and recommendation; approval required | UI |
| Tutorial | Rules available before joining (including guests) and always on demand for participants (confirmed); exact initial display mechanism, placement, final copy and dismissal UX remain for discovery | UI |
| Public display identity | Guest viewing access, names and privacy-safe fields | Scoreboard |
| Daily progress push (TBD) | Separate later specification: timing, baseline snapshots, copy, eligible states, frequency, deep links and permissions; final-results push confirmed | Communications |
| Newsletter | Product Owner prepares final newsletter; confirm existing provider, segment, other cadence and delivery workflow | Communications |
| Social campaign | Dates, copy, destination, audience and budget approval | Launch |
| Feedback | Existing feedback mechanism and description-only form confirmed; decide placement and final league-specific copy | Feedback |
| Sharing extension | Scope/priority and reuse from separate PRDs | Optional social implementation |

## 13. Delivery principle

Keep the player experience simple: join, understand three scoring outcomes, play eligible public Raub when convenient, follow the scoreboard and see who won. Make the league visible, support learning and feedback, and manually choose when to run the next competition. Automate reliable internal processing where appropriate, but do not automatically launch future leagues.

**Implementation instruction:** This PRD defines confirmed product intent and remaining decisions, not a completed technical specification. Inspect existing code and UX, report evidence and blockers, obtain Product Owner approval, then prepare the technical specification and independently testable implementation plan. Do not silently change eligibility, enrollment, scoring or manual league initiation. Prefer reuse and avoid overengineering.

## 14. Change log

**v0.2:** Confirmed explicit account-based enrollment, public four-player Raub to 21 with bots allowed and all private tables excluded, manual league initiation, prominent in-app discovery, launch communications, daily personalized participant push, participant newsletter, tutorial slider and on-demand rules, spectator scoreboard and next-league interest CTA, previous winner visibility and participant suggestions. Monthly league/leaderboard excluded. Retained seven-day duration, 20-match allowance and 3–1–0 scoring. Removed automatic recurring league launch from v0.1. Abandonment remains zero points; whether it consumes an allowance is explicitly open.


**v0.3:** Confirmed enrollment throughout the active league with all 20 attempts; first 20 eligible starts consume opportunities, including abandonment (zero points); explicit tutorial instruction to finish losing matches for one point; shared ranks; multi-model UX discovery; detailed daily progress push specification deferred; automatic finalization/publication and final-results push to all participants; Product Owner prepares final newsletter; account/email-linked next-league signup with post-signup push-enable guidance; reuse existing description-only feedback with league-specific copy. Retained all other v0.2 confirmed decisions. Technical invalidation, boundary policy, pre-launch timing, next-league conversion and detailed UX remain open.


**v0.4:** Confirmed pre-enrollment tutorial access for new users/non-participants, including guests, and permanent on-demand rules access for league participants. Next-league signup is a completed advance enrollment: no second signup or reconfirmation, activation into the next manually launched competition with the full allowance, signed-up state and launch notification subject to permissions. Manual league creation and launch remain unchanged. Updated discovery requirements, open decisions, out-of-scope boundaries and acceptance criteria (54 total). Exact tutorial presentation and technical activation/notification workflow remain for discovery.
