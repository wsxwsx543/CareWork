const TUTORIAL_SEEN_KEY = "carework.tutorial.seen.v1";

export function hasSeenTutorial(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(TUTORIAL_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markTutorialSeen(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TUTORIAL_SEEN_KEY, "1");
  } catch {
    // Best-effort flag only.
  }
}
