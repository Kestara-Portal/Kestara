import Link from "next/link";
import type { ReactNode } from "react";

import type { CurrentUser } from "../session";

type AppShellProps = {
  /**
   * The signed-in account, or `null` for a guest. The vacancy list and a
   * vacancy detail render for visitors without a session, so the shell swaps
   * the app navigation for a header with Masuk / Daftar.
   */
  user: CurrentUser | null;
  title: string;
  activePath: string;
  children: ReactNode;
};

type SidebarItem = {
  href?: string;
  label: string;
};

function getSidebarItems(role: CurrentUser["role"]): SidebarItem[] {
  const items: SidebarItem[] = [{ href: "/dashboard", label: "Beranda" }];

  if (role === "jobseeker") {
    items.push(
      { href: "/mentorship/request", label: "Ajukan Bimbingan" },
      { href: "/profile", label: "Edit Profil" },
      { href: "/lowongan", label: "Lowongan Pekerjaan" },
      { href: "/learning", label: "Materi Belajar" },
      { href: "/assessments", label: "Asesmen Karier" },
      { href: "/dashboard/jobseeker/applications", label: "Lamaran Saya" },
    );
  }

  if (role === "mentor") {
    items.push(
      { href: "/mentorship/sessions", label: "Permintaan Mentorship" },
      { href: "/profile", label: "Edit Profil" },
      { href: "/lowongan", label: "Lowongan Pekerjaan" },
    );
  }

  if (role === "recruiter") {
    items.push(
      { href: "/profile", label: "Edit Profil" },
      { href: "/lowongan", label: "Lowongan Pekerjaan" },
      { href: "/jobs/new", label: "Buat Lowongan" },
      { href: "/dashboard/company/register", label: "Daftarkan Perusahaan" },
      { href: "/recruiter/applications", label: "Kelola Lamaran" },
    );
  }

  if (role === "admin") {
    items.push(
      { href: "/profile", label: "Edit Profil" },
      { href: "/lowongan", label: "Lowongan Pekerjaan" },
      { href: "/admin/users", label: "Kelola Pengguna" },
      { href: "/admin/companies", label: "Kelola Perusahaan" },
      { href: "/admin/learning", label: "Kelola Materi" },
      { href: "/admin/assessments", label: "Kelola Asesmen" },
    );
  }

  if (role === "mentor" || role === "recruiter") {
    items.push({ label: "Asesmen Karier" });
  }

  items.push({ href: "/komunitas", label: "Komunitas" });

  return items;
}

function NavigationLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={
        active
          ? "flex min-h-11 items-center rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          : "flex min-h-11 items-center rounded-xl px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-brand/10 hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      }
    >
      {children}
    </Link>
  );
}

/**
 * Shell for visitors without a session.
 *
 * It carries no app navigation on purpose: a guest cannot open the dashboard,
 * the profile or the recruiter console, so those links are not rendered at all
 * instead of being shown disabled. The two controls it does show both lead to
 * pages that exist.
 */
function SignedOutShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 font-sans text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/"
              aria-label="Beranda Kestara"
              className="flex min-h-11 items-center gap-1.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span className="text-2xl" aria-hidden="true">
                🧩
              </span>
              <span className="text-xl font-extrabold tracking-tight text-slate-900">
                Kestara
              </span>
            </Link>
            <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
              /
            </span>
            <span className="hidden truncate text-xs font-semibold text-slate-600 sm:inline">
              {title}
            </span>
          </div>

          <nav aria-label="Akun" className="flex shrink-0 items-center gap-2">
            <Link
              href="/auth/login"
              className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Masuk
            </Link>
            <Link
              href="/auth/register"
              className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Daftar
            </Link>
          </nav>
        </div>
      </header>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function AppShell({ user, title, activePath, children }: AppShellProps) {
  if (!user) {
    return <SignedOutShell title={title}>{children}</SignedOutShell>;
  }

  const navItems = getSidebarItems(user.role);
  const clickableItems = navItems.filter(
    (item): item is { href: string; label: string } => Boolean(item.href),
  );

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans text-slate-800">
      {/* SIDEBAR DESKTOP */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-6 md:flex">
        <div>
          <Link
            href="/dashboard"
            aria-label="Beranda Kestara"
            className="mb-10 flex items-center gap-1.5 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span className="text-3xl" aria-hidden="true">
              🧩
            </span>
            <span className="text-2xl font-extrabold tracking-tight text-slate-900">
              Kestara
            </span>
          </Link>

          <nav className="space-y-1" aria-label="Navigasi utama">
            {navItems.map((item) =>
              item.href ? (
                <NavigationLink
                  key={item.href}
                  href={item.href}
                  active={activePath === item.href}
                >
                  {item.label}
                </NavigationLink>
              ) : (
                <div
                  key={item.label}
                  title="Segera hadir"
                  className="cursor-not-allowed rounded-xl px-4 py-2.5 text-sm font-medium text-slate-400"
                >
                  {item.label}
                </div>
              ),
            )}
          </nav>
        </div>

        <form action="/auth/logout" method="post">
          <button
            type="submit"
            className="w-full cursor-pointer rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-brand"
          >
            Keluar
          </button>
        </form>
      </aside>

      {/* KONTEN UTAMA */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Bar atas untuk layar kecil (sidebar disembunyikan) */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/dashboard"
              aria-label="Beranda Kestara"
              className="flex items-center gap-1.5"
            >
              <span className="text-2xl" aria-hidden="true">
                🧩
              </span>
              <span className="text-xl font-extrabold tracking-tight text-slate-900">
                Kestara
              </span>
            </Link>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="truncate text-xs font-semibold text-slate-600">{title}</span>
          </div>
          <form action="/auth/logout" method="post">
            <button
              type="submit"
              className="cursor-pointer rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-brand"
            >
              Keluar
            </button>
          </form>
        </header>

        <div className="min-w-0 flex-1 pb-20 md:pb-0">{children}</div>

        {/* Navigasi bawah untuk layar kecil */}
        <nav
          className="fixed inset-x-0 bottom-0 z-40 flex min-h-16 items-center justify-around border-t border-slate-200 bg-white px-2 py-2 md:hidden"
          aria-label="Navigasi utama"
        >
          {clickableItems.slice(0, 4).map((item) => {
            const active = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "inline-flex min-h-11 items-center rounded-xl bg-brand px-3 py-2 text-xs font-semibold text-white"
                    : "inline-flex min-h-11 items-center rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-brand/10 hover:text-brand"
                }
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
