import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/session";

// Reads the session cookie to decide where to send the visitor, so this route
// cannot be prerendered (Cache Components is enabled).
export const instant = false;

export default async function HomePage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/auth/login");
  }

  if (user.role === "admin") {
    redirect("/admin/users");
  }

  redirect("/dashboard");
}
