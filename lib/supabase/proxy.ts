import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, hasSupabaseEnv } from "./config";

/**
 * Paths that require a role, not just a session. Keep this in sync with the
 * page-level guards: the proxy is defence in depth, not the only check.
 */
const ROLE_GATES: ReadonlyArray<{ prefix: string; roles: readonly string[] }> = [
  { prefix: "/admin", roles: ["admin"] },
  { prefix: "/recruiter", roles: ["recruiter", "admin"] },
];

function requiredRolesFor(path: string): readonly string[] | null {
  const gate = ROLE_GATES.find(
    (entry) => path === entry.prefix || path.startsWith(`${entry.prefix}/`),
  );
  return gate ? gate.roles : null;
}

/**
 * Refreshes the Supabase auth session on each request and forwards updated
 * cookies. Returns an unmodified response when Supabase is not configured so
 * that the legacy app still runs without Supabase environment variables.
 */
export async function updateSession(request: NextRequest) {
  if (!hasSupabaseEnv()) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Do not remove: this refreshes expired tokens and keeps the session alive.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Route protection (defense in depth; pages also verify the session).
  const path = request.nextUrl.pathname;
  const isProtected =
    path === "/profile" ||
    path.startsWith("/jobs/new") ||
    path.startsWith("/dashboard") ||
    path.startsWith("/admin") ||
    path.startsWith("/recruiter");

  const redirectTo = (pathname: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = "";
    return NextResponse.redirect(url);
  };

  if (!user) {
    return isProtected ? redirectTo("/auth/login") : response;
  }

  // Role-gated areas: /admin (admin) and /recruiter (recruiter, admin).
  const requiredRoles = requiredRolesFor(path);
  if (!requiredRoles) return response;

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("role, account_status")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    // A lookup failure must not lock every admin out of the console; the page
    // level guards still reject the request.
    console.error("proxy: role lookup failed", profileError.code);
    return response;
  }

  // Missing profile, deactivated account or an unrecognized role: no access.
  if (!profile || profile.account_status !== "active" || typeof profile.role !== "string") {
    return redirectTo("/auth/login");
  }

  if (!requiredRoles.includes(profile.role)) {
    return redirectTo("/dashboard");
  }

  return response;
}
