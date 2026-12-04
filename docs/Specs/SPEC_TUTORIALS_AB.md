# Tutorijali igara i eksperiment game-help-v1

Datum: 3.12.2026. Odobrenje: funkcionalni tutorijali kroz malu ⓘ, web i mobilna aplikacija, A/B 50/50, prvo staging.

## Obim i UI

Žandar, Raub, Bela, Poker i Remi: pregled cilja i tri osnovne napomene, četiri interaktivne situacije, objašnjenje svakog izbora, pokušaj ponovo, preskakanje, puna postojeća pravila i ulazak u pravi postojeći tok igre. Tablić nije dostupan i nema izmišljeni tutorijal.

Ikonica 20 px, dodir 44×44 px, gornji desni ugao kartice. Ne mijenja visinu kartice, ponašanje slike, Igraj ili Napravi sto. Nikad se ne otvara sama. Panel se učitava na zahtjev; tastatura ostaje unutar dijaloga, Escape/Android nazad vraća na pregled pa zatvara, × zatvara odmah, fokus se vraća na ⓘ. Nema tajmera ni bodova za probu. Pozivi za pravljenje soba nisu dio tutorijala. Rukom izrađene situacije su nezavisne vježbe, ne puna simulacija partije.

Sadržaj: apps/web/lib/tutorials.ts. Pravila iz postojećih *RulesBody komponenti. Motor ostaje izvor pravila; testovi provjeravaju osnovne primjere kupovine, jačina i bodovanja, Remi kombinacije i otvaranje 54, Poker par.

## Varijante i jedinica dodjele

A/control: postojeća početna bez ⓘ. B/tutorial: ⓘ na svim dostupnim igrama. 50/50 je očekivana raspodjela, ne garantovano isti broj u malom uzorku. SHA-256('game-help-v1:' + Firebase UID): donja polovina prostora je A, gornja B. Isti nalog ima istu varijantu na svim uređajima. Nadogradnja anonimnog naloga zadržava UID. Odjava/prijava na drugi postojeći nalog mijenja identitet i može promijeniti varijantu; to je granica identiteta, ne novo bacanje novčića za isti nalog. Brisanje aplikacijskih podataka gosta može napraviti novi anonimni identitet — isti limit kao postojeća analitika gosta.

Do potvrde identiteta nema dodjele ni exposure događaja. Igraj ostaje dostupan. Nema nasumičnog fallbacka koji bi prebacivao varijantu kada mreža zakaže.

subject u analitici je hash s eksperimentalnim prefiksom; ne šaljemo UID, ime, e-adresu ni izbor koji je korisnik ukucao. Postojeći guest distinct_id ostaje nepromijenjen. Za mjerenje preko uređaja subject povezuje više distinct_id vrijednosti. Ne spajati retroaktivno sve događaje uređaja ako se na njemu mijenja nalog: serverove match događaje pripisati posljednjem tutorial_activity/exposed subjektu tog distinct_id prije vremena događaja. Promjene identiteta evidentirati u pregledu kvaliteta podataka i prikazati analizu osjetljivosti.

## Pokretanje i staging

Staging: uključeno; stvarni identiteti dobijaju A/B. `/?help_test=a` i `/?help_test=b` služe isključivo vizuelnoj QA provjeri. Ne šalju eksperimentalne događaje i ne mijenjaju stvarnu dodjelu. Produkcija ignoriše ovaj parametar.

Produkcijski test je pripremljen, ali nije uključen: zahtijeva NEXT_PUBLIC_TUTORIAL_EXPERIMENT=1 pri web i APK buildu, posebno izdanje i dogovoreni plan uzorka. Nije dovoljno uključiti env na serveru ili objaviti samo web za postojeće APK instalacije. Vraćanje prekidača na 0 uklanja ulaz bez promjene ostatka igre. Ne mijenjati salt/50:50 omjer tokom testa.

Staging ne inicijalizuje PostHog i ne šalje stvarnu analitiku, prema postojećem pravilu projekta. QA može provjeriti događaje testovima/mrežnim presretanjem; staging aktivnosti nisu rezultati eksperimenta. Pregled svakog tutorijala: /dev/tutorial?game=zandar|raub|bela|poker|remi.

## Događaji

Svi nose experiment, arm i subject, uz postojeće platform/app_version/app_env.

- tutorial_exposed: početna je vidljiva i varijanta određena, i za A i za B. played_games_before je broj lokalno ranije pokrenutih igara, nije dokaz da je korisnik nov. Prvo izlaganje po subject je početak kohorte; povratci nisu nove osobe.
- tutorial_activity: vidljiva aplikacijska ruta, povratak iz pozadine ili nova ruta; pokriva i direktan povratak za sto. Jedna sekunda deduplikacije za preklop native/visibility signala. Pravne/dev/admin stranice nisu aktivnost.
- tutorial_action: game, action=opened/started/answer/completed/closed/play/rules; step i correct kada postoje. answer ne nosi tekst odgovora. Preskakanje bilježi closed sa ID-em koraka, zatvaranje pregleda closed/overview.
- match_started i match_ended ostaju serverski izvor stvarnih partija. Klik play iz tutorijala nije odigrana partija. Završetak probe nije match_ended.

## Plan mjerenja prije produkcijskog starta

Jedinica analize: subject, svi izloženi u A/B (intention-to-treat), uključujući one koji nisu otvorili pomoć i one sa nula partija. Primarna metrika D7; D1 i obim/širina igranja sekundarne. Platformu i iskustvo analizirati odvojeno, uz ukupan rezultat.

Za precizno, vremenski nezavisno računanje koristiti proteklo vrijeme od prvog exposure:

1. D1: barem jedna tutorial_activity u intervalu [24h,48h).
2. D7: barem jedna tutorial_activity u [168h,192h). Za zajednički završni izvještaj uključiti samo kohorte stare najmanje 192h; korisnike bez punog prozora ne računati kao nepovratnike.
3. Završene partije po korisniku u [0h,168h): jedinstveni match_id iz match_ended sa end_reason=completed, left!=true i afk!=true. Nula ostaje u nazivniku. Isti meč za istog subjekta brojati jednom. Dodatno prikazati započete partije i medijan završenih; ne miješati ruke i partije.
4. Različite igre u istom prozoru: count distinct game među tim završenim partijama (legacy prazno game=zandar). Prosjek po svim izloženim i udio sa najmanje dvije različite igre.
5. Aktivni retention: dodatna analiza D1/D7 sa barem jednim match_started, odvojeno od samog povratka aplikaciji.

Nove korisnike prepoznati prema pouzdanom first_open/ispravnoj kohorti instalacije, ne prema tome da nisu završili partiju. played_games_before služi samo segmentu iskustva u lokalnoj istoriji; stari događaji bez first_open ostaju unknown. Isključiti interne testere po postojećem filteru. Definisati datum početka, minimalno relevantan efekat, veličinu uzorka i trajanje iz stvarnog baznog D7 prije uključivanja. Ovdje nema izmišljenog uzorka niti tvrdnje da je značajnost već izmjerena.

Dijagnostika: odnos A/B i nedodijeljeni zbog auth problema, otvaranje ⓘ po igri, start/završetak probe, prelaz u stvarnu partiju, odustajanje prije prve partije, vrijeme do prve partije. Sam klik na ⓘ nije uspjeh. Pregledom A/B utvrditi da nema razlike u drugim tokovima; ne unositi druge promjene u test dok traje.

## Ograničenja prve verzije

Dorada Remija 4.12.2026: uvod objašnjava sporiju, taktičku igru. Treća vježba definiše otvaranje i prikazuje obje kombinacije (niz i tri kralja), njihove vrijednosti i zbir 54. Četvrta prikazuje slijed poteza i odluku da se 9 tref sačuva uz 7 i 8, a kraljica srca baci; više ne traži proizvoljno bacanje imenovane karte.

Dorada Žandara 4.12.2026: uklonjena vježba sa jedinim izborom „Kad ne možeš kupiti“. Nakon tri vježbe kupovine slijede prepoznavanje Male (2 tref), Velike (10 karo) i obračun bodova uz pregled četiri kategorije, pravilo izjednačenja i timsko sabiranje. Žandar sada ima šest vježbi; ostale igre četiri.

Dorada 4.12.2026: Raub u prvoj vježbi objašnjava da je kralj drugi po jačini unutar boje; druga prikazuje nosioca, drugog učesnika i korisnikov izbor. Završetak podsjeća na odbrojavanje u pravoj partiji i podešavanje broja igrača/početnog rezultata kroz Profil → Raub. Treća i četvrta vježba ostaju iste. Vlasnik je potvrdio da Raub ostaje pojedinačan; navod o parovima bio je omaška.

Četiri male vježbe nisu kompletan kurs: posebni Raub pozivi/zamjena/refa, Bela zvanja i složeni Poker ulozi ostaju u punim pravilima. Remi primjer koristi standardnih 51; privatni sto može birati druge postavke. Tutorijali ne procjenjuju znanje korisnika i ne tvrde da pogrešna vježba znači lošeg igrača.

