import Link from "next/link";

import type { AdminOverview } from "@/lib/services/dashboard";

import { Panel, Stat, StatRow } from "./stat";

const rowLink =
  "inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-brand underline decoration-brand/40 underline-offset-4 transition-colors hover:text-brand-dark hover:decoration-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

/**
 * Admin dashboard: platform totals plus the two consoles an admin works in.
 * "Menunggu verifikasi" is emphasised because it is the only number that asks
 * for action; the rest are context.
 */
export function AdminOverviewView({ overview }: { overview: AdminOverview }) {
  const { totalUsers, totalCompanies, pendingVerifications, publishedJobs } = overview;

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">Ringkasan platform</h1>
        <p className="mt-1 text-sm text-muted">
          Angka di bawah dihitung langsung dari basis data saat halaman dibuka.
        </p>
      </header>

      <StatRow columns={4}>
        <Stat label="Total pengguna" value={totalUsers} />
        <Stat label="Perusahaan terdaftar" value={totalCompanies} />
        <Stat
          label="Menunggu verifikasi"
          value={pendingVerifications}
          hint="Keanggotaan perusahaan"
          emphasis={pendingVerifications > 0}
        />
        <Stat label="Lowongan terbit" value={publishedJobs} />
      </StatRow>

      <Panel
        id="pintasan-admin"
        title="Pintasan pengelolaan"
        description="Dua konsol yang dipakai untuk memoderasi platform."
      >
        <ul className="divide-y divide-line">
          <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Perusahaan mitra</p>
              <p className="text-xs text-muted">
                Tinjau profil perusahaan dan verifikasi keanggotaan rekruter.
              </p>
            </div>
            <Link href="/admin/companies" className={rowLink}>
              Kelola perusahaan
            </Link>
          </li>
          <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Akun pengguna</p>
              <p className="text-xs text-muted">
                Nonaktifkan akun yang melanggar ketentuan komunitas.
              </p>
            </div>
            <Link href="/admin/users" className={rowLink}>
              Kelola pengguna
            </Link>
          </li>
        </ul>
      </Panel>
    </div>
  );
}
