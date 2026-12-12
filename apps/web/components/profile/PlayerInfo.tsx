"use client";

import { useState, type ReactNode } from "react";

import type { FriendRequestSource, PlayerActionSource } from "@zandar/shared-types";

import { autoClaimNickname } from "@/components/friends/autoNickname";
import { NicknameSheet } from "@/components/friends/NicknameSheet";
import { GuestCard } from "@/components/profile/GuestCard";
import { OtherProfileSheet } from "@/components/profile/OtherProfileSheet";
import { Sheet } from "@/components/sheet/Sheet";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  removeFriend,
  sendFriendRequest,
} from "@/lib/friends";
import {
  fetchMe,
  peekMe,
  REPORT_REASONS,
  reportPlayer,
  setBlocked,
  type PublicProfile,
  type ReportReason,
} from "@/lib/profile";
import type { NicknameAskReason } from "@/lib/nicknameAuto";
import { sr } from "@/lib/sr";

type Tapped = { name: string; profileId: string | null; anchor: DOMRect; viewerIsGuest: boolean };

/** Korak u listovima tuđeg profila (§6.5, §6.9). */
type Step =
  | { kind: "profile" }
  | { kind: "menu"; profile: PublicProfile }
  | { kind: "block"; profile: PublicProfile }
  | { kind: "report"; profile: PublicProfile }
  | { kind: "remove"; profile: PublicProfile }
  /** Gost bez nadimka dodaje prijatelja: nadimak pa zahtjev u istom koraku (R4). */
  | { kind: "nick"; profile: PublicProfile; reason?: NicknameAskReason | undefined; suggestions: string[] }
  | { kind: "thanks" };

/**
 * Dodir na igrača (za stolom, u sobi, u listi prijatelja): nalog → tuđi
 * profil sa radnjama prema odnosu (F2–F6); svako bez naloga → mali oblačić
 * (T3). Odluka je SAMO po `profileId` — gost i bot su `null` i izgledaju isto.
 *
 * Gledalac bez profila (gost bez nadimka) dobija „Dodaj prijatelja" kao na
 * kraju partije (R4): ime za stolom postaje nadimak bez pitanja, a list za
 * nadimak samo kad to ne prođe — zahtjev ide u istom koraku (odluka vlasnika
 * 12.12.2026, i u tabeli lige). Blokada mu ostaje skrivena, prijava ne. Od
 * SPEC_PRIJATELJI_SA_STOLA R2 gost SA nadimkom ima sve kao nalog.
 */
export function usePlayerInfo(
  onChanged?: () => void,
  /** F5 „Pozovi na partiju" — samo gdje host može da pozove (lista prijatelja). */
  onInvite?: (profile: PublicProfile) => void,
  /** SPEC_STATISTIKA v0.3: privatni sto — igrači za njim vide statistiku jedan drugom. */
  privateRoomId?: string,
  /** R0: odakle je zahtjev / blokada (analitika). */
  sources: { request: FriendRequestSource; action: PlayerActionSource } = { request: "table", action: "table" },
): {
  open: (player: { displayName: string; profileId?: string | null }, anchor: DOMRect) => void;
  layer: ReactNode;
} {
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const [step, setStep] = useState<Step>({ kind: "profile" });
  // Ponovno učitavanje profila poslije svake radnje — odnos se promijenio.
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);

  const close = () => {
    setTapped(null);
    setStep({ kind: "profile" });
    setError(null);
    setReason(null);
  };
  const back = () => {
    setStep({ kind: "profile" });
    setError(null);
  };

  async function run(action: () => Promise<unknown>, next: Step = { kind: "profile" }) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setVersion((v) => v + 1);
      // Npr. lista prijatelja iza lista — odnos se promijenio.
      onChanged?.();
      setStep(next);
    } catch {
      setError(sr.account.genericError);
    } finally {
      setBusy(false);
    }
  }

  const errorLine = error ? (
    <p className="acct__error" role="status">
      {error}
    </p>
  ) : null;

  /** Gost je sad nalog sa nadimkom: dalje ima sve radnje (blokada, poziv…). */
  const becameProfile = () => setTapped((t) => (t ? { ...t, viewerIsGuest: false } : t));

  async function addAsGuest(profile: PublicProfile) {
    setBusy(true);
    setError(null);
    const claimed = await autoClaimNickname("player_profile");
    setBusy(false);
    if (claimed.kind === "saved") {
      becameProfile();
      await run(() => sendFriendRequest(profile.profileId, { source: sources.request }));
      return;
    }
    setStep({ kind: "nick", profile, reason: claimed.reason, suggestions: claimed.suggestions });
  }

  /** F2–F5: glavna i sporedna radnja prema odnosu, pa „Blokiraj ili prijavi". */
  function actionsFor(profile: PublicProfile, viewerIsGuest: boolean): ReactNode {
    const id = profile.profileId;
    const primary = (label: string, onClick: () => void, disabled = false) => (
      <button type="button" className="home__cta sheet__btn" disabled={busy || disabled} onClick={onClick}>
        {label}
      </button>
    );
    const secondary = (label: string, onClick: () => void) => (
      <button type="button" className="profile__link" disabled={busy} onClick={onClick}>
        {label}
      </button>
    );
    const menu = secondary(
      viewerIsGuest ? sr.otherProfile.report : sr.otherProfile.blockOrReport,
      () => setStep(viewerIsGuest ? { kind: "report", profile } : { kind: "menu", profile }),
    );

    if (profile.relation === "blocked") {
      return (
        <>
          <p className="other-profile__relation">{sr.otherProfile.blocked}</p>
          {primary(sr.otherProfile.unblock, () => void run(() => setBlocked(id, false, sources.action)))}
          {errorLine}
        </>
      );
    }
    if (viewerIsGuest) {
      return (
        <>
          {primary(sr.otherProfile.addFriend, () => void addAsGuest(profile))}
          {menu}
          {errorLine}
        </>
      );
    }

    let body: ReactNode;
    switch (profile.relation) {
      case "outgoing":
        body = (
          <>
            {primary(sr.otherProfile.requestSent, () => {}, true)}
            {secondary(sr.otherProfile.withdraw, () => void run(() => cancelFriendRequest(id)))}
          </>
        );
        break;
      case "incoming":
        body = (
          <>
            <p className="other-profile__relation">{sr.otherProfile.wantsFriend}</p>
            {primary(sr.otherProfile.acceptRequest, () => void run(() => acceptFriendRequest(id)))}
            {secondary(sr.otherProfile.decline, () => void run(() => declineFriendRequest(id)))}
          </>
        );
        break;
      case "friends":
        body = (
          <>
            <p className="other-profile__relation">{sr.otherProfile.areFriends}</p>
            {onInvite
              ? primary(sr.otherProfile.inviteToGame, () => {
                  close();
                  onInvite(profile);
                })
              : null}
            {secondary(sr.otherProfile.removeFriend, () => setStep({ kind: "remove", profile }))}
          </>
        );
        break;
      default:
        body = primary(sr.otherProfile.addFriend, () => void run(() => sendFriendRequest(id, { source: sources.request })));
    }
    return (
      <>
        {body}
        {menu}
        {errorLine}
      </>
    );
  }

  let layer: ReactNode = null;
  if (tapped && !tapped.profileId) {
    layer = <GuestCard name={tapped.name} anchor={tapped.anchor} onClose={close} />;
  } else if (tapped?.profileId && step.kind === "profile") {
    const viewerIsGuest = tapped.viewerIsGuest;
    layer = (
      <OtherProfileSheet
        key={`${tapped.profileId}:${version}`}
        profileId={tapped.profileId}
        roomId={privateRoomId}
        onClose={close}
        actions={(profile) => actionsFor(profile, viewerIsGuest)}
      />
    );
  } else if (step.kind === "nick") {
    const { profile } = step;
    layer = (
      <NicknameSheet
        recognizeName={profile.nickname}
        from="player_profile"
        reason={step.reason}
        initialSuggestions={step.suggestions}
        submitLabel={sr.friends.nick.send}
        onClose={back}
        onSaved={async () => {
          becameProfile();
          await run(() => sendFriendRequest(profile.profileId, { source: sources.request }));
        }}
      />
    );
  } else if (step.kind === "menu") {
    layer = (
      <Sheet title={step.profile.nickname} closeLabel={sr.account.cancel} onClose={back}>
        <button
          type="button"
          className="home__friends sheet__btn"
          onClick={() => setStep({ kind: "block", profile: step.profile })}
        >
          {sr.otherProfile.block}
        </button>
        <button
          type="button"
          className="home__friends sheet__btn"
          onClick={() => setStep({ kind: "report", profile: step.profile })}
        >
          {sr.otherProfile.report}
        </button>
      </Sheet>
    );
  } else if (step.kind === "block") {
    const { profile } = step;
    layer = (
      <Sheet title={sr.otherProfile.blockConfirm(profile.nickname)} closeLabel={sr.account.cancel} onClose={back}>
        <p className="sheet__note">{sr.otherProfile.blockBody}</p>
        <button
          type="button"
          className="acct__danger sheet__btn"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void run(() => setBlocked(profile.profileId, true, sources.action))}
        >
          {sr.otherProfile.block}
        </button>
        {errorLine}
      </Sheet>
    );
  } else if (step.kind === "remove") {
    // F6 — tiho: drugi igrač ne dobija obavještenje.
    const { profile } = step;
    layer = (
      <Sheet title={sr.otherProfile.removeConfirm(profile.nickname)} closeLabel={sr.account.cancel} onClose={back}>
        <p className="sheet__note">{sr.otherProfile.removeBody}</p>
        <button
          type="button"
          className="home__cta sheet__btn"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void run(() => removeFriend(profile.profileId))}
        >
          {sr.otherProfile.remove}
        </button>
        {errorLine}
      </Sheet>
    );
  } else if (step.kind === "report") {
    const { profile } = step;
    layer = (
      <Sheet title={sr.otherProfile.reportTitle(profile.nickname)} closeLabel={sr.account.cancel} onClose={back}>
        <div className="report__reasons" role="radiogroup" aria-label={sr.otherProfile.reportTitle(profile.nickname)}>
          {REPORT_REASONS.map((r) => (
            <label key={r} className="acct__check report__reason">
              <input type="radio" name="report-reason" checked={reason === r} onChange={() => setReason(r)} />
              <span>{sr.otherProfile.reasons[r]}</span>
            </label>
          ))}
        </div>
        <button
          type="button"
          className="home__cta sheet__btn"
          disabled={!reason || busy}
          aria-busy={busy}
          onClick={() => reason && void run(() => reportPlayer(profile.profileId, reason, sources.action), { kind: "thanks" })}
        >
          {sr.otherProfile.sendReport}
        </button>
        {errorLine}
      </Sheet>
    );
  } else if (step.kind === "thanks") {
    layer = (
      <Sheet title={sr.otherProfile.reportThanks} closeLabel={sr.otherProfile.close} onClose={close}>
        {null}
      </Sheet>
    );
  }

  return {
    open: (player, anchor) => {
      setStep({ kind: "profile" });
      const profileId = player.profileId ?? null;
      // Ko gleda (sa profilom ili bez) određuje radnje. Profil je obično već
      // u kešu sesije; bez njega (greška mreže) — samo prijava.
      const show = (hasProfile: boolean) =>
        setTapped({ name: player.displayName, profileId, anchor, viewerIsGuest: !hasProfile });
      const cached = peekMe();
      if (cached) show(Boolean(cached.nickname));
      else void fetchMe().then((me) => show(Boolean(me.nickname)), () => show(false));
    },
    layer,
  };
}
