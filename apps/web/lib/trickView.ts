/**
 * Da li je na stolu prostor štiha (Raub, Bela) — čisto, bez Reacta.
 *
 * Motor zadnju kartu ruke, bodovanje i kraj partije upiše u JEDNO stanje
 * (`step = null`, faza `hand_complete` ili `match_finished`), pa zadnji štih
 * postoji samo u završenoj fazi. Ekran ga drži prije rezultata, dakle prostor
 * štiha mora ostati i na kraju partije, ne samo na kraju ruke — inače igrač
 * nikad ne vidi zadnju kartu partije (prijava igrača, 30.11.2026).
 *
 * `abandoned` ne: meč je prekinut usred ruke, nema zadnjeg štiha.
 */
export function trickStageVisible(view: { phase: string; step: string | null }): boolean {
  return view.step === "tricks" || view.phase === "hand_complete" || view.phase === "match_finished";
}
