/**
 * Slanje sa odgovorom (ack) i rokom. socket.io odgovor koji je otišao na upravo
 * puklu vezu nikad ne vrati, pa bi obećanje visilo zauvijek, a ekran stola (koji
 * čeka odgovor prije sljedećeg poteza) bio zaključan dok server ne odigra sam —
 * prijava 20261206-165040 (Remi, bačena karta nestala, sto „blokira").
 * Ponovni pokušaj poslije roka je bezbjedan: potez nosi `clientKnownStateVersion`,
 * pa ga server, ako je prvi ipak prošao, odbije kao `STALE_STATE`.
 */

export type AckResult = { ok: boolean; error?: string };

export interface AckEmitter {
  emit(event: string, payload: unknown, ack: (res: AckResult) => void): unknown;
}

/** Isti rok koji Raub telemetrija već mjeri kao `ACK_TIMEOUT`. */
export const ACK_TIMEOUT_MS = 10_000;
export const ACK_TIMEOUT = "ACK_TIMEOUT";

/** Odgovor servera; poslije `timeoutMs` bez odgovora → `{ ok: false, error: ACK_TIMEOUT }`. Kasni odgovor se ignoriše. */
export function emitWithAck(
  socket: AckEmitter,
  event: string,
  payload: unknown,
  timeoutMs: number = ACK_TIMEOUT_MS,
): Promise<AckResult> {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      resolve({ ok: false, error: ACK_TIMEOUT });
    }, timeoutMs);
    socket.emit(event, payload, (res) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(res ?? { ok: false });
    });
  });
}
