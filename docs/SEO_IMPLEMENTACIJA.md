# SEO — implementacija i objava

Datum: 6. decembar 2026.

## Isporučeno u kodu

- `/igre`: pregled dostupnih igara i zasebne najave.
- `/igre/{zandar,raub,bela,poker}`: javne stranice sa sadržajem, snimkom stvarnog interfejsa i pozivima na igranje.
- `/igre/{zandar,raub,bela,poker}/pravila`: zajednički sadržaj s prozorom pravila u igri, renderovan u početnom HTML-u. Raub, Žandar i Bela imaju dodatne primjere.
- `/igre/zandar/bodovanje` i `/igre/bela/sa-prijateljima`: detaljni vodiči.
- Status igre dolazi iz postojećeg `GAMES` registra i release flagova. Isključena igra ostaje najava; njeni vodiči imaju `noindex`, nemaju CTA za igranje i ne ulaze u sitemap.
- Canonical, naslovi, opisi i Open Graph po stranici; canonical početne ne nasljeđuju druge rute.
- `sitemap.xml` sadrži javne kanonske stranice samo u produkcijskom web buildu. Nema soba, naloga, najava ni proizvoljnog osvježavanja `lastmod`.
- `robots.txt` dozvoljava čitanje stranica, uključujući `noindex`. Sobe, matchmaking, nalozi, profil, postavke, privatni tokovi i admin imaju `noindex`. Staging, preview i native build takođe imaju `noindex`.
- Dugme Igraj koristi postojeći `/?igra=…&kreni=1` tok uz `vodic=1` za podrazumijevane web postavke: izbor igre, aktivni sto, Bela beta i nadimak ostaju pod kontrolom postojećeg početnog ekrana. Link za privatni sto unaprijed bira igru.
- Poker dobija ispravnu stranicu jer je implementirana igra; ovo nije proširenje sadržajne strategije na generički upit „poker online”.

## Mjerenje

Događaji prolaze kroz postojeći produkcijski gate u `track()`:

| Događaj | Polja | Svrha |
| --- | --- | --- |
| `seo_page_viewed` | `game`, `path`, `is_entry`, `entry_source`, `navigation_type` | Prikaz vodiča; `is_entry=true` samo kad je to prva stranica dokumenta **i** posjetilac nije došao sa naših stranica (od 9.12.2026; ranije je i novi tab ili osvježavanje sa kartaonica.com bio „ulaz" sa `entry_source=internal`). `navigation_type`: `navigate`, `reload`, `back_forward`, `prerender`, `unknown` za prvu stranicu, `client` za prelaz unutar aplikacije |
| `seo_cta_clicked` | `game`, `path`, `action=quick_play/private_room` | Klik na igranje ili privatni sto |

Izvor `organic_search` je procjena iz prepoznatog referrer hosta. UTM i poznati oglasni identifikatori imaju prednost i daju `campaign`. Bez referrera koristi se `direct_or_unknown`, nikad automatski organski promet. Ne šaljemo upit pretrage, pun referrer niti sadržaj URL parametara. Lista pretraživačkih domena je ograničena; drugi izvori ostaju `referral`.

U PostHogu napraviti lijevak jedinstvenih osoba: `seo_page_viewed` (is_entry=true, entry_source=organic_search) → `seo_cta_clicked` → `play_requested` → serverski `match_started` → `match_ended` (završene partije). Prozor konverzije: 30 minuta, ista igra; ulaznu stranicu uzeti s prvog koraka. Serverski događaji ne nasljeđuju klijentska SEO polja: povezivanje je kroz postojeći identitet, ne pretpostavljenu kopiju svojstava. Prije zaključivanja provjeriti spajanje guest/nalog identiteta i duplikate. Saobraćaj ove kohorte ne poistovjećivati s novim igračima: za nove izdvojiti osobe kojima je to prvi dolazak prema postojećoj definiciji PMF izvještaja.

Sedmično pratiti nebrendirane GSC klikove/impresije, aktivaciju po igri/stranici, završavanje i D7 povratak. Search Console i PostHog porediti agregatno; nema povezivanja pojedinačnog Google upita s osobom. Postojeći `first_open` ostaje nepromijenjen.

## Nakon objave

Ovi koraci zahtijevaju produkcijsko izdanje i pristup Search Consoleu; lokalne provjere nisu dokaz objave ili indeksiranja.

1. Potvrditi `NEXT_PUBLIC_APP_ENV=production`, odgovarajuće release flagove, produkcijsku domenu i odsustvo preview zaštite na produkciji. Uskladiti server i web dostupnost igara.
2. Provjeriti produkcijske odgovore, canonical i robots oznake za početnu, igre, pravila, najavu i sobu; nepoznat slug mora biti 404. Provjeriti HTTPS i jedinstvenu www/non-www domenu na hostingu.
3. Potvrditi vlasništvo nad GSC Domain propertyjem i prijaviti `https://kartaonica.com/sitemap.xml`. URL Inspection za šest prioritetnih stranica; zatim zatražiti indeksiranje.
4. Izvesti početna tri mjeseca GSC podataka po upitu, stranici, državi i uređaju; posebno brendirane/nebrendirane upite. Tek tada potvrditi prioritet Rauba, Žandara i Bele, bez izmišljanja obima pretrage.
5. Provjeriti stvarni tok igranja na produkciji i događaje u PostHogu. Napraviti lijevak naveden gore. Provjeriti prikaz i učitavanje na telefonu; prikupiti terenske Core Web Vitals podatke kad ih bude dovoljno.
6. Nakon šest sedmica pregledati prve rezultate; nakon 8–12 sedmica odlučiti koje teme širiti. Nema obećanja o rangiranju niti pretpostavke da sitemap garantuje indeksiranje.

Referentna dokumentacija: [Google SEO](https://developers.google.com/search/docs/fundamentals/seo-starter-guide), [noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing), [sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview).

## Lokalna provjera implementacije

- `pnpm --filter web test`: 401/401 testova. Novi testovi pokrivaju release flagove, sitemap, canonical, pravila indeksiranja, atribuciju i primjere bodovanja provjerene stvarnim motorom igara.
- `pnpm typecheck`: prolaze svi paketi; ESLint prolazi za izmijenjeni SEO kod i povezane komponente.
- Web produkcijski build i mobilni statički export prolaze uz `next build --webpack`. Web se provjerava s produkcijskim APP_ENV i uključenim Raub/Bela/Poker flagovima; mobilni export s `BUILD_TARGET=mobile` i `NEXT_PUBLIC_PLATFORM=native` u zasebnom `out-seo-final` direktoriju. Ovo nije APK/AAB build niti test fizičkog Android uređaja.
- Na ovom Windows okruženju Turbopack je imao problem s postojećim junction direktorijem. Build provjera koristi webpack; za Google fontove Node koristi Windows CA store (`NODE_OPTIONS=--use-system-ca`). Projektne TLS postavke nisu mijenjane.
- Lokalni produkcijski HTTP/HTML pregled: 11 javnih stranica bez JavaScripta, jedinstveni canonicali, sadržaj, jedna H1 oznaka, sitemap bez privatnih ruta i najava, `noindex` na privatnim ekranima i 404 za nepoznatu igru.
- Pregled na 320, 390 i 1440 px: bez horizontalnog prelijevanja, neispravnih slika i izuzetaka stranice. Slike su komprimovani snimci postojećih interfejsa, ukupno oko 140 KB za pet WebP datoteka.
- Presretnuti zahtjevi u pregledaču potvrđuju ispravnu igru za Raub, Žandar i Belu, zadržavanje Rauba nakon unosa nadimka i izbor privatne Bele s ciljevima 501/701/1001. Testovi ne stvaraju stvarne partije.
- Automatski ulazak iz vodiča čeka prvu provjeru aktivnog stola (zahtjev ima vremensko ograničenje). Ako partija traje, otvara se postojeći dijalog za povratak/napuštanje umjesto automatskog pravljenja nove partije.
- Dokazi lokalne provjere su u `output/seo/` (snimci i `web-tests.log`). Produkcija i Search Console nisu promijenjeni.

## Prilagođavanje aktuelnoj produkciji

Izdanje je izdvojeno iz produkcijske grane `cd42feb`, jer radni checkout za prvobitni SEO nije sadržavao kasnije izmjene. Sačuvani su novi početni ekran, tutorijali, lokalni fontovi, Next 16.4.6, Remi i postojeći tekstovi pravila. Postojeći `/pravila/{raub,zandar,bela,poker}` ostaju kanonski URL-ovi, uz proširene vodiče; alternativni `/igre/.../pravila` upućuju canonical oznakom na njih. Remi ima vlastitu stranicu i pravila, dostupne za indeksiranje samo kad je njegov postojeći release flag uključen.

SEO događaji su tipizirani lokalno u web paketu (`lib/seoEvents.ts`), bez izmjene zajedničkih paketa. Izdanje mijenja samo `apps/web` i ovu dokumentaciju: prema `railway.json` ne pokreće serverski deploy. Nema izmjena Android/iOS datoteka, builda APK/AAB-a ni objave mobilne aplikacije.

Završna provjera ovog izdanja: 483/483 web testova, web typecheck, ESLint i produkcijski webpack build prolaze. Provjereno je 17 javnih URL-ova bez JavaScripta, postojeći kanonski URL-ovi pravila, sitemap, privatne noindex stranice i 404. Browser provjera prolazi na 320, 390 i 1440 px; presretnuti zahtjevi potvrđuju pravilan izbor Rauba, Žandara, Bele i privatnog stola. Ova objava ne uključuje mobilni build. Ranije navedena provjera mobilnog exporta pripada prvobitnoj implementaciji, ne ovom izdanju.

## Talasi dubine (od 9.12.2026)

Plan: svaka igra dobija glavnu stranicu od ~1000 riječi i podstranice za konkretne pretrage, uz snimke iz pravog motora. Objava ide igru po igru: Raub, pa Remi, Bela i Žandar. Svaka brojka sa stranice ima test u `lib/seo.test.ts` protiv game-core.

- **Registar:** `GUIDE_PAGES` u `lib/seo.ts` (sitemap, blok „Vodiči za …" i testovi), `rulesPath()` (Remi ostaje na `/igre/remi/pravila`).
- **JSON-LD:** `BreadcrumbList` na svim vodičima, `VideoGame` na glavnoj stranici igre (`components/seo/JsonLd.tsx`). Bez FAQPage.
- **Snimke:** `apps/web/scripts/capture-guide-shots.mjs` (uz `next dev -p 3217`) snima `/dev/<igra>?s=…` u `public/games/<igra>/*.webp` i sliku za dijeljenje `og.jpg`. `--try <folder> <url…>` služi za probne snimke.
- **Talas 1 — Raub:** `/igre/raub` (sadržaj `components/seo/guides/RaubGuide.tsx`), nova `/igre/raub/bodovanje`, snimke na `/pravila/raub`.
- **Talas 2 — Remi:** `/igre/remi` (sadržaj `components/seo/guides/RemiGuide.tsx`), nove `/igre/remi/otvaranje-51`, `/igre/remi/dzoker` i `/igre/remi/bodovanje`; `/igre/remi/pravila` dobija česta pitanja (`RULES_COPY.remi`) i snimku. Razlike u pravilima su samo iz tabele „Izvori" u `docs/remi-spec.md`.
- **Talas 3 — Bela:** `/igre/bela` (sadržaj `components/seo/guides/BelaGuide.tsx`), nove `/igre/bela/zvanja` i `/igre/bela/bodovanje`; „belot" u naslovima i opisima (`GameGuideInfo.titleName`), snimke na `/pravila/bela`. Razlike u pravilima su samo alternative iz tabele „Pravila za potvrdu" u `docs/bela-spec.md`.
