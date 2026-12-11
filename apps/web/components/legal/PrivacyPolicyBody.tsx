import Link from "next/link";

import { LegalSection } from "@/components/legal/LegalPage";
import { identityUi } from "@/lib/features";
import {
  ADDRESS_LINE,
  CONTACT_EMAIL,
  LEGAL_NAME,
  PUBLISHER,
} from "@/lib/contact";

/**
 * Tijelo politike privatnosti — dijele ga `/privatnost` (bosanski URL, vec
 * deployovan i linkovan) i `/privacy` (URL koji ide u Play Console).
 *
 * Jedan izvor, dvije rute: alias preko `redirects()` ne bi radio, jer je
 * `redirects()` no-op u `output: "export"` buildu, pa bi APK dobio mrtav link
 * BEZ greske pri buildu. Klijentski redirect bi Play recenzentu i botovima
 * servirao prazan dokument.
 *
 * NACRT — nije pravni savjet. Sadrzaj opisuje ono sto je procitano IZ KODA
 * (vidi reference u komentarima ispod); ako se kod promijeni, mijenja se i ovo.
 */
// Tekst o nalogu (SPEC_IDENTITET T8) važi tek kad nalog postoji — iza istog
// prekidača kao i sam UI, da politika nikad ne opisuje nešto čega nema.
export const PRIVACY_UPDATED = "11. decembar 2026.";

export function PrivacyPolicyBody() {
  return (
    <>
      <p>
        {PUBLISHER} ({LEGAL_NAME}) upravlja Kartaonicom i igrama na njoj
        (kartaonica.com i Android aplikacija). Ovdje piše koje podatke
        prikupljamo, zašto, kome ih prosljeđujemo i kako tražiš brisanje.
      </p>

      {identityUi ? (
        <LegalSection title="Nalog nije obavezan">
          <p>
            Igrati možeš bez naloga, kao gost. Nalog praviš sam, ako želiš: tada
            rezultati ostaju sačuvani, nadimak je samo tvoj, isti nalog radi na
            svakom uređaju i možeš dodavati prijatelje. Za nalog tražimo e-mail
            adresu i lozinku. Ne naplaćujemo ništa.
          </p>
          <p>
            I bez naloga možeš izabrati nadimak. Tada imaš profil samo na ovom
            uređaju: nadimak, avatar i prijatelje, koje možeš zvati na partiju.
            Ako kasnije napraviš nalog na istom uređaju, profil i prijatelji
            ostaju tvoji.
          </p>
          <p>
            Pravljenjem naloga prihvataš ovu politiku. To ne znači da bez naloga
            ne prikupljamo podatke — spisak je ispod.
          </p>
        </LegalSection>
      ) : (
        <LegalSection title="Igra nema naloge">
          <p>
            Ne postoji registracija ni prijavljivanje na nalog. Za igru ne tražimo
            e-mail adresu, broj telefona ni lozinku, i ne naplaćujemo ništa —
            dovoljan je nadimak koji sam upišeš. E-adresu uzimamo samo ako se sam
            prijaviš za obavještenje o nekoj budućoj igri (vidi ispod).
          </p>
          <p>
            To ne znači da ne prikupljamo podatke. Prikupljamo ih — spisak je
            ispod.
          </p>
        </LegalSection>
      )}

      <LegalSection title="Šta prikupljamo">
        <ul className="space-y-1 list-disc list-inside">
          <li>
            <strong>Nadimak</strong> koji sam upišeš prije igre. Vidljiv je
            ostalim igračima za stolom i zapisuje se u našim serverskim
            zapisnicima. Ne provjeravamo da li je pravo ime i savjetujemo da to
            i ne bude.
          </li>
          <li>
            <strong>Nasumični identifikator uređaja</strong> (&bdquo;ID
            uređaja&ldquo;). Generiše ga tvoj uređaj pri prvom otvaranju, nije
            izveden iz tvog imena, e-maila ni hardvera, i služi da te vratimo za
            tvoj sto poslije prekida veze. Isti broj je oznaka pod kojom se vode
            podaci u analitici.
          </li>
          {identityUi ? (
            <>
              <li>
                <strong>Identifikator prijave</strong> — svaki uređaj, i bez
                naloga, dobija nasumičan identifikator kod Google Firebase
                Authentication (&bdquo;gost&ldquo;). Pod njim brojimo završene
                partije, da bi prešle na nalog ako ga napraviš.
              </li>
              <li>
                <strong>Podaci naloga</strong> — samo ako napraviš nalog:
                e-mail adresa, lozinka (čuva je Google Firebase Authentication u
                zaštićenom obliku; mi je ne vidimo), da li je e-mail potvrđen,
                nadimak, izabrani avatar, broj završenih partija i vrijeme
                posljednje promjene nadimka. Nadimak, avatar i broj partija vide
                drugi igrači; e-mail i način prijave ne vidi niko drugi.
              </li>
              <li>
                <strong>Profil bez naloga</strong> — samo ako kao gost izabereš
                nadimak: nadimak, avatar (ako ga ne izabereš, dodijelimo ga
                nasumično), broj završenih partija i vrijeme posljednje promjene
                nadimka. Nadimak i avatar vide drugi igrači. Nema e-maila ni
                lozinke; profil je vezan za identifikator prijave na ovom
                uređaju.
              </li>
              <li>
                <strong>Prijatelji</strong> — uz nalog ili profil bez naloga:
                tvoji prijatelji, poslati i primljeni zahtjevi (uz to odakle su
                poslati, npr. sa kraja partije, i koja igra), pozivi na partiju,
                igrači koje si blokirao i prijave koje si poslao. Za listu
                &bdquo;Nedavno za stolom&ldquo; pamtimo do 12 igrača sa profilom
                sa kojima si završio partiju, igru i vrijeme.
              </li>
              <li>
                <strong>Statistika po igri</strong> — za svaku partiju odigranu
                sa gostom ili nalogom: ishod (pobjeda, poraz ili napuštena
                partija), mjesto, broj igrača i trajanje, i iz toga zbir po
                igri (pobjede, porazi, niz pobjeda, koliko partija završavaš).
                Statistiku vidiš ti na svom profilu. Ako imaš nalog, vide je i
                tvoji prijatelji i igrači koji sjede sa tobom za privatnim
                stolom; to možeš isključiti u Postavkama → Privatnost. Briše se
                sa nalogom.
              </li>
            </>
          ) : null}
          <li>
            <strong>Tok partije</strong> — odigrani potezi, rezultat, sjedište,
            tim i trajanje. Bez ovoga igra ne bi mogla da radi.
          </li>
          <li>
            <strong>Reakcije</strong> — emoji sa unaprijed zadatog spiska.
            Aplikacija nema pisani razgovor (chat), pa slobodnog teksta između
            igrača nema.
          </li>
          <li>
            <strong>E-adresa za obavještenje o budućoj igri</strong> — samo ako
            je sam upišeš na stranici igre koja još nije dostupna (npr. Poker) i
            označiš saglasnost. Uz adresu čuvamo koju igru si izabrao, vrijeme
            prijave i koji tekst saglasnosti si prihvatio. Adresu ne šaljemo u
            statistiku korišćenja i ne koristimo je ni za šta osim tog
            obavještenja.
          </li>
          <li>
            <strong>E-adresa za obavještenje o iOS aplikaciji</strong> — samo na
            webu i samo ako je sam upišeš. Uz adresu čuvamo vrijeme, da li si je
            ostavio pri dolasku ili na kraju partije, i koji tekst saglasnosti si
            prihvatio. Šaljemo jedan mejl, kad aplikacija izađe; adresu ne šaljemo
            u statistiku korišćenja i ne koristimo je ni za šta drugo.
          </li>
          <li>
            <strong>Utisak koji nam pošalješ</strong> — samo ako sam pošalješ
            poruku kroz &bdquo;Pošalji utisak&ldquo;: vrsta (greška, prijedlog,
            pohvala), tekst, slike koje sam priložiš i e-adresa za odgovor ako je
            upišeš. Uz to idu verzija aplikacije, podaci o uređaju i pregledaču
            (uključujući model telefona) i, ako imaš nalog, tvoj nadimak i
            identifikator naloga. Kad grešku prijaviš iz partije, uz poruku
            ide i stanje te partije: tvoje karte u ruci, karte koje su već
            odigrane, zvanja, čiji je potez, veličina ekrana i tvojih zadnjih
            dvadesetak dodira na stolu. Karte drugih igrača ne šaljemo. Tekst i
            adresu ne šaljemo u statistiku korišćenja.
          </li>
          <li>
            <strong>Podaci za obavještenja</strong> — samo u Android aplikaciji
            i samo ako ih uključiš. Čuvamo registracioni token koji telefonu
            dodijeli Google (Firebase Cloud Messaging), vremensku zonu uređaja,
            vrijeme posljednjeg otvaranja aplikacije, da li su obavještenja o
            stolu uključena i ID uređaja, da bismo zapis mogli obrisati na
            zahtjev. Token ne otkriva ko si — služi samo da poruka stigne na
            taj telefon.
          </li>
          <li>
            <strong>Podaci za mjerenje reklama</strong> — samo u Android
            aplikaciji i samo ako to dozvoliš. Meta dobija podatak da je
            aplikacija instalirana i otvorena i koliko je dugo bila otvorena,
            reklamni identifikator telefona, nasumičan identifikator instalacije
            koji pravi Metin SDK, podatke o uređaju (model, jezik, vremenska zona,
            mobilni operater, veličina ekrana), verziju aplikacije i IP adresu.
            Ne šaljemo joj nadimak, e-mail, ID uređaja ni bilo šta o tvojim
            partijama.
          </li>
          <li>
            <strong>Tehnički podaci</strong> koje šalje svaki uređaj: IP adresa,
            tip uređaja i pregledača, verzija aplikacije. IP adresa se pojavljuje
            u zapisnicima našeg servera i kod servisa navedenih ispod.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Zašto to radimo">
        <ul className="space-y-1 list-disc list-inside">
          <li>
            <strong>Da igra radi</strong> — spajanje igrača za sto, provjera
            poteza, vraćanje u partiju poslije prekida veze.
          </li>
          <li>
            <strong>Da popravimo greške</strong> — kad aplikacija pukne,
            dobijemo izvještaj sa podacima o tome šta se desilo.
          </li>
          <li>
            <strong>Da ti javimo za igru koju si izabrao</strong> — i da po broju
            prijava odlučimo koju igru pravimo sljedeću. Ovo radimo samo uz
            saglasnost koju daješ u formi.
          </li>
          <li>
            <strong>Da razumijemo kako se igra koristi</strong> — koliko partija
            se odigra, gdje ljudi odustaju, koliko se čeka na sto.
          </li>
          <li>
            <strong>Da znamo koje reklame dovode nove igrače</strong> — igru
            reklamiramo na Metinim mrežama (Facebook, Instagram). Ovo radimo samo
            uz tvoju saglasnost u aplikaciji.
          </li>
        </ul>
        <p>
          Ne prodajemo podatke. Oglašivačima podaci idu u dva slučaja: Meti, za
          mjerenje naših reklama, ako to dozvoliš, i Googleu, koji prikazuje
          oglase u Android aplikaciji (vidi „Google oglasi u Android
          aplikaciji”). Igra radi isto i ako ne dozvoliš. Aplikacija
          <strong> nema</strong> kupovine u aplikaciji.
        </p>
      </LegalSection>

      <LegalSection title="Kome se podaci prosljeđuju">
        <p>
          Koristimo sljedeće vanjske servise. Svaki od njih obrađuje podatke na
          svojim serverima:
        </p>
        <ul className="space-y-1 list-disc list-inside">
          <li>
            <strong>Railway</strong> (Sjedinjene Američke Države) — serveri same
            igre. Tu se vode partije, privremeno se čuvaju sobe i čuvaju se
            prijave za obavještenje o budućim igrama i utisci koje pošalješ.
          </li>
          <li>
            <strong>Resend</strong> (Sjedinjene Američke Države) — dostava
            utiska koji pošalješ, kao e-mail našem timu: tekst, slike, e-adresa
            za odgovor, podaci o uređaju i, za prijavu iz partije, stanje
            partije navedeno gore.
          </li>
          <li>
            <strong>PostHog</strong> (Evropska unija) — statistika korišćenja,
            vezana za ID uređaja. Osim događaja koje sami šaljemo, PostHog
            automatski bilježi otvaranja ekrana i dodire po elementima, adresu sa
            koje si došao na sajt, IP adresu i približnu lokaciju izvedenu iz
            nje. <strong>Uključeno je i snimanje sesija</strong> — to znači da se
            snima kako se krećeš kroz aplikaciju, uključujući dodire i unos.
            Nadimak koji upišeš može se naći u takvom snimku.
          </li>
          <li>
            <strong>Sentry</strong> (Evropska unija, Njemačka) — izvještaji o
            greškama i mjerenje performansi za web verziju. Izvještaj sadrži IP
            adresu, podatke o uređaju i pregledaču, adrese stranica i zahtjeva, a
            na serverskoj strani i zaglavlja zahtjeva.
          </li>
          {identityUi ? (
            <>
              <li>
                <strong>Google Firebase Authentication</strong> (Sjedinjene
                Američke Države) — prijava gosta i naloga: e-mail, lozinka i
                identifikator naloga.
              </li>
              <li>
                <strong>Google Cloud Firestore</strong> (Evropska unija) — čuvanje
                profila: nadimak, avatar, broj završenih partija, prijatelji i
                zahtjevi za prijateljstvo, igrači koje si blokirao i prijave
                igrača koje si poslao.
              </li>
            </>
          ) : null}
          <li>
            <strong>Google Firebase Cloud Messaging</strong> (Sjedinjene
            Američke Države) — isporuka obavještenja na Android telefon, samo
            ako si ih uključio. Google dobija token uređaja i tekst
            obavještenja, na primjer nadimak igrača koji traži mjesto za tvojim
            stolom.
          </li>
          <li>
            <strong>Meta Platforms</strong> (Irska; podaci se mogu prenositi u
            Sjedinjene Američke Države) — mjerenje reklama, samo u Android
            aplikaciji i samo ako to dozvoliš. Meta podatke koristi i prema
            svojim pravilima privatnosti.
          </li>
          <li>
            <strong>Google AdMob</strong> (Irska i Sjedinjene Američke Države) —
            prikaz oglasa, samo u Android aplikaciji. Google dobija reklamni
            identifikator uređaja, IP adresu, model uređaja i podatke o prikazu i
            dodiru oglasa. Ne dobija tvoj e-mail ni nadimak. Detalji su u
            odjeljku „Google oglasi u Android aplikaciji”.
          </li>
          <li>
            <strong>Google Analytics for Firebase</strong> (Sjedinjene Američke
            Države) — zbirna statistika korišćenja, samo u Android aplikaciji.
            Automatski bilježi instalacije i otvaranja aplikacije, trajanje
            korišćenja, model uređaja, verziju sistema i aplikacije, zemlju i
            približnu lokaciju izvedenu iz IP adrese, vezano za nasumičan
            identifikator instalacije. Ne dobija tvoj e-mail, nadimak, ID uređaja
            ni reklamni identifikator.
          </li>
          <li>
            <strong>Google Analytics</strong> (Sjedinjene Američke Države) —
            zbirna statistika posjeta, samo u web verziji. Bilježi učitanu
            stranicu (bez oznake sobe), odakle si došao, pregledač, uređaj, zemlju
            i približnu lokaciju izvedenu iz IP adrese. Ne dobija tvoj e-mail,
            nadimak ni ID uređaja i ne koristimo ga za oglašavanje. U Evropskom
            ekonomskom prostoru, Ujedinjenom Kraljevstvu i Švajcarskoj ne upisuje
            kolačiće i ne čuva identifikator na tvom uređaju.
          </li>
        </ul>
        <p>
          Web verziju hostuje <strong>Vercel</strong>. Pisma koja nam pošalješ
          stižu na e-mail adresu navedenu na dnu ove stranice.
        </p>
      </LegalSection>

      <LegalSection title="Google oglasi na webu">
        <p>
          Na web verziji (kartaonica.com) pripremamo prikaz Google oglasa
          (Google AdSense). Oglasi u Android aplikaciji su opisani u
          sljedećem odjeljku. Dok oglase na webu ne uključimo,
          ništa od ovoga se ne dešava. Kad ih uključimo:
        </p>
        <ul className="space-y-1 list-disc list-inside">
          <li>
            Treće strane, uključujući Google, koriste kolačiće da prikažu oglase
            na osnovu tvojih ranijih posjeta ovom i drugim sajtovima.
          </li>
          <li>
            Kolačići za oglašavanje omogućavaju Googleu i njegovim partnerima da
            ti prikažu oglase na osnovu posjeta ovom i drugim sajtovima.
          </li>
          <li>
            Personalizovane oglase možeš isključiti u{" "}
            <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener" className="underline text-accent">
              Google podešavanjima oglasa
            </a>
            , a oglase drugih dobavljača na{" "}
            <a href="https://www.aboutads.info" target="_blank" rel="noopener" className="underline text-accent">
              aboutads.info
            </a>
            .
          </li>
          <li>
            U Evropskom ekonomskom prostoru, Ujedinjenom Kraljevstvu i Švajcarskoj
            personalizovane oglase prikazujemo samo uz tvoju saglasnost.
          </li>
        </ul>
        <p>
          Kako Google koristi podatke sa sajtova koji prikazuju njegove oglase
          piše na{" "}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener" className="underline text-accent">
            Google stranici o partnerskim sajtovima
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Google oglasi u Android aplikaciji">
        <p>
          Android aplikacija prikazuje oglase preko usluge <strong>Google
          AdMob</strong>: traku na početnom ekranu i, ponekad, oglas preko cijelog
          ekrana prije nove partije. Oglasa nikad nema za vrijeme partije.
        </p>
        <ul className="space-y-1 list-disc list-inside">
          <li>
            Google za prikaz oglasa koristi reklamni identifikator uređaja (Android
            Advertising ID), IP adresu i podatke o uređaju, i bilježi koji je
            oglas prikazan i da li si ga dodirnuo.
          </li>
          <li>
            U Evropskom ekonomskom prostoru, Ujedinjenom Kraljevstvu i Švajcarskoj
            aplikacija prije prvog oglasa pita za saglasnost (Googleov obrazac).
            Ako je ne daš, oglasi su i dalje mogući, ali bez personalizacije.
            Izbor mijenjaš u aplikaciji: Profil → „Privatnost oglasa”.
          </li>
          <li>
            Personalizovane oglase možeš isključiti i za cijeli telefon:
            Podešavanja → Google → Oglasi (ili Privatnost → Oglasi), gdje možeš
            i obrisati reklamni identifikator.
          </li>
          <li>
            Da bismo znali da li oglasi smetaju igri, u našoj analitici (PostHog)
            bilježimo prikaz, dodir i Googleovu procjenu zarade od oglasa, vezano
            za ID uređaja. Reklamni identifikator ne šaljemo u svoju analitiku.
          </li>
        </ul>
        <p>
          Kako Google koristi te podatke piše na{" "}
          <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener" className="underline text-accent">
            Google stranici o partnerskim aplikacijama i sajtovima
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Koliko dugo čuvamo">
        <ul className="space-y-1 list-disc list-inside">
          <li>
            <strong>Sobe i partije na našem serveru</strong> brišu se
            automatski: soba u kojoj je partija završena nestaje{" "}
            <strong>sat vremena</strong> poslije kraja, a soba bez ikakve
            aktivnosti <strong>12 sati</strong> poslije posljednjeg poteza.
            Provjera ide svakih deset minuta. Poslije toga zapis o partiji,
            zajedno sa nadimcima, više ne postoji kod nas.
          </li>
          {identityUi ? (
            <li>
              <strong>Nalog i profil</strong> čuvamo dok ih ne obrišeš (u
              aplikaciji: Profil → Obriši nalog), a brisanje je odmah. Nadimak
              obrisanog naloga ostaje rezervisan još <strong>30 dana</strong>, da
              ga niko ne bi preuzeo i predstavljao se kao ti — sam nadimak, bez
              ičega drugog. Gostujući identifikator i njegove partije brišemo
              čim se na tom uređaju prijaviš na drugi, postojeći nalog; prije
              toga prijatelji i zahtjevi gosta prelaze na taj nalog, a nadimak
              gosta se oslobađa.
            </li>
          ) : null}
          {identityUi ? (
            <li>
              <strong>Profil bez naloga</strong> čuvamo dok ga ne obrišeš (u
              aplikaciji: Profil → Obriši profil), a brisanje je odmah: nadimak,
              avatar, prijatelji, zahtjevi i pozivi. Nadimak ostaje rezervisan
              još <strong>30 dana</strong>. Igrači sa liste &bdquo;Nedavno za
              stolom&ldquo; brišu se poslije <strong>14 dana</strong>.
            </li>
          ) : null}
          <li>
            <strong>Prijave za obavještenje</strong> brišemo kad pošaljemo
            obavještenje o toj igri, odnosno iOS aplikaciji, ili odlučimo da je ne
            pravimo — a najkasnije{" "}
            <strong>24 mjeseca</strong> od prijave. Ranije na zahtjev, vidi ispod.
          </li>
          <li>
            <strong>Utiske</strong> na našem serveru brišemo automatski{" "}
            <strong>12 mjeseci</strong> poslije slanja. Kopija koja stigne
            e-poštom ostaje u našem sandučetu dok je ne obrišemo; na zahtjev je
            brišemo ranije, vidi ispod.
          </li>
          <li>
            <strong>Podaci u PostHogu i Sentryju</strong> ostaju onoliko koliko
            traje rok čuvanja podešen kod tih servisa. Na zahtjev ih brišemo
            ranije — vidi ispod.
          </li>
          <li>
            <strong>Podaci u Google Analyticsu</strong> ostaju onoliko koliko
            traje rok čuvanja podešen kod tog servisa. Nisu vezani za tvoj nalog
            ni ID uređaja, pa ih ne možemo pronaći po tvom zahtjevu; identifikator
            instalacije nestaje brisanjem podataka aplikacije ili deinstalacijom,
            a kolačić na webu brisanjem podataka sajta u pregledaču.
          </li>
          <li>
            <strong>Zapisnici servera</strong> (uključujući IP adrese) čuvaju se
            onoliko koliko ih Railway drži u svom sistemu zapisnika.
          </li>
          <li>
            <strong>Podaci za obavještenja</strong> brišu se automatski kad
            Google javi da aplikacija više nije instalirana, a najkasnije{" "}
            <strong>60 dana</strong> poslije posljednjeg otvaranja aplikacije.
          </li>
          <li>
            <strong>Podatke za mjerenje reklama</strong> čuva Meta, prema svojim
            pravilima. Kad povučeš saglasnost, aplikacija se ponovo pokrene i Metin
            SDK više ne radi. Već poslani podaci se time ne brišu. Događaji koji
            su ranije ostali neposlani (npr. bez mreže) ostaju na telefonu i
            šalju se samo ako kasnije ponovo dozvoliš mjerenje.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Šta stoji na tvom uređaju">
        <p>
          U lokalnom skladištu pregledača, odnosno aplikacije, čuvamo ovo: ID
          uređaja (<code>kartaonica_guest_id</code>), tvoj nadimak
          (<code>zandar_name</code>), pristup sobama u kojima igraš
          (<code>zandar:session:*</code>, <code>zandar:join:*</code>) i
          podešavanja zvuka i vibracije (<code>zandar:sound</code>,
          <code> zandar:haptics</code>), a u Android aplikaciji i oznaku
          uređaja za obavještenja sa njihovim podešavanjima
          (<code>zandar:pushId</code>, <code>zandar:push:*</code>).
        </p>
        <p>
          Pored toga, <strong>PostHog upisuje svoj kolačić i svoj zapis</strong>{" "}
          u lokalno skladište (imena počinju sa <code>ph_</code>), sa rokom od
          godinu dana. Na webu, van Evropskog ekonomskog prostora, Ujedinjenog
          Kraljevstva i Švajcarske, <strong>Google Analytics</strong> upisuje
          svoje kolačiće (imena počinju sa <code>_ga</code>), sa rokom do dvije
          godine. Osim tih kolačića, sami ne postavljamo kolačiće, a kolačića za
          oglašavanje nema dok ne uključimo Google oglase na webu (vidi gore). U Android aplikaciji Google Analytics na
          uređaju čuva i svoj identifikator instalacije.
        </p>
        <p>
          Android aplikacija čuva i tvoj izbor o mjerenju reklama, a ako ga
          dozvoliš, i Metin SDK na telefonu drži svoje podešavanja i događaje
          koji još nisu poslani. Googleov SDK za oglase na telefonu čuva tvoj
          izbor o saglasnosti (zapisi koji počinju sa <code>IABTCF_</code>) i
          svoje podatke za prikaz oglasa.
        </p>
        <p>
          Sve to obrišeš brisanjem podataka aplikacije, odnosno podataka sajta u
          pregledaču. Time gubiš i pristup partijama koje su u toku.
        </p>
      </LegalSection>

      <LegalSection title="Razlike između web i Android verzije">
        <ul className="space-y-1 list-disc list-inside">
          <li>
            <strong>Android aplikacija</strong> traži četiri dozvole: pristup
            internetu, vibraciju, obavještenja i reklamni identifikator. Za
            obavještenja te Android 13 i noviji pita izričito — i to tek kad u
            aplikaciji dodirneš &bdquo;Uključi obavještenja&ldquo;. Reklamni
            identifikator se čita samo ako dozvoliš mjerenje reklama, a možeš ga
            promijeniti ili obrisati u podešavanjima telefona. Nema pristup
            lokaciji, kameri, mikrofonu, kontaktima, fotografijama ni datotekama.
            Sliku za utisak biraš sam u sistemskom biraču, i aplikacija dobija
            samo tu sliku.
          </li>
          <li>
            <strong>Android rezervne kopije.</strong> Aplikacija dozvoljava
            sistemsku rezervnu kopiju, pa Android može kopirati podatke
            aplikacije — uključujući ID uređaja i nadimak — na tvoj Google Drive.
            Tu kopiju drži Google prema svojim pravilima, a možeš je isključiti u
            podešavanjima telefona.
          </li>
          <li>
            <strong>Sentry</strong> je uključen u web verziji. Aplikacija
            instalirana sa Play prodavnice koristi isti web sadržaj, pa se to
            odnosi i na nju.
          </li>
          <li>
            Web verzija se otvara u pregledaču, pa se na nju primjenjuju i
            postavke kolačića i praćenja koje si podesio u samom pregledaču.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Djeca">
        <p>
          Igra nije namijenjena djeci mlađoj od 13 godina i ne prikupljamo
          svjesno njihove podatke. Ako smatraš da nam je dijete poslalo podatke,
          javi se na adresu ispod i obrisaćemo ih.
        </p>
      </LegalSection>

      <LegalSection title="Tvoja prava i brisanje">
        <p>
          Saglasnost za mjerenje reklama povlačiš u aplikaciji:{" "}
          <strong>Profil → Postavke → Mjerenje reklama</strong>. Već poslane
          podatke čuva Meta, pa se za njih obraćaš Meti.
        </p>
        <p>
          Prijavu za obavještenje možeš povući u bilo kom trenutku: piši na
          adresu ispod i navedi e-adresu koju si ostavio. Brišemo je za sve
          igre za koje si se prijavio.
        </p>
        <p>
          Utisak koji si poslao brišemo na zahtjev: piši na adresu ispod i
          navedi približno vrijeme slanja ili e-adresu koju si upisao.
        </p>
        {identityUi ? (
          <p>
            Nalog brišeš sam, u aplikaciji: <strong>Profil → Obriši nalog</strong>
            . Poslije ponovne prijave nalog i svi rezultati se brišu odmah.
            Profil bez naloga brišeš isto sam, odmah:{" "}
            <strong>Profil → Obriši profil</strong>.
          </p>
        ) : null}
        <p>
          Možeš tražiti uvid u podatke koje vodimo pod tvojim ID-om uređaja,
          njihov ispravak ili brisanje. Kako se to radi i šta tačno brišemo piše
          na stranici{" "}
          <Link href="/delete-account" className="underline text-accent">
            Brisanje podataka
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Izmjene">
        <p>
          Ovu politiku možemo izmijeniti; datum posljednje izmjene stoji na vrhu
          stranice. Bitne izmjene najavićemo u samoj aplikaciji.
        </p>
      </LegalSection>

      <LegalSection title="Kontakt">
        <p>
          Za pitanja o privatnosti i za zahtjeve za brisanje piši na{" "}
          <strong>{CONTACT_EMAIL}</strong>.
        </p>
        <p>
          {LEGAL_NAME}
          <br />
          {ADDRESS_LINE}
        </p>
      </LegalSection>
    </>
  );
}
