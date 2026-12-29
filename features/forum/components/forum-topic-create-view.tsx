import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AppShell, getCurrentUser } from "@/features/auth/server";
import { IconMessages } from "@/components/ui/icons";

import { canWriteForum } from "../roles";
import { ForumTopicForm } from "./forum-topic-form";

export const metadata: Metadata = {
  title: "Buat Topik Diskusi",
};

const ACTIVE_PATH = "/komunitas";

export default async function ForumTopicCreateView() {
  // The session read compares the Supabase token expiry with the current time,
  // so it must run at request time, not during prerender.
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  if (!canWriteForum(user.role)) {
    return (
      <AppShell user={user} title="Buat Topik Diskusi" activePath={ACTIVE_PATH}>
        <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
          <div className="rounded-[14px] border border-line bg-white p-6">
            <h1 className="text-xl font-bold text-foreground">Akses ditolak</h1>
            <p className="mt-2 text-sm text-muted">
              Hanya akun pencari kerja, mentor, atau rekruter yang dapat membuat topik diskusi.
            </p>
            <Link
              href="/dashboard"
              className="mt-4 inline-block text-sm font-medium text-brand underline"
            >
              Kembali ke beranda
            </Link>
          </div>
        </main>
      </AppShell>
    );
  }

  return (
    <AppShell user={user} title="Buat Topik Diskusi" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <IconMessages className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Buat topik diskusi
            </h1>
            <p className="mt-1 text-sm text-muted">
              Bagikan pengalaman, bertanya, atau berdiskusi dengan sesama anggota komunitas.
            </p>
          </div>
        </div>
        <div className="rounded-[14px] border border-line bg-white p-5 sm:p-6">
          <ForumTopicForm />
        </div>
      </main>
    </AppShell>
  );
}