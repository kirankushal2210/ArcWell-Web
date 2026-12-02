// Signing out and back in (screens only). The backend later ends the session cookie; until then
// these decide what the sign-in screen says and where it goes next.

/** Why the sign-in screen is showing, from its address: `?ended=expired` or `?ended=signed-out`. */
export type SignInReason = "expired" | "signed-out" | null;

export function signInReason(ended: string | undefined): SignInReason {
  return ended === "expired" || ended === "signed-out" ? ended : null;
}

/**
 * Where to go after signing in: back to the coach page the session ended on, never anywhere
 * outside the workspace (an address from the query string is not trusted).
 */
export function safeNext(next: string | undefined): string {
  if (!next || !next.startsWith("/coach") || next.includes("//") || next.includes("\\")) return "/coach/today";
  return next;
}

/** The sign-in address for a session that ended on `path`. */
export const expiredHref = (path: string) => `/sign-in?ended=expired&next=${encodeURIComponent(safeNext(path))}`;

/** Unsaved plan drafts among this tab's stored keys: they are lost on sign-out. */
export const planDraftCount = (keys: string[]) => keys.filter((k) => k.startsWith("arcwell.plan-draft.")).length;

/** Keys this tab keeps for the signed-in coach (drafts, print hand-overs): cleared on sign-out. */
export const sessionKeys = (keys: string[]) => keys.filter((k) => k.startsWith("arcwell."));
