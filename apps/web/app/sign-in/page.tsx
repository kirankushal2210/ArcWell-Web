import { SignIn } from "@/components/SignIn";
import { safeNext, signInReason } from "@/lib/session";

export const metadata = { title: "Sign in — Arcwell" };

/**
 * `?ended=expired&next=/coach/…` after a session runs out (sign in again, then back to that
 * page); `?ended=signed-out` after signing out.
 */
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ ended?: string; next?: string }> }) {
  const { ended, next } = await searchParams;
  return <SignIn reason={signInReason(ended)} next={safeNext(next)} />;
}
