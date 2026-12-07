import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Live reload (`pnpm dev:android`): WebView ucitava `next dev` sa LAN adrese
 * umjesto `out/`-a sa diska. Gated env varijablom, pa izvor configa ostaje
 * isti i za izdanje — nista se ne komentarise i ne vraca rucno.
 *
 * `cleartext` je nuzan jer je dev server na `http://`, a Android od API 28
 * blokira cleartext. Capacitor tu zastavicu upisuje u GENERISANI
 * `capacitor-cordova-android-plugins` manifest (nije u gitu), ne u
 * `app/src/main/AndroidManifest.xml` — pa izdanje ostaje bez nje cim se odradi
 * obican `pnpm cap:sync`.
 */
const liveReloadUrl = process.env.CAP_LIVE_RELOAD_URL;

/**
 * Capacitor (Android). `webDir` je izlaz `pnpm build:mobile` (`output: "export"`).
 *
 * `androidScheme: "https"` NIJE kozmetika: daje WebView-u origin
 * `https://localhost`, tj. siguran kontekst. Bez toga otpadaju
 * `navigator.clipboard` (kopiranje invite linka), Web Crypto i dio Web Audio
 * ponašanja. Taj origin mora biti u `CORS_ORIGIN` na serveru — inače i REST i
 * socket handshake padaju.
 */
const config: CapacitorConfig = {
  appId: "com.kartaonica.zandar",
  appName: "Kartaonica",
  // `build-apk.mjs` builda u jedinstven folder (vidi next.config.ts) da
  // zaobiđe Windows EBUSY na starom zaključanom `out/`; ista varijabla mora
  // ovdje da `cap sync` pokupi pravi izvor.
  webDir: process.env.MOBILE_DIST_DIR || "out",
  ...(liveReloadUrl
    ? { server: { url: liveReloadUrl, cleartext: true } }
    : {}),
  android: {
    // Sadržaj je na disku; tijelo aplikacije crta felt do ivica.
    backgroundColor: "#18181b",
  },
  plugins: {
    SplashScreen: {
      // Boja sukna sa slike (`scripts/build-splash.mjs`), ista u styles.xml.
      backgroundColor: "#011F18",
      // Skida ga `components/AppSplash.tsx` čim je ista slika u WebView-u;
      // ovo je samo osigurač ako JS ne stigne.
      launchShowDuration: 3000,
      launchFadeOutDuration: 250,
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#18181b",
    },
    // Trake u Capacitoru 8 vodi core `SystemBars`, ne `StatusBar` — bez ovog
    // bloka stil ide po temi TELEFONA (svijetla tema = tamne ikone na feltu).
    // `hidden`: puni ekran u cijeloj aplikaciji. Capacitor trake sakrije samo
    // jednom, na startu; ponašanje i ponovno sakrivanje drži `MainActivity`.
    SystemBars: {
      hidden: true,
      style: "DARK",
    },
    // Google prijava (SPEC_IDENTITET tok a/b). Nativni dio samo izabere Google
    // nalog i vrati kredencijal; prijava i povezivanje sa gostom ostaju u JS
    // Firebase SDK-u (`lib/account.ts`), pa je nalog isti na webu i u APK-u.
    FirebaseAuthentication: {
      skipNativeAuth: true,
      providers: ["google.com"],
    },
  },
};

export default config;
