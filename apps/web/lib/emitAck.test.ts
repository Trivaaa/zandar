import { test } from "node:test";
import assert from "node:assert/strict";

import { ACK_TIMEOUT, emitWithAck, type AckEmitter, type AckResult } from "./emitAck";

function fake(): AckEmitter & { reply: (res: AckResult) => void; sent: unknown[] } {
  let ack: ((res: AckResult) => void) | null = null;
  const sent: unknown[] = [];
  return {
    sent,
    emit(_event, payload, cb) {
      sent.push(payload);
      ack = cb;
    },
    reply: (res) => ack?.(res),
  };
}

test("odgovor servera prolazi", async () => {
  const s = fake();
  const p = emitWithAck(s, "remi:action", { type: "draw" }, 50);
  s.reply({ ok: false, error: "STALE_STATE" });
  assert.deepEqual(await p, { ok: false, error: "STALE_STATE" });
  assert.equal(s.sent.length, 1);
});

test("izgubljen odgovor ne visi: poslije roka ACK_TIMEOUT", async () => {
  const s = fake();
  const res = await emitWithAck(s, "remi:action", { type: "commit" }, 20);
  assert.deepEqual(res, { ok: false, error: ACK_TIMEOUT });
});

test("odgovor poslije roka se ignoriše", async () => {
  const s = fake();
  const res = await emitWithAck(s, "remi:action", {}, 10);
  s.reply({ ok: true });
  assert.equal(res.error, ACK_TIMEOUT);
});
