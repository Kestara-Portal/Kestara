import { redirect } from "next/navigation";

/**
 * Compatibility shim.
 *
 * The legacy MySQL/Prisma registration page lived here. Registration is handled
 * by Supabase Auth (server action in lib/auth/actions.ts) now, so this route
 * only forwards old links to the current page.
 */
export default function LegacyRegisterPage() {
  redirect("/auth/register");
}
