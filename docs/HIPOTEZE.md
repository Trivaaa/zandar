# Kartaonica — hipoteze

> **Verzija 1.2, 29.11.2026** (1.0 istog dana: H1–H10; 1.1 dodaje H11–H15; 1.2 dodaje H16 i tri ponude u H3). Šta mora biti tačno da bi Kartaonica bila biznis, i kojim testom to saznajemo.
> Nastalo iz pregleda metrika od 29.11.2026. (`docs/PMF_PLAN.md` §6, „hipoteze i prihod"). Pravila čitanja (tačan N-ti dan, n ≥ 100, odvojeno po igri, platformi i izvoru) važe iz `PMF_PLAN.md` §2.2. Pragovi za D1/D7/D30 i Sean Ellis su odluka vlasnika. Pragove za H3–H9 i H11–H16 (i donje granice „oboreno") predložio je Claude, vlasnik ih može mijenjati prije početka testa, ne poslije.
> Presuda se upisuje u kolonu „Stanje" i u dnevnik `PMF_PLAN.md` §6. Hipoteza se ne briše kad padne.

## Redoslijed

H1, H2 i H3 odlučuju o svemu. Ako padne H1 ili H2, nema skaliranja. Ako padne H3, projekat ostaje hobi koji se sam plaća.

| # | Hipoteza | Test | Potvrđeno | Oboreno | Rok | Stanje |
|---|---|---|---|---|---|---|
| **H1** | Raub na Androidu ima trajan povratak | D7 kohorti 22.–25.11. (n = 116), pa D30 | D7 ≥ 15 %, D30 ≥ 6 %, D30/D7 ≥ 0,5 | D7 < 10 % ili D30 < 3 % | 3.12. / 26.12. | **D7 prošao (6.12.): 41 % (47/116)**; D30 čeka 26.12. |
| **H2** | Drži i hladna Android publika, ne samo ona koja je prešla sa weba | App oglas (`utm_source=apps.facebook.com`), n ≥ 100 | D1 ≥ 45 %, D7 ≥ 15 % | D1 < 35 % | D1 ~3.12., D7 ~10.12. | **D1 prošao (6.12.): 49 % (106/215)**; D7 kohorti 26.–29.11. 20 % (18/89, n < 100, trend); oglas stao ~4.12., pa n ≥ 100 za D7 stiže tek sa kohortom 30.11.–5.12. (~12.12.) |
| **H3** | Dio igrača bi platio | Lažna vrata, tri ponude, svaki igrač vidi samo jednu (nasumično, stalno): „Bez reklama 2,99 €", „Kartaonica+ 30 dana 2,99 €", „Sto bez reklama za ekipu 4,99 €". Igrači sa 10+ mečeva, n ≥ 100 po ponudi koji su vidjeli | zbirno ≥ 5 % klikne cijenu | zbirno < 2 % | 10.–20.12. | nije počelo |
| **H4** | Reklame vrijede više nego što kvare | A/B 50/50, samo Android, ne prvog dana | ≥ 0,004 €/DAU i pad D7 ≤ 2 p.p. | < 0,002 €/DAU ili veći pad D7 | januar 2027 | **test spreman (6.12.):** `ads-v1`, runbook `docs/Specs/AB_ADS_V1.md`; čeka provjeru sa pravim paketom, pa 20 % → 100 % |
| **H5** | Ljudi za stolom uzrokuju povratak | A/B: prozor uparivanja 2 s naspram 10–15 s, Raub, vršni sati | mečevi sa 2+ čovjeka ≥ 15 % i D3 +5 p.p. | D3 isti ili manje započetih partija | poslije H1 | nije počelo |
| **H6** | Druga završena partija prvog dana podiže povratak | A/B za novog web igrača: kraća prva Raub partija | D3 +5 p.p. | više završenih, isti D3 | poslije H1 | nije počelo |
| **H7** | Igrači dovode igrače | Poziv ekipe na kraju partije | ≥ 5 % pozivača i ≥ 0,1 novog igrača po igraču | < 3 % pozivača | januar 2027 | nije počelo, danas 2,2 % |
| **H8** | Cijena igrača drži na većem budžetu | 7 → 20–30 €/dan, samo ako prođu H1 i H2 | ≤ 0,10 € po igraču koji je zaigrao | > 0,20 € | 20.12.–6.1. | nije počelo, danas ≈ 0,05 € |
| **H9** | Dijaspora vrijedi više | Bela oglas DE/AT/CH/SE, n ≥ 100 | D7 kao u regiji i klik na cijenu ≥ 2× | cijena igrača > 5× | januar 2027 | nije počelo |
| **H10** | Proizvod bi igračima nedostajao | Sean Ellis anketa, 10+ mečeva (305 igrača 29.11.) | ≥ 40 % „jako razočaran" | < 25 % | odmah | **odbačeno 29.11.2026, odluka vlasnika: gledamo samo stvarno ponašanje; „nedostajao bi" se čita iz D30 i D30/D7 (H1)** |

### Više igara na jednom mjestu (H11–H15)

Provjeravaju želju vlasnika od 29.11.2026. da prednost Kartaonice bude više igara na jednom mjestu. H13 je odbačena zajedno sa anketom H10 (29.11.2026); iz ponašanja to pitanje mjeri H11.

| # | Hipoteza | Test | Potvrđeno | Oboreno | Rok | Stanje |
|---|---|---|---|---|---|---|
| **H11** | Druga igra produžava život igrača | A/B na kraju 3. završene partije iste igre: „Probaj i Belu" | aktivni dani u 14 dana +15 % | bez razlike, ili pad u glavnoj igri | poslije H1 | nije počelo |
| **H12** | Nova igra dovodi nove ljude, ne samo seli postojeće | Remi uz oglas, n ≥ 100 | ≥ 50 % Remi igrača novi ili neaktivni 7+ dana i D1 Android ≥ 35 % | < 25 % | kad Remi izađe | nije počelo |
| **H13** | Igrači nas doživljavaju kao mjesto za više igara | Uz Sean Ellis, otvorena pitanja: „Šta bi ti najviše nedostajalo?" i „Šta bi koristio umjesto Kartaonice?" | ≥ 30 % spontano pomene više igara | < 10 % | uz H10 | **odbačeno 29.11.2026 (anketa, odluka vlasnika); pitanje iz ponašanja mjeri H11** |
| **H14** | Ekipa mijenja igru za istim stolom | Privatni sto sa izborom igre poslije partije | ≥ 20 % privatnih stolova promijeni igru | < 5 % | poslije H1 | nije počelo |
| **H15** | Lora dovodi igrače iz Srbije | Lažna vrata, pa oglas ako prođu | ≥ 25 % koji su vidjeli tapne (Android) | < 12 % | poslije 3.12. | nije počelo |

### Naplata (H16)

| # | Hipoteza | Test | Potvrđeno | Oboreno | Rok | Stanje |
|---|---|---|---|---|---|---|
| **H16** | Sto bez reklama za ekipu privlači više od ličnog „Bez reklama" | Ista lažna vrata kao H3, poređenje ponuda po osobi koja je vidjela | ≥ 1,5× klikova i razlika van intervala greške | manje klikova nego lična ponuda, razlika van intervala greške | uz H3 | nije počelo |

Rezultat između „potvrđeno" i „oboreno" je neodlučeno: test se produžava ili ponavlja, i tako se i upisuje.

## Podloga i ograde po hipotezi

- **H1.** D1–D5 za Raub Android: 71 / 52 / 45 / 49 / 58 % (n 150 / 116 / 58 / 39 / 12). Stariji igrači su upozorenje: D14 1/55, D30 0/29, uz slabiji proizvod i mali n.
- **H2.** Dosadašnja Android publika je velikim dijelom prošla sa weba poslije oglasa.
- **H3.** Klik na cijenu je interes, a ne kupovina, pa je stvarna prodaja niža. Orijentiri: Tablić 3,99 € bez reklama, Tablić Masters 30 dana 2,99 €, Trickster 5,99 $ mjesečno. Danas 311 igrača ima 10+ partija (246 bar 3 aktivna dana), dakle ~100 po ponudi. Na n = 100 je 5 % samo 5 klikova (interval oko 2–11 %), zato presuda ide zbirno. „Paket podloga" je izbačen: interes za izgled stola je slab (49 promjena podloge od 22.11., uz slabo vidljiv izbor), pa kozmetika ide kao dodatak uz Kartaonica+.
- **H4.** Test: `ads-v1`, kontrola 50 % bez oglasa, grupa `b` 50 % baner + IN-01 (do 2 dnevno), ulaz poslije 2 završene partije; dan 0 = ulazak u test (`docs/Specs/AB_ADS_V1.md`). ⚠ Prag „pad D7 ≤ 2 p.p." ovaj promet ne može potvrditi: za 4 sedmice test vidi tek razliku od ~±5,5 p.p. u D7. Ako D7 nije značajno niži, a prihod prođe prag, presuda je „prihod potvrđen, šteta ispod ~5 p.p. nije isključena". Prihod po DAU je model (`BUSINESS_CASE.md` §5.6). Cijene prikaza za BiH, RS i HR nisu poznate. Ostatak računice: Vercel Hobby ne dozvoljava komercijalnu upotrebu, pa prije reklama treba Pro.
- **H5.** Igrači koji su prvog dana sjeli sa čovjekom: D1 87 % naspram 59 % (Android) i 45 % naspram 28 % (web). Dio je samoizbor, zato A/B. Procjena: 1,13 Raub početaka u minuti od 20 do 22 h daje ~4 % uparivanja za 2 s (izmjereno 15/351), ~17 % za 10 s, ~25 % za 15 s.
- **H6.** D3 igrača sa 2+ završene partije prvog dana: Android 23/44 naspram 20/72, web 27/83 naspram 23/240. To je veza, ne uzrok: ko voli igru, i igra više. Kandidat za definiciju aktivacije, odluka tek poslije D7. **30.11.2026:** aktivacija je definisana (`PMF_PLAN.md` §2.1: dvije partije započete u 24 h od `first_open`), pa se H6 čita i po njoj, na svim dodijeljenim korisnicima. Kraća partija mehanički diže završetak i lakše je započeti drugu, zato odlučuje povratak. Pragovi u tabeli nisu mijenjani.
- **H7.** Sedmica od 23.11.: 27 pozivača od 1.250 igrača.
- **H8.** 48,72 € od 22.11. (potrošnja upisana do 28.11.) na ~1.018 igrača sa oglasnim izvorom. Isti čovjek na webu i u aplikaciji broji se dvaput.
- **H11.** Od 22.11.: 214 od 287 igrača sa 10+ partija igra 2+ igre, ali 201 od 287 igra bar 80 % partija u jednoj. Od povratnika (kohorte 22.–26.11.) 234/437 igra i drugu igru, a 53/437 se vratilo samo zbog druge. Više igara prvog dana ne ide uz veći D1: sa 2–3 partije je Android 28/50 naspram 31/40 sa jednom igrom, web 13/56 naspram 42/94. Veza, ne uzrok.
- **H12.** Lažna vrata Remi: Android 35 % (164/467), web 15 % (129/871). Tablić: 25 % (128/507) i 8 % (84/1.076).
- **H13.** Regionalni portali sa više igara postoje (29.11.): Morska vila 7 igara, Kartaš 7+, Playtoy 3 kartaške. Broj igara sam po sebi nije jedinstven.
- **H14.** Danas to nije moguće bez novog stola, a pozivnice šalje 2,2 % igrača. Kod pregledanih konkurenata nismo našli da se to ističe.
- **H15.** Lora (bigosaur) ima 100 K+ instalacija i ocjenu 3,5, a od avgusta 2026. recenzije se žale na prijavu. Orijentir za prag su lažna vrata za Remi i Tablić. Nova lažna vrata vidi nov igrač, pa ne prije čitanja 3.12.
- **H16.** Trickster u tabeli paketa ima „Host Ad-Free Games" (domaćin plati, sto je bez reklama). Ponuda se slaže sa ekipom i pozivnicama. Cijene nisu iste (4,99 naspram 2,99 €), pa se poredi i klik × cijena. Na ~100 po ponudi razlika 1,5× se ne može dokazati (treba red veličine 1.000+ po ponudi), pa je prvo čitanje samo trend, a rezultat neodlučen.

## Za sada odbačeno (nema podloge u podacima)

- **Težina botova za početnike:** pobjeda u prvoj završenoj partiji skoro ne mijenja D1 (web 43 % naspram 46 % uz poraz, Android 72 % naspram 67 %).
- **Guranje registracije:** D3 na Androidu 39 % (9/23) sa nalogom, 37 % (34/93) bez naloga.
- **Nove igre prije PMF-a:** interes postoji (Remi 290/1.326, Tablić 211/1.569 tapnulo lažna vrata), ali čeka H1.
