import type { CSSProperties } from "react";
import localFont from "next/font/local";

/*
 * Fontovi iz repoa, ne `next/font/google`: taj ih preuzima u toku builda, pa je
 * produkcijski Vercel build pao 29.11.2026 (changelog 245). Fajlovi su bajt-isti
 * kao oni koje je Google do tada davao; licence (OFL) su u `fonts/`.
 *
 * - `next/font/local` nema podskupove, pa je svaki podskup poseban poziv sa
 *   `unicode-range`. Ćirilica, grčko i vijetnamsko pismo ostaju zbog imena igrača.
 * - Plex fajl ima promjenljivu debljinu, a deklarisan je kao 400/600/700. Raspon
 *   „400 700" bi promijenio izgled teksta debljine 500.
 * - Rezervni Arial nosi samo `latin`, zadnji u nizu: ranije bi uzeo č ć đ prije
 *   `latin-ext`-a.
 * - Vrijednosti idu na <html> kroz `style`, pod istim imenima koja `globals.css`
 *   već čita — `globals.css` iz ustajalog Vercel keša zato ne može razbiti fontove.
 */

const archivoLatinExt = localFont({
  src: "./fonts/archivo-black-latin-ext.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
  declarations: [
    { prop: "unicode-range", value: "U+100-2BA, U+2BD-2C5, U+2C7-2CC, U+2CE-2D7, U+2DD-2FF, U+304, U+308, U+329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" },
  ],
});

const archivoLatin = localFont({
  src: "./fonts/archivo-black-latin.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: true,
  adjustFontFallback: "Arial",
  declarations: [
    { prop: "unicode-range", value: "U+0000-00FF, U+131, U+152-153, U+2BB-2BC, U+2C6, U+2DA, U+2DC, U+304, U+308, U+329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
});

const plexCyrillicExt = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-cyrillic-ext.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-sans-cyrillic-ext.woff2", weight: "600" },
    { path: "./fonts/ibm-plex-sans-cyrillic-ext.woff2", weight: "700" },
  ],
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "100%" },
    { prop: "unicode-range", value: "U+460-52F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F" },
  ],
});

const plexCyrillic = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-cyrillic.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-sans-cyrillic.woff2", weight: "600" },
    { path: "./fonts/ibm-plex-sans-cyrillic.woff2", weight: "700" },
  ],
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "100%" },
    { prop: "unicode-range", value: "U+301, U+400-45F, U+490-491, U+4B0-4B1, U+2116" },
  ],
});

const plexGreek = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-greek.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-sans-greek.woff2", weight: "600" },
    { path: "./fonts/ibm-plex-sans-greek.woff2", weight: "700" },
  ],
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "100%" },
    { prop: "unicode-range", value: "U+370-377, U+37A-37F, U+384-38A, U+38C, U+38E-3A1, U+3A3-3FF" },
  ],
});

const plexVietnamese = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-vietnamese.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-sans-vietnamese.woff2", weight: "600" },
    { path: "./fonts/ibm-plex-sans-vietnamese.woff2", weight: "700" },
  ],
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "100%" },
    { prop: "unicode-range", value: "U+102-103, U+110-111, U+128-129, U+168-169, U+1A0-1A1, U+1AF-1B0, U+300-301, U+303-304, U+308-309, U+323, U+329, U+1EA0-1EF9, U+20AB" },
  ],
});

const plexLatinExt = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-latin-ext.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-sans-latin-ext.woff2", weight: "600" },
    { path: "./fonts/ibm-plex-sans-latin-ext.woff2", weight: "700" },
  ],
  style: "normal",
  display: "swap",
  preload: true,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "100%" },
    { prop: "unicode-range", value: "U+100-2BA, U+2BD-2C5, U+2C7-2CC, U+2CE-2D7, U+2DD-2FF, U+304, U+308, U+329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" },
  ],
});

const plexLatin = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-latin.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-sans-latin.woff2", weight: "600" },
    { path: "./fonts/ibm-plex-sans-latin.woff2", weight: "700" },
  ],
  style: "normal",
  display: "swap",
  preload: true,
  adjustFontFallback: "Arial",
  declarations: [
    { prop: "font-stretch", value: "100%" },
    { prop: "unicode-range", value: "U+0000-00FF, U+131, U+152-153, U+2BB-2BC, U+2C6, U+2DA, U+2DC, U+304, U+308, U+329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
});

export const fontVars = {
  "--font-archivo-black": [archivoLatinExt, archivoLatin].map((f) => f.style.fontFamily).join(", "),
  "--font-plex-sans": [
    plexCyrillicExt,
    plexCyrillic,
    plexGreek,
    plexVietnamese,
    plexLatinExt,
    plexLatin,
  ]
    .map((f) => f.style.fontFamily)
    .join(", "),
} as CSSProperties;
