import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { PasswordModal } from "@/components/profile/password-modal";
import { PortfolioManager } from "@/components/profile/portfolio-manager";
import { ProfileForm } from "@/components/profile/profile-form";
import { SkillsManager } from "@/components/profile/skills-manager";
import { roleLabel } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { PortfolioItemRow, UserSkillRow } from "@/types/database";

export const metadata: Metadata = {
  title: "Profil Saya",
};

interface ProfileRow {
  full_name: string;
  phone_number: string | null;
  bio: string | null;
  education_level: string | null;
  years_of_experience: number | null;
  experience_summary: string | null;
}

/**
 * Profile settings. Every editable field is a live input on first paint, so
 * there is no edit mode to open before typing.
 */
export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileLoading />}>
      <ProfileContent />
    </Suspense>
  );
}

async function ProfileContent() {
  // The session read compares the token expiry with the current time, so the
  // route must render at request time (Cache Components).
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  const supabase = await createClient();
  const [profileResult, skillsResult, portfolioResult] = await Promise.all([
    supabase
      .from("users")
      .select(
        "full_name, phone_number, bio, education_level, years_of_experience, experience_summary",
      )
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("user_skills")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("portfolio_items")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  const loadFailed =
    profileResult.error || !profileResult.data || skillsResult.error || portfolioResult.error;

  if (loadFailed) {
    return (
      <AppShell user={user} title="Profil Saya" activePath="/profile">
        <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
          <div role="alert" className="rounded-[14px] border border-danger bg-white p-5">
            <h1 className="text-lg font-semibold text-foreground">Profil belum dapat dimuat</h1>
            <p className="mt-2 text-sm text-muted">
              Data profil, keahlian, atau portofolio gagal dimuat. Coba muat ulang halaman.
            </p>
            <Link
              href="/profile"
              className="mt-4 inline-flex min-h-11 items-center rounded-[10px] text-sm font-medium text-brand underline decoration-brand/40 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Muat ulang profil
            </Link>
          </div>
        </main>
      </AppShell>
    );
  }

  const profile = profileResult.data as ProfileRow | null;
  const skills = (skillsResult.data ?? []) as UserSkillRow[];
  const portfolio = (portfolioResult.data ?? []) as PortfolioItemRow[];
  const canManageProfessionalData = user.role !== "admin";

  return (
    <AppShell user={user} title="Profil Saya" activePath="/profile">
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <header className="mb-8">
          <h1 className="text-2xl font-bold text-foreground">Profil Saya</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Semua kolom di bawah langsung dapat diketik. Perubahan tersimpan saat Anda menekan
            Simpan profil.
          </p>
          <p className="mt-2 text-sm text-muted">
            <span className="font-semibold text-foreground">{user.fullName}</span>
            {" · "}
            {roleLabel(user.role)}
            {user.email ? ` · ${user.email}` : ""}
          </p>
        </header>

        <div className="space-y-10">
          <section aria-labelledby="profile-info-heading">
            <h2 id="profile-info-heading" className="text-lg font-semibold text-foreground">
              Informasi profil
            </h2>
            <p className="mb-3 mt-0.5 text-sm text-muted">
              Data ini yang dilihat rekruter pada profil publik Anda.
            </p>
            <div className="rounded-[14px] border border-line bg-white p-5">
              <ProfileForm
                email={user.email}
                initial={{
                  fullName: profile?.full_name ?? user.fullName,
                  phoneNumber: profile?.phone_number ?? "",
                  bio: profile?.bio ?? "",
                  educationLevel: profile?.education_level ?? "",
                  yearsOfExperience:
                    profile?.years_of_experience === null ||
                    profile?.years_of_experience === undefined
                      ? ""
                      : String(profile.years_of_experience),
                  experienceSummary: profile?.experience_summary ?? "",
                }}
              />
            </div>
          </section>

          <section aria-labelledby="security-heading">
            <h2 id="security-heading" className="text-lg font-semibold text-foreground">
              Keamanan akun
            </h2>
            <p className="mb-3 mt-0.5 text-sm text-muted">
              Kata sandi dikelola Supabase Auth dan tidak pernah disimpan di tabel profil.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-line bg-white px-5 py-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">Kata sandi</p>
                <p className="mt-0.5 text-sm text-muted">
                  Ganti kata sandi jika Anda menduga akun pernah diakses orang lain.
                </p>
              </div>
              <PasswordModal />
            </div>
          </section>

          {canManageProfessionalData ? (
            <>
              <section aria-labelledby="skills-heading">
                <h2 id="skills-heading" className="text-lg font-semibold text-foreground">
                  Matriks keahlian
                </h2>
                <p className="mb-3 mt-0.5 text-sm text-muted">
                  Keahlian dipakai untuk mencocokkan profil dengan lowongan.
                </p>
                <SkillsManager skills={skills} />
              </section>

              <section aria-labelledby="portfolio-heading">
                <h2 id="portfolio-heading" className="text-lg font-semibold text-foreground">
                  Portofolio
                </h2>
                <p className="mb-3 mt-0.5 text-sm text-muted">
                  Tampilkan hasil kerja nyata yang mendukung keahlian Anda.
                </p>
                <PortfolioManager items={portfolio} />
              </section>
            </>
          ) : (
            <p className="rounded-[14px] border border-line bg-brand-soft px-4 py-3 text-sm text-brand-dark">
              Administrator tidak memerlukan matriks keahlian atau portofolio profesional.
            </p>
          )}
        </div>
      </main>
    </AppShell>
  );
}

function ProfileLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <p role="status" className="text-sm text-muted">
        Memuat profil Anda.
      </p>
    </div>
  );
}
