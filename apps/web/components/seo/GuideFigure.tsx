/**
 * Screenshot from the real game (scripts/capture-guide-shots.mjs). Plain <img>:
 * the same page is part of the Capacitor static export, where next/image is off.
 * Only the first image of a page should be `eager`; the rest load on scroll.
 * Default size = phone shot 390×740 @2x scaled to 720 wide.
 */
export function GuideFigure({ src, alt, caption, width = 720, height = 1366, eager = false, narrow = true }: {
  src: string; alt: string; caption: string; width?: number; height?: number; eager?: boolean; narrow?: boolean;
}) {
  return (
    <figure className={`overflow-hidden rounded-token-lg border border-white/20 bg-black/20 ${narrow ? "mx-auto max-w-[17rem] sm:max-w-sm" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} width={width} height={height} alt={alt} className="w-full h-auto"
        loading={eager ? "eager" : "lazy"} decoding="async" {...(eager ? { fetchPriority: "high" as const } : {})} />
      <figcaption className="px-4 py-3 text-sm text-muted">{caption}</figcaption>
    </figure>
  );
}
