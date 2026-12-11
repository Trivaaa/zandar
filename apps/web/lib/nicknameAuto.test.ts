import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { autoNicknameCandidate } from "./nicknameAuto";

describe("autoNicknameCandidate", () => {
  it("ime za stolom je kandidat kakvo jeste", () => {
    assert.equal(autoNicknameCandidate("Ana"), "Ana");
  });
  it("ćirilica i razmak se prilagode pravilima nadimka", () => {
    assert.equal(autoNicknameCandidate("Ана"), "Ana");
    assert.equal(autoNicknameCandidate("Ana M"), "Ana_M");
  });
  it("bez imena ili prekratko: nema kandidata, otvara se list", () => {
    assert.equal(autoNicknameCandidate(null), null);
    assert.equal(autoNicknameCandidate(""), null);
    assert.equal(autoNicknameCandidate("A"), null);
    assert.equal(autoNicknameCandidate("!!"), null);
  });
});
