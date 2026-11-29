import Link from "next/link";

import { LogoPlaceholder } from "@/components/brand/logo-placeholder";

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const footerLink = `inline-flex min-h-11 items-center rounded-[10px] text-sm font-medium text-muted transition-colors hover:text-brand ${focusRing}`;

/**
 * Footer links only point at screens that exist for a visitor: the vacancy
 * list and the two auth screens. No legal or company pages are listed before
 * they are written.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2">
          <LogoPlaceholder size={32} />
          <p className="max-w-sm text-sm text-muted">
            Platform karier inklusif dengan rekrutmen berbasis keterampilan.
          </p>
        </div>

        <nav aria-label="Navigasi footer" className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <Link href="/lowongan" className={footerLink}>
            Lowongan
          </Link>
          <Link href="/auth/login" className={footerLink}>
            Masuk
          </Link>
          <Link href="/auth/register" className={footerLink}>
            Daftar
          </Link>
        </nav>
      </div>
    </footer>
  );
}
