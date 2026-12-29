import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { IconMessages } from "@/components/ui/icons";
import { AppShell, getCurrentUser } from "@/features/auth/server";

import { canWriteForum } from "../roles";
import { ForumTopicList } from "./forum-topic-list";

export const metadata: Metadata = {
  title: "Komunitas",
};

const ACTIVE_PATH = "/komunitas";

export default async function ForumTopicListView() {
  // The session read compares the Supabase token expiry with the current time,
  // so it must run at request time, not during prerender.
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  return (
    <AppShell user={user} title="Komunitas" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
              <IconMessages className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Komunitas</h1>
              <p className="mt-1 text-sm text-muted">
                Baca topik diskusi dari sesama anggota komunitas Kestara.
              </p>
            </div>
          </div>

          {canWriteForum(user.role) ? (
            <Link
              href="/komunitas/baru"
              className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-brand px-5 text-sm font-medium text-white transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              Buat topik
            </Link>
          ) : null}
        </div>

        <ForumTopicList />
      </main>
    </AppShell>
  );
}