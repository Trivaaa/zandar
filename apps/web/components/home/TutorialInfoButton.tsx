"use client";

export function TutorialInfoButton({ name, onOpen, disabled = false }: { name: string; onOpen: () => void; disabled?: boolean }) {
  return <button type="button" className="tutorial-info" aria-label={`O igri ${name}`} title={`O igri ${name}`}
    disabled={disabled} onClick={(event) => { event.stopPropagation(); onOpen(); }}>
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6" /><circle cx="12" cy="7.5" r=".8" fill="currentColor" stroke="none" /></svg>
  </button>;
}
