import { connection } from "next/server";

import { SiteCtaBand } from "@/components/marketing/site-cta-band";
import { getCurrentUser } from "../session";

/**
 * Session-aware wrapper for the landing call to action.
 *
 * Reading the session compares a Supabase token expiry with the current time,
 * so it only runs at request time. The page renders this behind a Suspense
 * boundary with an empty fallback: a signed-in visitor never sees the
 * register and sign-in prompt flash before it is removed.
 */
export async function SiteSignupCta() {
  await connection();
  const user = await getCurrentUser();
  return <SiteCtaBand signedIn={user !== null} />;
}
