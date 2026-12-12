"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { leaguePath, type LeagueBoard, type LeagueMe, type LeagueStandingRow } from "@zandar/shared-types";

import { ArrowLeftIcon, TrophyIcon } from "@/components/icons";
import { Avatar } from "@/components/profile/Avatar";
import { usePlayerInfo } from "@/components/profile/PlayerInfo";
import { cancelLeagueSignup, setLeagueMe, useLeague, useLeagueBoard } from "@/lib/league";
import { bodova, countdown, myCard, pageMode, sharedRanks } from "@/lib/leagueView";
import { profileStartPath } from "@/lib/routes";
import { track } from "@/lib/track";
import { useQueryParam } from "@/lib/useQuery";

import { useLeagueJoin } from "./useLeagueJoin";

/** Liga uvijek kreće partiju od 21 (D7), i kad je igrač inače izabrao 11. */
export const LEAGUE_PLAY_PATH = `${profileStartPath("raub")}&liga=1`;

/**
 * `/liga` (discovery §3.4–3.7): tekuća liga sa tabelom, ili konačni rezultati
 * (`?id=r1`, odredište push-a). Brojevi i poredak su serverovi; dijeljena
 * mjesta (1, 2, 2, 4) su označena, bez skrivenog razbijanja neriješenog.
 */
export function LeagueScreen() {
  const router = useRouter();
  const id = useQueryParam("id");
  const current = useLeague();
  const specific = useLeagueBoard(id, !!id);
  const isSpecific = !!id && id !== current.state?.board.league?.id;
  const board = isSpecific ? specific.board : (current.state?.board ?? null);
  const me = current.state?.me ?? null;
  const [error, setError] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Greška mreže: tabla ne stiže → poruka sa „Pokušaj ponovo".
  useEffect(() => {
    if (current.state || isSpecific) return;
    const t = setTimeout(() => setError(true), 8000);
    return () => clearTimeout(t);
  }, [current.state, isSpecific]);

  const play = () => router.push(LEAGUE_PLAY_PATH);
  const join = useLeagueJoin({ endsAt: board?.league?.endsAt, onPlay: play });
  const mode = pageMode(board, isSpecific ? specific.error : error);

  const tracked = useRef(false);
  useEffect(() => {
    if (!board || tracked.current) return;
    tracked.current = true;
    track("league_viewed", { surface: mode === "final" ? "final" : "page", state: board.status, participant: !!me?.entry });
  }, [board, me, mode]);

  const back = () => (window.history.length > 1 ? router.back() : router.replace("/"));

  return (
    <main className="screen lg-page">
      <header className="lg-page__head">
        <button type="button" className="lg-page__back" onClick={back} aria-label="Nazad">
          <ArrowLeftIcon className="lg-page__back-icon" />
        </button>
        <div className="lg-page__heading">
          <h1 className="lg-page__title">{board?.league?.name ?? "Sedmična Raub liga"}</h1>
          {board?.league && mode === "live" ? <p className="lg-page__sub">{liveSub(board, now)}</p> : null}
          {mode === "final" ? <p className="lg-page__sub lg-page__sub--done">Završena</p> : null}
        </div>
        <button type="button" className="lg-page__rules" onClick={join.openRules}>
          Pravila ⓘ
        </button>
      </header>

      {join.error ? (
        <p className="lg-page__error" role="status">
          {join.error}
        </p>
      ) : null}

      {mode === "loading" ? <p className="lg-page__state">Učitavam ligu…</p> : null}
      {mode === "error" ? (
        <div className="lg-page__state">
          <p>Liga se nije učitala.</p>
          <button
            type="button"
            className="lg-link"
            onClick={() => {
              setError(false);
              current.refresh();
              specific.retry();
            }}
          >
            Pokušaj ponovo
          </button>
        </div>
      ) : null}

      {mode === "empty" && board ? <Empty board={board} me={me} onSignup={() => join.start("signup")} /> : null}
      {mode === "live" && board ? (
        <Live
          board={board}
          me={me}
          onJoin={() => join.start("join")}
          onPlay={play}
          onPlain={() => router.push(profileStartPath("raub"))}
          onFeedback={() => router.push(`/utisak?liga=${board.league!.id}`)}
        />
      ) : null}
      {mode === "final" && board ? (
        <Final board={board} me={isSpecific ? null : me} onSignup={() => join.start("signup")} onFeedback={() => router.push(`/utisak?liga=${board.league!.id}`)} />
      ) : null}

      {board && board.history.filter((h) => h.id !== board.league?.id).length > 0 ? (
        <section className="lg-history" aria-label="Prethodni pobjednici">
          <h2 className="lg-section">Prethodni pobjednici</h2>
          <ul>
            {board.history
              .filter((h) => h.id !== board.league?.id)
              .map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => router.push(leaguePath(h.id))}>
                    <span className="lg-history__name">Liga #{h.number}</span>
                    <span className="lg-history__who">
                      {h.winners.length ? `${h.winners.map((w) => w.nickname).join(" i ")} · ${bodova(h.winners[0]!.points)}` : "—"}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ) : null}
      {join.layer}
    </main>
  );
}

function liveSub(board: LeagueBoard, now: number): string {
  const l = board.league!;
  if (board.status === "scheduled") return `Počinje za ${countdown(l.startsAt - now)}`;
  if (board.status === "closing") return "Rok je prošao · rezultati uskoro";
  return `Do kraja: ${countdown(l.endsAt - now)}`;
}

function Live({
  board,
  me,
  onJoin,
  onPlay,
  onPlain,
  onFeedback,
}: {
  board: LeagueBoard;
  me: LeagueMe | null;
  onJoin: () => void;
  onPlay: () => void;
  onPlain: () => void;
  onFeedback: () => void;
}) {
  const card = myCard(board, me);
  const canPlay = board.status === "active";
  const pendingSignup = me?.signup === "pending";
  return (
    <>
      {card ? (
        <section className="lg-me" aria-label="Tvoj rezultat">
          <div className="lg-me__stats">
            <div>
              <span className="lg-me__label">Pozicija</span>
              <strong>{card.rank}</strong>
            </div>
            <div>
              <span className="lg-me__label">Bodovi</span>
              <strong>{card.points}</strong>
            </div>
            <div>
              <span className="lg-me__label">Partije</span>
              <strong>
                {card.used}/{card.cap}
              </strong>
            </div>
          </div>
          <div className="lg-me__bar" role="progressbar" aria-valuemin={0} aria-valuemax={card.cap} aria-valuenow={card.used}>
            <i style={{ width: `${(card.used / card.cap) * 100}%` }} />
          </div>
          <p className="lg-me__breakdown">{card.used > 0 ? card.breakdown : `Još ${card.remaining} prilika`}</p>
          {card.note ? <p className="lg-me__note">{card.note}</p> : null}
        </section>
      ) : (
        <section className="lg-pitch">
          <h2>Misliš da možeš bolje?</h2>
          <p>Imaš svojih {board.league!.rules.cap} partija do kraja lige. Igraj kad hoćeš — najviše bodova pobjeđuje.</p>
          {pendingSignup ? <p className="lg-pitch__note">Prijava za ligu je primljena.</p> : null}
        </section>
      )}

      <Standings rows={board.standings} />
      <FeedbackLink leagueId={board.league!.id} state="live" onFeedback={onFeedback} />

      {board.status !== "closing" ? (
        <div className="lg-page__dock">
          {card ? (
            card.remaining > 0 ? (
              <button type="button" className="lg-btn lg-page__play" disabled={!canPlay} onClick={onPlay}>
                {canPlay ? "Zaigraj Raub" : "Liga još nije počela"}
              </button>
            ) : (
              <button type="button" className="lg-btn lg-page__play lg-page__play--plain" onClick={onPlain}>
                Igraj Raub
              </button>
            )
          ) : (
            <button type="button" className="lg-btn lg-page__play" onClick={onJoin}>
              Pridruži se ligi
            </button>
          )}
        </div>
      ) : null}
    </>
  );
}

function Standings({ rows }: { rows: readonly LeagueStandingRow[] }) {
  if (rows.length === 0) {
    return <p className="lg-page__state lg-page__state--soft">Tabela je još prazna — prva odigrana partija upisuje igrača.</p>;
  }
  return <StandingsTable rows={rows} />;
}

/**
 * Tabela; dodir na tuđi red otvara profil sa „Dodaj prijatelja" (isti list kao
 * za stolom, `usePlayerInfo`). Vlastiti red i izbrisan nalog nisu dodirljivi.
 */
function StandingsTable({ rows }: { rows: readonly LeagueStandingRow[] }) {
  const info = usePlayerInfo(undefined, undefined, undefined, { request: "league", action: "league" });
  const shared = sharedRanks(rows);
  return (
    <section className="lg-table" aria-label="Tabela">
      <div className="lg-table__head" aria-hidden="true">
        <span>#</span>
        <span>Igrač</span>
        <span>Partije</span>
        <span>Bodovi</span>
      </div>
      <ol className="lg-table__rows">
        {rows.map((r, i) => {
          const marks = { ...(r.me ? { "data-me": true } : {}), ...(r.rank === 1 ? { "data-first": true } : {}) };
          const cells = (
            <>
              <span className="lg-row__rank">
                {r.rank}
                {shared[i] ? <small aria-label="dijeljeno mjesto">=</small> : null}
              </span>
              <span className="lg-row__who">
                {r.avatar ? <Avatar id={r.avatar} size={40} className="lg-row__avatar" /> : <span className="lg-row__avatar lg-row__avatar--none" aria-hidden="true" />}
                <span className="lg-row__name">{r.nickname}</span>
                {r.me ? <small className="lg-row__you">ti</small> : null}
              </span>
              <span className="lg-row__used">{r.used}</span>
              <span className="lg-row__pts">{r.points}</span>
            </>
          );
          const key = `${r.rank}-${r.nickname}-${i}`;
          if (r.me || !r.profileId) {
            return (
              <li key={key} className="lg-row" {...marks}>
                {cells}
              </li>
            );
          }
          const profileId = r.profileId;
          return (
            <li key={key} className="lg-table__item">
              <button
                type="button"
                className="lg-row lg-row--tap"
                {...marks}
                aria-label={`Profil: ${r.nickname} · ${r.rank}. mjesto · ${r.points} bodova`}
                onClick={(e) => info.open({ displayName: r.nickname, profileId }, e.currentTarget.getBoundingClientRect())}
              >
                {cells}
              </button>
            </li>
          );
        })}
      </ol>
      {info.layer}
    </section>
  );
}

function Final({ board, me, onSignup, onFeedback }: { board: LeagueBoard; me: LeagueMe | null; onSignup: () => void; onFeedback: () => void }) {
  const l = board.league!;
  const mine = board.standings.find((r) => r.me);
  const participant = !!me?.entry;
  const pending = me?.signup === "pending";
  const [cancelled, setCancelled] = useState(false);
  return (
    <>
      <section className="lg-final">
        <TrophyIcon className="lg-final__trophy" />
        {l.winners.length ? (
          <p className="lg-final__winner">
            {l.winners.map((w) => w.nickname).join(" i ")} · {bodova(l.winners[0]!.points)}
          </p>
        ) : (
          <p className="lg-final__winner">Nijedna partija nije odigrana</p>
        )}
      </section>
      {mine ? (
        <section className="lg-me lg-me--final" aria-label="Tvoj konačni rezultat">
          <span className="lg-me__label">Tvoj konačni rezultat</span>
          <strong>
            #{mine.rank} · {bodova(mine.points)} · {mine.used}/{l.rules.cap}
          </strong>
        </section>
      ) : participant ? (
        <section className="lg-me lg-me--final">
          <span className="lg-me__label">Tvoj konačni rezultat</span>
          <strong>Bez ijedne ligaške partije</strong>
        </section>
      ) : null}
      <Standings rows={board.standings} />
      <section className="lg-next">
        <h2>Vidimo se u sljedećoj ligi?</h2>
        {pending && !cancelled ? (
          <>
            <p>U sljedećoj ligi si — javićemo kad počne.</p>
            <button
              type="button"
              className="lg-link"
              onClick={() =>
                void cancelLeagueSignup().then(() => {
                  setCancelled(true);
                  if (me) setLeagueMe({ ...me, signup: "none" });
                })
              }
            >
              Odjavi me
            </button>
          </>
        ) : (
          <button type="button" className="lg-btn lg-next__cta" onClick={onSignup}>
            Prijavi se za sljedeću ligu
          </button>
        )}
      </section>
      <FeedbackLink leagueId={l.id} state="final" onFeedback={onFeedback} />
    </>
  );
}

/** F7: utisak o ligi — i dok liga traje i poslije (`/utisak?liga=<id>`). */
function FeedbackLink({ leagueId, state, onFeedback }: { leagueId: string; state: "live" | "final"; onFeedback: () => void }) {
  return (
    <button
      type="button"
      className="lg-link lg-page__feedback"
      onClick={() => {
        track("league_feedback_opened", { league_id: leagueId, state });
        onFeedback();
      }}
    >
      Kako možemo poboljšati ligu? ›
    </button>
  );
}

function Empty({ board, me, onSignup }: { board: LeagueBoard; me: LeagueMe | null; onSignup: () => void }) {
  const pending = me?.signup === "pending";
  return (
    <section className="lg-next lg-next--empty">
      <TrophyIcon className="lg-final__trophy" />
      <h2>Trenutno nema lige</h2>
      <p>Sedmična Raub liga: 7 dana, 20 partija, najviše bodova pobjeđuje.</p>
      {pending ? (
        <p>U sljedećoj ligi si — javićemo kad počne.</p>
      ) : (
        <button type="button" className="lg-btn lg-next__cta" onClick={onSignup}>
          Prijavi se za sljedeću ligu
        </button>
      )}
      {board.history.length === 0 ? null : <span className="lg-next__hint">Pogledaj prethodne pobjednike ispod.</span>}
    </section>
  );
}
