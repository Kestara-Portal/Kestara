import Link from "next/link";
import { connection } from "next/server";

import { LogoPlaceholder } from "@/components/brand/logo-placeholder";
import type { CurrentUser } from "../session";
import { getCurrentUser } from "../session";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const navLink = `inline-flex min-h-11 items-center rounded-[10px] px-2 text-sm font-medium text-muted transition-colors hover:text-brand sm:px-3 ${focusRing}`;

const primaryLink = `inline-flex min-h-11 items-center rounded-[10px] bg-brand px-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-hover sm:px-4 ${focusRing}`;

/**
 * Public header for the landing page.
 *
 * The session read compares a Supabase token expiry with the current time, so
 * it can only run at request time. The page renders this component behind a
 * Suspense boundary, and the fallback keeps the same height so the header does
 * not shift when the account state arrives.
 */
export async function SiteHeader() {
  await connection();
  const user = await getCurrentUser();
  return <SiteHeaderView user={user} />;
}

/**
 * Presentational half of the header. `user` is the account from the session, or
 * null for a guest. Exported so both states can be rendered from a fixture in a
 * unit test.
 */
export function SiteHeaderView({ user }: { user: CurrentUser | null }) {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <Link
          href="/"
          aria-label="Beranda Kestara"
          className={`flex min-h-11 items-center rounded-[10px] ${focusRing}`}
        >
          <LogoPlaceholder size={32} />
        </Link>

        <nav aria-label="Navigasi utama" className="flex items-center gap-1 sm:gap-2">
          <Link href="/lowongan" className={navLink}>
            Lowongan
          </Link>
          {user ? (
            <Link href="/dashboard" className={primaryLink}>
              Buka dasbor
            </Link>
          ) : (
            <>
              <Link href="/auth/login" className={navLink}>
                Masuk
              </Link>
              <Link href="/auth/register" className={primaryLink}>
                Daftar
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

/** Same box as the resolved header, so the swap costs no layout shift. */
export function SiteHeaderFallback() {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <span className="flex min-h-11 items-center">
          <LogoPlaceholder size={32} />
        </span>
        <div className="flex items-center gap-1 sm:gap-2" aria-hidden="true">
          <span className="min-h-11 w-20" />
          <span className="min-h-11 w-16" />
        </div>
      </div>
    </header>
  );
}
