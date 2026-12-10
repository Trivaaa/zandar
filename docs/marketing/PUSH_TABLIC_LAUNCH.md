# Push „Tablić je stigao" (1.7.0) — plan slanja kroz Firebase konzolu

Za: vlasnik (šalje sam). Pripremljeno 10.12.2026. Prati newsletter `tablic_launch` (`email-1.7.0.html`).

## 1. Kada

- Tek kad je 1.7.0 odobrena na Play-u, i to **2–3 dana poslije**: tada je većina telefona sama ažurirala aplikaciju. Stara 1.6.1 na dodir otvara samo početnu, jer je tamo Tablić još „uskoro".
- **Ne isti dan kao newsletter.** Push ide dan poslije mejla, da se rezultati ne miješaju.
- **U 19:00 po vremenu primaoca** (Firebase: Scheduling → „Recipient time zone"). Nikad između 23 i 9 (isto pravilo kao podsjetnici).
- Taj dan server šalje i svoje podsjetnike (d1/d3/d7). Neko može dobiti dva obavještenja. Prihvatljivo za jednu najavu, ali ne ponavljati.

## 2. Firebase konzola (projekat `kartaonica---production`)

Messaging → New campaign → **Notifications**

| Polje | Vrijednost |
|---|---|
| Notification title | `Tablić je stigao 🃏` |
| Notification text | `Igraj 2 na 2 ili 1 na 1 do 51. Ko prvi pravi tablu?` |
| Notification image | prazno |
| Notification name | `tablic_launch_push` (vidi se samo u konzoli) |
| Target → App | `com.kartaonica.zandar` |
| Target → **and** Version | `1.7.0` (ako konzola nudi uslov verzije; bez njega pošalji svima, stari paket otvori početnu) |
| Scheduling | određeni dan, 19:00, **Recipient time zone** |
| Conversion events | ništa (mjeri se u PostHogu) |
| Android notification channel | `podsjetnici` |
| Sound | uključen |
| Expires | 1 dan |

**Custom data** (Additional options; ključevi i vrijednosti tačno ovako, mala slova):

| Ključ | Vrijednost | Zašto |
|---|---|---|
| `type` | `reminder` | Jedina vrsta za koju aplikacija na dodir otvara početnu sa igrom na vrhu |
| `game` | `tablic` | Tablić na vrh početne (`/?igra=tablic`); ide i u `push_opened.game` |
| `reason` | `campaign` | Odvaja ovu poruku od pravih podsjetnika u analitici |
| `step` | `tablic_launch` | Ime kampanje u `push_opened.step` |
| `notification_id` | `tablic_launch_AAAAMMDD` (datum slanja, npr. `tablic_launch_20261213`) | Ključ za „ko je otvorio" |

Bez Custom data poruka i dalje stiže, ali dodir otvori aplikaciju bez Tablića na vrhu, a u PostHogu bude `type: "unknown"` bez ID-a.

## 3. Proba prije slanja

Proizvodna aplikacija ne pokazuje FCM token, pa je „Send test message" teško izvesti. Umjesto toga:

1. Ista kampanja u Firebase projektu **`kartaonica---staging`**, cilj `com.kartaonica.zandar.staging`, „Now". Staging APK na S10e ima isti kod kao 1.7.0.
2. Na telefonu provjeriti:
   - poruka stiže u kanal „Podsjetnici";
   - dodir otvara početnu sa Tablićem na vrhu;
   - Igraj kreće 2 na 2.

   Staging ne šalje PostHog, pa se tu provjerava samo tok.
3. Tek onda zakazati produkciju.

## 4. Ko je otvorio (PostHog, samo produkcija)

Na dodir aplikacija šalje `push_opened` sa `type=reminder`, `reason=campaign`, `step=tablic_launch`, `game=tablic`, `notification_id=…` i `app_version`.

**Osobe koje su otvorile i šta su uradile u 24 h:**
```sql
WITH opened AS (
  SELECT person_id AS pid, min(timestamp) AS t0, any(properties.app_version) AS ver
  FROM events
  WHERE event = 'push_opened'
    AND properties.notification_id = 'tablic_launch_AAAAMMDD'
    AND timestamp >= toDateTime('AAAA-MM-DD 00:00:00')
  GROUP BY person_id
)
SELECT o.pid, o.t0, o.ver,
       countIf(e.event = 'match_started' AND e.properties.game = 'tablic') AS tablic_started,
       countIf(e.event = 'match_ended'   AND e.properties.game = 'tablic') AS tablic_ended
FROM opened o
LEFT JOIN events e ON e.person_id = o.pid
  AND e.timestamp BETWEEN o.t0 AND o.t0 + INTERVAL 24 HOUR
  AND e.event IN ('match_started', 'match_ended')
GROUP BY o.pid, o.t0, o.ver
ORDER BY o.t0
```
Ime ili nadimak osobe (ako ima nalog) je u osobinama osobe u PostHogu. Gost je samo ID.

**Stopa otvaranja:** broj osoba iz upita ÷ „Sends" iz izvještaja kampanje u Firebase konzoli. „Sends" je broj poruka koje je FCM prihvatio, a ne broj isporučenih.

**Ograničenja:**
- Ne broje se igrači koji su aplikaciju otvorili sami, bez dodira, ni oni kojima je aplikacija bila otvorena kad je poruka stigla (Android je tada ne prikaže).
- Doseg imaju samo uređaji sa datom dozvolom za obavještenja i registrovanim tokenom.
- Bez kontrolne grupe ovo je doseg i odziv, a ne dokaz da push vraća igrače. Za to postoji Firebase A/B test obavještenja (kontrolna grupa 10 %), ako bude potreban.

## 5. Podsjetnici ostaju čisti

Poruka nosi `type=reminder`, pa bi ušla u lijevak podsjetnika `en4fwTq1`. Na drugi korak lijevka (`push_opened`) treba dodati filter `reason != campaign`. Isto važi za svaki upit o podsjetnicima rađen poslije ovog slanja.
