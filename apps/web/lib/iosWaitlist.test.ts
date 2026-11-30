import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  canShowIosWaitlist,
  claimIosWaitlist,
  isIosDevice,
  LANDING_DELAY_MS,
  markIosWaitlistDone,
  tickLanding,
} from "./iosWaitlist";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
const FACEBOOK = `${IPHONE} [FBAN/FBIOS;FBAV/480.0]`;
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";

function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe("isIosDevice", () => {
  test("iPhone, Facebook na iPhoneu i iPad koji se predstavlja kao Mac", () => {
    assert.equal(isIosDevice(IPHONE, 5), true);
    assert.equal(isIosDevice(FACEBOOK, 5), true);
    assert.equal(isIosDevice(MAC, 5), true);
  });

  test("Mac, Android i Windows (i sa ekranom na dodir) nisu", () => {
    assert.equal(isIosDevice(MAC, 0), false);
    assert.equal(isIosDevice(ANDROID, 5), false);
    assert.equal(isIosDevice(WINDOWS, 10), false);
  });
});

describe("učestalost", () => {
  test("svako mjesto jednom, jedno ne troši drugo", () => {
    const s = memory();
    assert.equal(claimIosWaitlist("landing", s), true);
    assert.equal(claimIosWaitlist("landing", s), false);
    assert.equal(canShowIosWaitlist("landing", s), false);
    assert.equal(claimIosWaitlist("match_end", s), true);
    assert.equal(claimIosWaitlist("match_end", s), false);
  });

  test("provjera ne troši prikaz", () => {
    const s = memory();
    assert.equal(canShowIosWaitlist("landing", s), true);
    assert.equal(claimIosWaitlist("landing", s), true);
  });

  test("ko se prijavi, ne vidi više nijedan", () => {
    const s = memory();
    claimIosWaitlist("landing", s);
    markIosWaitlistDone(s);
    assert.equal(canShowIosWaitlist("match_end", s), false);
    assert.equal(claimIosWaitlist("match_end", s), false);
  });

  test("bez skladišta, ili kad ono ne pamti ili baca: ne prikazuje se", () => {
    assert.equal(claimIosWaitlist("landing", null), false);
    assert.equal(claimIosWaitlist("landing", { getItem: () => null, setItem: () => undefined }), false);
    const throws = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => undefined,
    };
    assert.equal(canShowIosWaitlist("landing", throws), false);
    assert.equal(claimIosWaitlist("landing", throws), false);
  });
});

describe("tickLanding", () => {
  test("tek poslije 3 s vidljivog vremena", () => {
    let clock = { visibleMs: 0, lastTick: 0 };
    let due = false;
    for (let now = 250; now < LANDING_DELAY_MS; now += 250) {
      ({ clock, due } = tickLanding(clock, now, true, -Infinity));
      assert.equal(due, false, String(now));
    }
    ({ due } = tickLanding(clock, LANDING_DELAY_MS, true, -Infinity));
    assert.equal(due, true);
  });

  test("pozadina ne broji", () => {
    let { clock } = tickLanding({ visibleMs: 0, lastTick: 0 }, 1000, true, -Infinity);
    ({ clock } = tickLanding(clock, 60_000, false, -Infinity));
    assert.equal(clock.visibleMs, 1000);
    assert.equal(tickLanding(clock, 60_250, true, -Infinity).due, false);
  });

  test("dok skroluje, čeka", () => {
    const clock = { visibleMs: LANDING_DELAY_MS, lastTick: 5000 };
    assert.equal(tickLanding(clock, 5100, true, 5000).due, false);
    assert.equal(tickLanding(clock, 5400, true, 5000).due, true);
  });
});
