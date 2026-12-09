# A/B test `ads-v1` — oglasi protiv bez oglasa (Android)

Verzija 1.0, 6.12.2026. Ovo je hipoteza **H4** iz [HIPOTEZE.md](../HIPOTEZE.md). Dizajn testa je odobren u [PLAN_ANALITIKA_OGLASA.md](PLAN_ANALITIKA_OGLASA.md) §4. Ovaj dokument kaže kako se test pokreće i čita.

Kod je gotov i živ u 1.6.0 (`versionCode 20`). Nema novog koda. Test se uključuje u `kartaonica.com/admin/oglasi` (produkcija, `ADMIN_TOKEN`).

## Pokrenut 6.12.2026 ~20:55 (verzija iz admina, bilješka „Prvi test, 50/50")

Stvarne postavke se razlikuju od plana ispod (odluka vlasnika): publika Svi igrači, 100 % odmah (bez faze A od 20 %), traka **BN-01A** (ispod liste igara), IN-01 najviše 2/dan, razmak 20 min, svaka 2. partija, **zaštita 0 h / 1 partija** (oglasi od 2. završene partije, i prvog dana), ulaz u test od **1** završene partije. Prvih 11 dodjela u nekoliko minuta (6 kontrola / 5 B).

Posljedica za čitanje: D1 grupe B uključuje oglase prvog dana; poređenje sa kontrolom i dalje važi, ali ne i sa PMF pragovima.

## Postavka (plan)

| | |
|---|---|
| Grupe | `control` 50 %: bez banera i bez IN-01 · `b` 50 %: baner BN-01B na početnoj + IN-01 poslije brze partije, najviše 2 dnevno |
| Ulaz | Android 1.6.0+, 2+ završene partije; grupa se dodijeli pri prvom dohvatu konfiguracije i ostaje zauvijek (po UID-u) |
| Dan 0 | dan `ad_assignment`, ne `first_open` (D1/D7 ovdje se ne porede sa PMF pragovima) |
| Nagrade | ugašene (RW-01–04 nisu u prvom izdanju) |
| Saglasnost (EU) | obje grupe dobijaju dijalog, pa se razlikuju samo po oglasima |

## Koraci

### 1. Provjera sa pravim paketom (vlasnik)
1. Telefon sa 1.6.0 sa Play-a → Profil → „Podaci za podršku" → kopiraj UID.
2. `/admin/oglasi`: `enabled: true`, `audience: "testers"`, `testers: ["<UID>"]`, `IN-01` i `BN-01B` uključeni, **eksperiment isključen** (inače tester može pasti u kontrolu i ne vidi ništa).
3. I baner i IN-01 čekaju zaštitu novog korisnika: 24 h od prvog javljanja aplikacije serveru za oglase (prvo otvaranje 1.6.0) i više od 2 završene partije (`service.ts` `evaluate`, `automatic`). Admin ne dozvoljava manje od 24 h. Prije toga se vidi samo `ad_consent_result`. IN-01 zatim ide na svakoj drugoj završenoj brzoj partiji, najviše 2 dnevno, razmak 20 min.
4. Claude provjerava u PostHogu (upit Z ispod) da stižu `ad_consent_result`, `ad_banner_summary`, `ad_impression`, `ad_click`, `ad_closed`, `ad_revenue` i da je `currency` EUR.
5. Izbaciti testera iz spiska prije faze A (`testers: []`).

### 2. Faza A — 20 % publike, 2–3 dana
Polja koja se mijenjaju u odnosu na podrazumijevanu konfiguraciju:

```json
{
  "enabled": true,
  "audience": "all",
  "testers": [],
  "rolloutPercent": 20,
  "minCompletedMatches": 2,
  "placements": { "IN-01": true, "BN-01A": false, "BN-01B": true, "RW-01": false, "RW-02": false, "RW-03": false, "RW-04": false },
  "interstitial": { "dailyCap": 2, "cooldownMinutes": 20, "everyMatches": 2, "graceHours": 24, "graceMatches": 2 },
  "experiment": { "id": "ads-v1", "enabled": true, "controlPercent": 50, "aPercent": 0 }
}
```

Eksperiment je uključen **od prvog dana**. Bez njega bi svi podobni bili `b` i ne bi bilo kontrole.

**Prelazak u fazu B** (upit Z, svaki dan faze A):
- `ad_assignment` po grupi blizu 50/50 (odstupanje van ±3 standardne greške = greška u dodjeli, stop);
- kontrola nema nijedan `ad_impression` ni baner prikaz;
- greške prikaza (bez `no_fill`) < 20 % pokušaja;
- CTR banera < 3 % i < 20 % klikova ispod 1 s (rizik za AdMob nalog);
- nijedan igrač > 2 IN-01 u danu;
- bez skoka padova (Sentry, Play Console → Android vitals).

### 3. Faza B — 100 %
Promijeniti samo `rolloutPercent: 100`. ID i omjer ostaju isti, pa server ne mijenja postojeće grupe. **Nikad ne mijenjati `controlPercent` dok `ads-v1` traje** — server to odbija; novi omjer = novi ID.

### 4. Nadzor
Svakog ponedjeljka: upiti Z, R i A ispod + AdMob izvještaj (eCPM, fill, prihod po zemlji). Prihod u Sheet „Prihodi" ide iz AdMob-a, ne iz PostHoga.

**Zaustavi odmah** („Odmah isključi sve oglase") kad je ≥ 200 igrača po grupi i važi bilo šta od:
- D1 u `b` niži za ≥ 8 p.p. od kontrole;
- nastavak poslije brze partije u `b` niži za ≥ 15 p.p.;
- deinstalacije u Play Console naglo skoče poslije uključivanja.

### 5. Presuda
Poslije 4 sedmice od faze B ili kad svaka grupa ima ≥ 600 igrača (procjena: oko 10.1.2027). Pravila presude su u H4. Upis u `HIPOTEZE.md` (kolona „Stanje") i `PMF_PLAN.md` §6.
- Zadržati oglase → kontrola na 10 % pod novim ID-jem (`ads-v1-hold`), da se mjeri dugoročni efekat.
- Oborena → kill switch; sljedeći pokušaj sa manje oglasa (samo baner ili 1 IN-01 dnevno) kao nov test.

## Šta test može reći
Sa ~150–250 novih igrača sedmično po grupi, za 4 sedmice se primijeti tek razlika D1 od ±7 p.p. i D7 od ±5,5 p.p. Mala šteta (1–3 p.p.) se ne može dokazati ni odbaciti. Partije po igraču i nastavak poslije partije reaguju prvi. Prihod po aktivnom igraču je glavni odgovor na „koliko para".

Izmjerena osnova (kohorta Android 27.11., zamjena za kontrolu): 20 partija i 4,6 aktivnih dana u 7 dana po igraču; poslije 52 % završenih brzih partija isti igrač počne novu u 5 minuta.

## Upiti (PostHog SQL)

Vlasnikov uređaj je isključen po `person_id` (spisak u `docs/analytics.md`). Kad se nađe novi testni uređaj, dopuniti `NOT IN (...)` u sva tri upita.

### Z — zdravlje i prihod, po danu i grupi
```sql
SELECT toDate(toTimeZone(timestamp, 'Europe/Sarajevo')) AS dan, properties.variant AS variant,
  uniqIf(person_id, event = 'ad_impression' OR (event = 'ad_banner_summary' AND toFloat(properties.impressions) > 0)) AS vidjeli,
  uniqIf(person_id, event = 'ad_click') AS kliknuli,
  countIf(event = 'ad_impression') AS in01_prikazi,
  sumIf(toFloat(properties.impressions), event = 'ad_banner_summary') AS bn_prikazi,
  countIf(event = 'ad_click' AND properties.placement = 'IN-01') AS in01_klik,
  sumIf(toFloat(properties.clicks), event = 'ad_banner_summary') AS bn_klik,
  countIf(event = 'ad_click' AND toFloat(properties.ms_since_impression) BETWEEN 0 AND 999) AS klik_pod_1s,
  countIf(event = 'ad_show_failed' AND properties.reason != 'no_fill') AS greske,
  countIf(event = 'ad_show_failed' AND properties.reason = 'no_fill') AS no_fill,
  round(sumIf(toFloat(properties.value_micros), event IN ('ad_revenue', 'ad_banner_summary')) / 1000000, 3) AS prihod_procjena
FROM events
WHERE event IN ('ad_impression', 'ad_click', 'ad_show_failed', 'ad_revenue', 'ad_banner_summary')
  AND timestamp > now() - INTERVAL 14 DAY
  AND person_id NOT IN ('c0b97962-99a7-5a93-8dd3-518a7da59ea2')
GROUP BY dan, variant ORDER BY dan DESC, variant
```
Uz to omjer grupa: `SELECT properties.variant, uniq(person_id) FROM events WHERE event = 'ad_assignment' AND properties.experiment_id = 'ads-v1' GROUP BY 1`.

### R — povratak od ulaska u test (D1, D7)
Broje se samo igrači kojima je dan već prošao („zreli").
```sql
WITH a AS (
  SELECT person_id AS pid, argMin(properties.variant, timestamp) AS v, min(timestamp) AS t0
  FROM events
  WHERE event = 'ad_assignment' AND properties.experiment_id = 'ads-v1'
    AND person_id NOT IN ('c0b97962-99a7-5a93-8dd3-518a7da59ea2')
  GROUP BY person_id
), m AS (
  SELECT e.person_id AS pid,
    dateDiff('day', toDate(toTimeZone(a.t0, 'Europe/Sarajevo')), toDate(toTimeZone(e.timestamp, 'Europe/Sarajevo'))) AS dn
  FROM events e INNER JOIN a ON e.person_id = a.pid
  WHERE e.event = 'match_started' AND e.timestamp >= a.t0 AND e.timestamp < a.t0 + INTERVAL 9 DAY
)
SELECT a.v AS variant, count() AS u_grupi,
  countIf(a.t0 < now() - INTERVAL 2 DAY) AS zreli_d1,
  countIf(a.t0 < now() - INTERVAL 2 DAY AND a.pid IN (SELECT pid FROM m WHERE dn = 1)) AS d1,
  countIf(a.t0 < now() - INTERVAL 8 DAY) AS zreli_d7,
  countIf(a.t0 < now() - INTERVAL 8 DAY AND a.pid IN (SELECT pid FROM m WHERE dn = 7)) AS d7,
  countIf(a.t0 < now() - INTERVAL 8 DAY AND a.pid IN (SELECT pid FROM m WHERE dn BETWEEN 6 AND 8)) AS d6_8
FROM a GROUP BY variant ORDER BY variant
```

### A — angažman u 7 dana od ulaska
Nastavak se mjeri isto u obje grupe: od završene brze partije (tačka gdje bi IN-01 bio) do sljedećeg `match_started` u 5 min. Tako se porede svi dodijeljeni, ne samo oni koji su vidjeli oglas.
```sql
WITH a AS (
  SELECT person_id AS pid, argMin(properties.variant, timestamp) AS v, min(timestamp) AS t0
  FROM events
  WHERE event = 'ad_assignment' AND properties.experiment_id = 'ads-v1'
    AND person_id NOT IN ('c0b97962-99a7-5a93-8dd3-518a7da59ea2')
  GROUP BY person_id HAVING t0 < now() - INTERVAL 7 DAY
), e AS (
  SELECT ev.person_id AS pid, ev.event AS event, ev.timestamp AS ts, ev.properties.mode AS mode, ev.properties.end_reason AS er
  FROM events ev INNER JOIN a ON ev.person_id = a.pid
  WHERE ev.event IN ('match_started', 'match_ended') AND ev.timestamp >= a.t0 AND ev.timestamp < a.t0 + INTERVAL 7 DAY
), per AS (
  SELECT pid,
    countIf(event = 'match_started') AS starts,
    uniqIf(toDate(toTimeZone(ts, 'Europe/Sarajevo')), event = 'match_started') AS days,
    countIf(event = 'match_ended' AND er = 'abandoned') AS abandoned,
    arraySort(groupArrayIf(ts, event = 'match_started')) AS st,
    groupArrayIf(ts, event = 'match_ended' AND mode = 'quick_play' AND er = 'completed') AS qe
  FROM e GROUP BY pid
)
SELECT a.v AS variant, count() AS igraca,
  round(avg(coalesce(per.starts, 0)), 2) AS partija_po_igracu_7d,
  round(avg(coalesce(per.days, 0)), 2) AS aktivnih_dana_7d,
  round(avg(coalesce(per.abandoned, 0)), 2) AS napustenih_po_igracu,
  sum(length(per.qe)) AS brzih_zavrsetaka,
  sum(arrayCount(x -> arrayExists(s -> s > x AND s <= x + INTERVAL 5 MINUTE, per.st), per.qe)) AS nastavljeno_5min
FROM a LEFT JOIN per ON per.pid = a.pid
GROUP BY variant ORDER BY variant
```

### IZVJEŠTAJ — sve po grupi, prvih 7 dana od ulaska (za PostHog insight)
Jedan red po grupi: odigrane, završene i napuštene partije po igraču, aktivni dani, nastavak poslije brze partije (%), prikazi oglasa po igraču, prihod (procjena) i prihod po aktivnom danu igrača. Igrači ušli prije < 7 dana su uključeni sa onim što su do sada odigrali, pa se brojke u toku sedmice penju; za presudu čitati upite R i A (samo „zreli").
```sql
WITH a AS (
  SELECT person_id AS pid, argMin(properties.variant, timestamp) AS v, min(timestamp) AS t0
  FROM events
  WHERE event = 'ad_assignment' AND properties.experiment_id = 'ads-v1'
    AND person_id NOT IN ('c0b97962-99a7-5a93-8dd3-518a7da59ea2')
  GROUP BY person_id
), e AS (
  SELECT ev.person_id AS pid, ev.event AS event, ev.timestamp AS ts, ev.properties.mode AS mode, ev.properties.end_reason AS er,
    toFloat(ev.properties.value_micros) AS micros, toFloat(ev.properties.impressions) AS imp
  FROM events ev INNER JOIN a ON ev.person_id = a.pid
  WHERE ev.event IN ('match_started', 'match_ended', 'ad_revenue', 'ad_banner_summary', 'ad_impression')
    AND ev.timestamp >= a.t0 AND ev.timestamp < a.t0 + INTERVAL 7 DAY
), per AS (
  SELECT pid,
    countIf(event = 'match_started') AS starts,
    countIf(event = 'match_ended' AND er = 'completed') AS completed,
    countIf(event = 'match_ended' AND er = 'abandoned') AS abandoned,
    uniqIf(toDate(toTimeZone(ts, 'Europe/Sarajevo')), event = 'match_started') AS days,
    sumIf(micros, event IN ('ad_revenue', 'ad_banner_summary')) AS micros,
    countIf(event = 'ad_impression') + sumIf(imp, event = 'ad_banner_summary') AS ads_seen,
    arraySort(groupArrayIf(ts, event = 'match_started')) AS st,
    groupArrayIf(ts, event = 'match_ended' AND mode = 'quick_play' AND er = 'completed') AS qe
  FROM e GROUP BY pid
)
SELECT a.v AS grupa, count() AS igraca,
  round(avg(coalesce(per.starts, 0)), 2) AS odigranih_po_igracu,
  round(avg(coalesce(per.completed, 0)), 2) AS zavrsenih_po_igracu,
  round(avg(coalesce(per.abandoned, 0)), 2) AS napustenih_po_igracu,
  round(avg(coalesce(per.days, 0)), 2) AS aktivnih_dana,
  round(100 * sum(arrayCount(x -> arrayExists(s -> s > x AND s <= x + INTERVAL 5 MINUTE, per.st), per.qe)) / greatest(sum(length(per.qe)), 1), 1) AS nastavak_pct,
  round(sum(per.ads_seen) / greatest(count(), 1), 1) AS prikaza_po_igracu,
  round(sum(per.micros) / 1000000, 2) AS prihod_eur,
  round(sum(per.micros) / 1000000 / greatest(sum(per.days), 1), 4) AS prihod_po_aktivnom_danu
FROM a LEFT JOIN per ON per.pid = a.pid
GROUP BY grupa ORDER BY grupa
```

## Napomene
- PostHog MCP ključ je samo za čitanje, pa dashboard „Oglasi" (§5 plana analitike) nije napravljen. Upiti iznad ga zamjenjuju; dashboard se može složiti ručno iz njih (SQL insight).
- `variant` na događajima je grupa u trenutku događaja. Za povratak i angažman važi grupa iz prvog `ad_assignment`.
- Igrač koji promijeni uređaj bez naloga dobija nov UID i može dobiti drugu grupu; takvih je malo i jednako u obje grupe.

## Drugi krug: `ads-v1-agresive` (objavljeno 8.12.2026 u 20:51)

Isti omjer (kontrola 50 % / B 50 %, A 0 %), novi ID, **IN-01 poslije svake brze partije**: najviše 10 dnevno, razmak 11 min, `everyMatches` 1, zaštita 0 h / 0 partija. Stanje prije objave (ads-v1): 142 B / 155 kontrola, nema razlike u angažmanu, ali samo 23 % B igrača je vidjelo oglas (vidi analizu 8.12.). Ne mijenjati `controlPercent` ni ID dok test traje.

**Pazi pri čitanju:**
- Svi se dodjeljuju ponovo, pa prvih dana većina u novom testu su stari igrači. Prva mjerenja (8.12. 20:50): 17 dodjela, nijedan nov igrač; samo 7 je ostalo u istoj grupi (3 B→B, 4 kontrola→kontrola), 10 je promijenilo grupu. Zato za presudu koristi samo prvu dodjelu u novom ID-ju i obavezno odvoji po `staro` (upit P): igrač koji je dva dana bio u B i sad je u kontroli nije čista kontrola.
- Najčistije poređenje je među **novim** igračima (`staro = 'novi igrac'`); stari se čitaju kao dopuna.
- Prihod iz PostHoga je procjena (`ad_revenue` nema u taxonomiji), prava cifra je u AdMob-u.
- Dan 0 = dan prve dodjele u `ads-v1-agresive`. Zreo D1 je tek 10.12.2026 poslije 20:51.

### P — sastav grupa (nova grupa × stara grupa)
```sql
WITH n AS (
  SELECT person_id AS pid, argMin(properties.variant, timestamp) AS v
  FROM events
  WHERE event = 'ad_assignment' AND properties.experiment_id = 'ads-v1-agresive'
    AND person_id NOT IN ('c0b97962-99a7-5a93-8dd3-518a7da59ea2')
  GROUP BY person_id
), o AS (
  SELECT person_id AS pid, argMin(properties.variant, timestamp) AS ov
  FROM events WHERE event = 'ad_assignment' AND properties.experiment_id = 'ads-v1'
  GROUP BY person_id
)
SELECT n.v AS novo, coalesce(o.ov, 'novi igrac') AS staro, count() AS igraca
FROM n LEFT JOIN o ON o.pid = n.pid
GROUP BY novo, staro ORDER BY novo, staro
```

### Z, R, A i IZVJEŠTAJ za `ads-v1-agresive`
U gornjim upitima (Z, R, A, IZVJEŠTAJ) zamijeni `'ads-v1'` sa `'ads-v1-agresive'`. Za Z dodaj uslov `AND timestamp > toDateTime('2026-12-08 20:51:00', 'Europe/Sarajevo')`, jer `variant` na događajima prije objave pripada starom testu. Za sastav po `staro` dodaj u IZVJEŠTAJ `LEFT JOIN` na `o` iz upita P i grupiši i po `coalesce(o.ov, 'novi igrac')`.

**Zaustavi** (iste granice kao gore, ≥ 200 po grupi): D1 u `b` niži ≥ 8 p.p., nastavak poslije brze partije niži ≥ 15 p.p., deinstalacije skoče. Dodatno za ovaj krug: CTR banera/IN-01 klikovi ispod 1 s i `ad_show_failed` (`not_loaded` je 8.12. bio skoro koliko i prikazi — ako izloženost ne naraste, test opet mjeri „bez oglasa").
