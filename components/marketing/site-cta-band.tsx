import Link from "next/link";

import { CtaLink } from "@/components/ui/cta-link";

/**
 * Closing call to action on the landing page. Visitors who are not signed in
 * get the register and sign-in prompt. Account holders already have a dashboard
 * to open, so the prompt is removed instead of repeated.
 */
export function SiteCtaBand({ signedIn }: { signedIn: boolean }) {
  if (signedIn) return null;

  return (
    <section aria-labelledby="mulai" className="bg-brand">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-14 sm:px-6 sm:py-16 md:flex-row md:items-end md:justify-between">
        <div className="max-w-xl">
          <h2
            id="mulai"
            className="text-balance text-2xl font-semibold tracking-tight text-white sm:text-3xl"
          >
            Buat akun dan susun profil kompetensimu
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white sm:text-base">
            Pilih peran pelamar, mentor, atau perusahaan saat mendaftar. Setelah akun aktif,
            matriks kompetensi dan portofolio bisa dilengkapi kapan saja.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <CtaLink href="/auth/register" variant="on-brand" size="lg">
            Daftar
          </CtaLink>
          <Link
            href="/auth/login"
            className="inline-flex min-h-12 items-center justify-center rounded-[10px] border border-white/70 px-6 text-[0.95rem] font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Masuk ke akun
          </Link>
        </div>
      </div>
    </section>
  );
}
