import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { indexablePaths, gameIsLive, rulesPath } from "./seo";
import { RULES_COPY, rulesPageSlugs } from "./rulesPages";

const publicFile = (name: string) => readFileSync(new URL(`../public/${name}`, import.meta.url), "utf8");

describe("javne stranice pravila i AdSense", () => {
  test("svaka igra sa tekstom je u sitemapu", () => {
    const paths = indexablePaths();
    for (const slug of Object.keys(RULES_COPY) as (keyof typeof RULES_COPY)[]) {
      assert.equal(paths.includes(rulesPath(slug)), gameIsLive(slug), slug);
    }
  });

  test("stranicu dobijaju samo igre sa tekstom, nikad najavljene", () => {
    const slugs: string[] = rulesPageSlugs();
    assert.ok(slugs.includes("zandar"));
    // Tablić ima tekst; stranicu dobija tek kad je igra živa (prekidač izdanja).
    assert.equal(slugs.includes("tablic"), gameIsLive("tablic"));
  });

  test("ads.txt (web) i app-ads.txt (Android) nose naš izdavački broj", () => {
    for (const file of ["ads.txt", "app-ads.txt"]) {
      assert.equal(publicFile(file).trim(), "google.com, pub-4590647849226540, DIRECT, f08c47fec0942fa0");
    }
  });
});
