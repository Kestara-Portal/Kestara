import { connection } from "next/server";

import { LogoPlaceholder } from "@/components/brand/logo-placeholder";
import { SiteFooterView } from "@/components/marketing/site-footer";
import { getCurrentUser } from "../session";

/**
 * Public footer for the landing page.
 *
 * The session read compares a Supabase token expiry with the current time, so
 * it can only run at request time. The page renders this component behind a
 * Suspense boundary; the fallback keeps the same box and never shows the
 * sign-in links, so a signed-in visitor does not see them flash.
 */
export async function SiteFooter() {
  await connection();
  const user = await getCurrentUser();
  return <SiteFooterView signedIn={user !== null} />;
}

/** Same box as the resolved footer, so the swap costs no layout shift. */
export function SiteFooterFallback() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2">
          <LogoPlaceholder size={32} />
          <p className="max-w-sm text-sm text-muted">
            Platform karier inklusif dengan rekrutmen berbasis keterampilan.
          </p>
        </div>
        <div className="flex items-center gap-6" aria-hidden="true">
          <span className="min-h-11 w-16" />
          <span className="min-h-11 w-14" />
          <span className="min-h-11 w-12" />
        </div>
      </div>
    </footer>
  );
}
