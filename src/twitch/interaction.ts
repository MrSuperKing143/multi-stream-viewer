/** Whether the user has clicked or typed on the page, inside a player included. */
export function hasInteracted(): boolean {
  // Assume yes where the browser can't say.
  return navigator.userActivation?.hasBeenActive ?? true;
}

/**
 * Runs `action` once, on the first click or key press that the browser counts as interaction.
 * Some do not count, such as the Escape key. Returns a function that stops waiting.
 */
export function onFirstInteraction(
  target: EventTarget,
  interacted: () => boolean,
  action: () => void,
): () => void {
  const stop = () => {
    target.removeEventListener("click", handle);
    target.removeEventListener("keydown", handle);
  };
  const handle = () => {
    if (interacted()) {
      stop();
      action();
    }
  };

  if (!interacted()) {
    target.addEventListener("click", handle);
    target.addEventListener("keydown", handle);
  }
  return stop;
}
