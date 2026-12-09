# Newsletter — Resend Broadcasts i mjerenje u PostHogu

Postupak za svaki mejl igračima (od 5.12.2026, prvi je `email-1.6.0.html`, kampanja `remi_launch`).
Raniji mejlovi su išli BCC-om iz Titana sa `utm_source=email` i odjavom preko odgovora; od sada Resend.

> **Slanje odobrava samo vlasnik.** Claude priprema šablon, provjerava linkove i (na zahtjev)
> pravi nacrt broadcasta, ali NIKAD ne pritišće „Send" i ne zove API za slanje
> (`POST /broadcasts/{id}/send`) — ni kad je nacrt gotov, ni kad je testni mejl prošao.

## 1. Šablon

- Polazi se od zadnjeg mejla (`docs/marketing/email-*.html` + `.txt`): isto zaglavlje, boje
  (`#1f5a3c`, `#e6d9b8`, `#f3efe6`), font, širina 560 px, Google Play oznaka, podnožje.
- Podnožje nosi odjavu: `<a href="{{{RESEND_UNSUBSCRIBE_URL}}}">Odjavi se jednim klikom</a>`
  (u `.txt` gola varijabla). Resend je zamijeni linkom po primaocu i sam doda `List-Unsubscribe` zaglavlje.
- **Bez piksela i bez vlastitog praćenja klikova.** Otvaranja i klikove broji Resend
  (preusmjerava linkove kroz svoj domen; parametri linka ostaju netaknuti).
- Slike moraju biti javne prije slanja: `apps/web/public/email/…` na `production` grani,
  ili zvanična oznaka sa Googleovog servera
  (`https://play.google.com/intl/en_us/badges/static/images/badges/hr_badge_web_generic.png`).

## 2. UTM

Svaki link na `kartaonica.com` i na Play stranicu Kartaonice:

| Parametar | Vrijednost |
|---|---|
| `utm_source` | `newsletter` |
| `utm_medium` | `email` |
| `utm_campaign` | jedno ime po mejlu, npr. `remi_launch` |
| `utm_content` | jedno ime po linku: `main_cta`, `web_cta`, `update`, `invite`, `badge`… |

- Vrijednosti su samo `[a-z0-9_]`. **Nikad e-mail, ime, ID naloga ili drugi lični podatak** —
  isti link dobijaju svi primaoci.
- Postojeći parametri ostaju (`?igra=remi&utm_…`).
- **Play link:** UTM ide u `referrer`, kodiran:
  `https://play.google.com/store/apps/details?id=com.kartaonica.zandar&referrer=utm_source%3Dnewsletter%26utm_medium%3Demail%26utm_campaign%3D<kampanja>%26utm_content%3D<link>`
- Provjera i označavanje:
  ```
  node scripts/newsletter-check.mjs docs/marketing/email-X.html docs/marketing/email-X.txt
  node scripts/newsletter-check.mjs --campaign ime_kampanje <fajlovi>   # upiše source/medium/campaign, ostalo ostavi
  ```
  Pada (exit 1) ako link nema UTM ili `utm_content`, ako se `utm_content` ponavlja, ako su
  dvije kampanje u istom mejlu, ako ima `@`, ako nema odjave ili ako postoji slika 1×1.
  `utm_content` se piše ručno — skripta ga ne izmišlja.

## 3. Resend

Jednom:
1. **Domen pošiljaoca verifikovan u Resendu** (SPF/DKIM u GoDaddy DNS-u za `kartaonica.com`).
   Stanje 1.12.2026: DKIM za Resend nije postojao, a DMARC je `quarantine` — bez verifikacije mejl ide u spam ili se ne šalje.
2. **Kontakti:** CSV sa kolonom `email` (ime nije potrebno), uvezen kao audience/segment „Kartaonica — igrači".
   Prije uvoza izbaciti one koji su ranije odgovorili „Odjava". Odjavljene Resend dalje vodi sam.

Za svaki mejl:
1. `newsletter-check.mjs` prolazi na `.html` i `.txt`.
2. Resend → Broadcasts → novi: pošiljalac (npr. `Kartaonica <info@kartaonica.com>`), reply-to
   `info@kartaonica.com` (odgovori se čitaju), naslov, preheader, HTML iz fajla, tekst iz `.txt`.
3. Testni mejl sebi (Gmail na telefonu): slike, dugmad, Play oznaka, link za odjavu vodi na Resend stranicu.
4. **Vlasnik odobrava i sam šalje** (ili zakazuje). Datum, broj primalaca i kampanja se upisuju u memoriju/changelog.

## 4. Mjerenje

**Resend:** isporučeno, otvaranja, klikovi po linku, odjave, odbijeni.

**PostHog (samo produkcija):**
- Web: posthog-js sa linka uzme `utm_*` na `$pageview`, `first_open`, `landing_engaged`…
  Serverski `match_started` / `match_ended` dijele isti `person_id` (guest ID iz pregledača ide i na server),
  pa se igra veže za kampanju preko osobe. Provjereno 5.12.2026 na ranijim mejlovima:
  `remi_beta` 17 osoba sa UTM-om → 12 sa `match_started` i `match_ended`; `stats` 3 → 2; `release_150` 2 → 1.
- Upit (od datuma slanja):
  ```sql
  WITH clicked AS (
    SELECT person_id AS pid,
           argMin(properties.utm_content, timestamp) AS link,
           min(timestamp) AS t0
    FROM events
    WHERE timestamp >= toDateTime('<datum slanja>')
      AND properties.utm_campaign = '<kampanja>'
    GROUP BY person_id
  )
  SELECT c.link AS link,
         count() AS persons,
         countIf(g.started > 0) AS played,
         countIf(g.ended > 0) AS finished
  FROM clicked AS c
  LEFT JOIN (
    SELECT person_id AS pid,
           countIf(event = 'match_started') AS started,
           countIf(event = 'match_ended') AS ended
    FROM events
    WHERE timestamp >= toDateTime('<datum slanja>')
      AND event IN ('match_started', 'match_ended')
      AND person_id IN (SELECT pid FROM clicked)
    GROUP BY person_id
  ) AS g ON g.pid = c.pid
  GROUP BY link
  ```
  (Strože: igra poslije klika — dodati `min(timestamp)` po osobi i uporediti sa `t0`.)

### Android — šta se vidi, a šta ne

| Ko klikne | Šta se desi | U PostHogu |
|---|---|---|
| Nema aplikaciju, Play link → instalira | Play preda `referrer` pri prvom pokretanju | `app_install_attributed` sa `utm_*` na osobi iz aplikacije, pa njeni `match_*` (`platform = android`). Viđeno za `stats` (1 osoba). |
| Već ima aplikaciju, Play link → „Ažuriraj"/„Otvori" | Play referrer se ne šalje (samo pri instalaciji) | **Ništa.** Klik broji samo Resend. |
| Link na `kartaonica.com` na Androidu sa aplikacijom | App Links hvataju samo `/room/…`, početna ostaje u pregledaču | Web osoba sa `utm_*`, ne aplikacija |
| Isti igrač na webu i u aplikaciji | Nema `identify` — svaki uređaj/pregledač je zasebna osoba | Dvije osobe; veza samo preko kampanje |

Za postojeće korisnike aplikacije učinak se zato čita indirektno: Resend klik na `update`/`main_cta`
i rast `app_version` nove verzije u PostHogu poslije slanja.

## 5. Lični podaci

- Spisak adresa ne ide u repo ni u PostHog; UTM ne nosi ništa po primaocu.
- Kontakti žive u Resendu (obrađivač); politika privatnosti treba da ga pomene prije prvog slanja
  (pravni pregled je otvoren i za ranije mejlove).
