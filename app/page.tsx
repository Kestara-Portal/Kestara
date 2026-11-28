import { redirect } from "next/navigation";
import { connection } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";

// `instant` only opts this segment out of instant-navigation validation; it does
// not stop prerendering. The session read is what forces request-time rendering.
export const instant = false;

export default async function HomePage() {
  // The session read compares the Supabase token expiry with the current time,
  // which cannot be prerendered (Cache Components).
  await connection();
  const user = await getCurrentUser();

  if (!user) {
    redirect("/auth/login");
  }

  if (user.role === "admin") {
    redirect("/admin/users");
  }

  redirect("/dashboard");
}
