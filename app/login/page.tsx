import { redirect } from "next/navigation";

/**
 * Compatibility shim.
 *
 * The legacy MySQL/Prisma + NextAuth login page lived here. Authentication is
 * handled by Supabase Auth now, so this route only forwards old links to the
 * current page.
 */
export default function LegacyLoginPage() {
  redirect("/auth/login");
}
