"use client";
import { useState } from "react";
import { parseGameId } from "@zandar/shared-types";
import { TutorialDialog } from "@/components/home/TutorialDialog";
import { useQueryParam } from "@/lib/useQuery";
import { TUTORIALS } from "@/lib/tutorials";
export default function TutorialPreview() {
  const game = parseGameId(useQueryParam("game"));
  const [open, setOpen] = useState(true);
  const [played, setPlayed] = useState(false);
  return <main style={{ padding: "2rem" }}>
    <h1>Pregled tutorijala</h1>
    <nav style={{ display: "flex", flexWrap: "wrap", gap: "1rem" }}>{Object.values(TUTORIALS).map((t) => <a key={t.game} href={`?game=${t.game}`}>{t.name}</a>)}</nav>
    <button type="button" onClick={() => setOpen(true)}>Otvori pomoć</button>
    {played ? <p role="status">Proba završena — prava partija nije pokrenuta.</p> : null}
    {open ? <TutorialDialog key={game} game={game} onClose={() => setOpen(false)} onPlay={() => {setOpen(false); setPlayed(true);}} /> : null}
  </main>;
}
