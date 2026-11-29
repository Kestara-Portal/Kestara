import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader, SiteHeaderFallback } from "@/features/auth/server";
import {
  VacancyPreview,
  VacancyPreviewFallback,
} from "@/features/vacancies/server";
import { CtaLink } from "@/components/ui/cta-link";
import { SectionLabel } from "@/components/ui/section-label";

export const metadata: Metadata = {
  title: { absolute: "Kestara: Rekrutmen Berbasis Keterampilan" },
  description:
    "Kestara mempertemukan pelamar, mentor, dan perusahaan. Penyaringan awal memakai kode pelamar, matriks kompetensi, dan portofolio, tanpa identitas pelamar.",
};

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const visibleItems = [
  "Kode pelamar",
  "Matriks kompetensi",
  "Portofolio dan ringkasan profil",
  "Skor kecocokan keterampilan",
];

const hiddenItems = ["Nama, foto, dan kontak", "Jenis kelamin dan alamat"];

const applicantSteps = [
  {
    title: "Susun matriks kompetensi dan portofolio",
    detail:
      "Tambahkan keahlian, ringkasan pengalaman, dan contoh pekerjaan. Penilaian jadi berpegang pada bukti kerja, bukan satu daftar keahlian.",
  },
  {
    title: "Lamar lowongan yang sesuai",
    detail:
      "Buka detail lowongan, cek syarat keterampilannya, lalu kirim lamaran langsung dari halaman lowongan.",
  },
  {
    title: "Pantau status lamaran",
    detail:
      "Setiap lamaran punya status yang bisa kamu lihat di dasbor pelamar, dari ditinjau sampai masuk shortlist.",
  },
];

const companySteps = [
  {
    title: "Pasang lowongan dan syarat keterampilannya",
    detail:
      "Tulis peran, lokasi, dan keterampilan yang dibutuhkan. Syarat ini yang dipakai menghitung kecocokan pelamar.",
  },
  {
    title: "Tinjau pelamar tanpa identitas",
    detail:
      "Daftar pelamar tampil dengan kode, matriks kompetensi, dan portofolio. Nama, foto, dan kontak tidak ikut ditampilkan.",
  },
  {
    title: "Susun shortlist dari kecocokan keterampilan",
    detail:
      "Bandingkan kecocokan keterampilan dengan syarat lowongan, lalu pilih pelamar yang layak masuk tahap berikutnya.",
  },
];

function StepList({
  steps,
  headingId,
}: {
  steps: { title: string; detail: string }[];
  headingId: string;
}) {
  return (
    <ol aria-labelledby={headingId} className="mt-5 divide-y divide-line border-t border-line">
      {steps.map((step, index) => (
        <li key={step.title} className="flex gap-4 py-5">
          <span
            aria-hidden="true"
            className="w-6 shrink-0 pt-0.5 text-sm font-medium tabular-nums text-brand"
          >
            {String(index + 1).padStart(2, "0")}
          </span>
          <div className="min-w-0">
            <h3 className="text-balance text-[0.95rem] font-semibold text-foreground">{step.title}</h3>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-muted">{step.detail}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-foreground">
      <a
        href="#konten"
        className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-[10px] focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand ${focusRing}`}
      >
        Lewati ke konten utama
      </a>

      <Suspense fallback={<SiteHeaderFallback />}>
        <SiteHeader />
      </Suspense>

      <main id="konten" tabIndex={-1} className="flex-1 focus:outline-none">
        <section className="mx-auto w-full max-w-6xl px-4 pb-14 pt-14 sm:px-6 sm:pt-20 lg:pb-20">
          <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-16">
            <div className="min-w-0">
              <h1 className="max-w-2xl text-balance text-[2.1rem] font-semibold leading-[1.12] tracking-tight text-foreground sm:text-[2.75rem] lg:text-[3.25rem]">
                Rekrutmen yang menilai keterampilan dan portofolio, bukan nama.
              </h1>

              <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted sm:text-[1.0625rem]">
                Kestara mempertemukan pelamar, mentor, dan perusahaan di satu platform karier.
              </p>
              <p className="mt-3 max-w-xl text-pretty text-base leading-relaxed text-muted sm:text-[1.0625rem]">
                Saat perusahaan menyaring lamaran, identitas pelamar disamarkan. Yang dibaca hanya
                kode pelamar, matriks kompetensi, portofolio, dan kecocokan keterampilan dengan
                syarat lowongan.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <CtaLink href="/lowongan" size="lg">
                  Jelajahi Lowongan
                </CtaLink>
                <CtaLink href="/auth/register" variant="secondary" size="lg">
                  Mulai Sekarang
                </CtaLink>
              </div>
            </div>

            <div className="rounded-[14px] border border-line bg-white p-5 sm:p-6">
              <h2 className="text-sm font-semibold text-foreground">
                Yang dilihat perekrut saat penyaringan
              </h2>

              <div className="mt-5">
                <p className="text-xs font-medium text-muted">Ditampilkan</p>
                <ul className="mt-2 space-y-1.5">
                  {visibleItems.map((item) => (
                    <li key={item} className="text-sm leading-relaxed text-foreground">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 border-t border-line pt-4">
                <p className="text-xs font-semibold text-muted">Tidak ditampilkan</p>
                <ul className="mt-2 space-y-1.5">
                  {hiddenItems.map((item) => (
                    <li key={item} className="text-sm leading-relaxed text-muted">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <p className="mt-5 text-xs leading-relaxed text-muted">
                Daftar pelamar memakai kode, bukan nama. Keputusan tahap awal berdiri di atas isi
                keterampilan dan portofolio.
              </p>
            </div>
          </div>
        </section>

        <Suspense fallback={<VacancyPreviewFallback />}>
          <VacancyPreview />
        </Suspense>

        <section
          aria-labelledby="cara-kerja"
          className="border-t border-line bg-slate-50 py-14 sm:py-16"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <SectionLabel index="02" label="Cara kerja" />
            <h2
              id="cara-kerja"
              className="mt-3 max-w-2xl text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Satu alur rekrutmen, dua sudut pandang
            </h2>
            <p className="mt-3 max-w-2xl text-pretty text-sm leading-relaxed text-muted sm:text-base">
              Pelamar dan perusahaan mengerjakan bagian yang berbeda, dengan aturan penyaringan
              yang sama untuk semua lowongan.
            </p>

            <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-16">
              <div>
                <h3 id="untuk-pelamar" className="text-lg font-semibold text-foreground">
                  Untuk pelamar
                </h3>
                <p className="mt-1 text-sm text-muted">
                  Dari menyusun profil sampai tahu hasil lamaran.
                </p>
                <StepList steps={applicantSteps} headingId="untuk-pelamar" />
              </div>

              <div>
                <h3 id="untuk-perusahaan" className="text-lg font-semibold text-foreground">
                  Untuk perusahaan
                </h3>
                <p className="mt-1 text-sm text-muted">
                  Dari memasang lowongan sampai menentukan shortlist.
                </p>
                <StepList steps={companySteps} headingId="untuk-perusahaan" />
              </div>
            </div>
          </div>
        </section>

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
      </main>

      <SiteFooter />
    </div>
  );
}
