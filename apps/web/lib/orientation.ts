import { isNative } from "./platform";

/**
 * Položaj ekrana u aplikaciji — plugin u samom projektu (`OrientationPlugin.java`).
 * Stariji paket ga nema: poziv tiho padne, pa ostaje „Okreni telefon".
 *
 * Plugin objekat se koristi ODMAH u istom izrazu, nikad kao vrijednost iz
 * `async` funkcije (bridge bi `then` shvatio kao native metodu).
 */
async function call(method: "landscape" | "reset"): Promise<void> {
  if (!isNative) return;
  try {
    const { registerPlugin } = await import("@capacitor/core");
    await registerPlugin<{ landscape(): Promise<void>; reset(): Promise<void> }>("Orientation")[method]();
  } catch {
    // paket bez plugina
  }
}

// Redom: brz izlazak i povratak ne smiju stići obrnuto.
let queue: Promise<void> = Promise.resolve();
const enqueue = (m: "landscape" | "reset") => (queue = queue.then(() => call(m)));

export const lockNativeLandscape = () => enqueue("landscape");
export const unlockNativeOrientation = () => enqueue("reset");
