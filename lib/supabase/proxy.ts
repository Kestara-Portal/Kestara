import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, hasSupabaseEnv } from "./config";
import { JOB_ID_PATTERN, isProtectedPath, jobDetailSegment } from "./routes";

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
 * A streamed page response fixes its status at 200 before `notFound()` runs, so
 * an unknown vacancy would answer 200. Next.js documents this in
 * `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/loading.md`
 * ("Status codes") and recommends checking the id in the proxy, which is what
 * this response is for.
 */
function vacancyNotFoundResponse() {
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>Lowongan tidak ditemukan | Kestara</title>
</head>
<body style="margin:0;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,'Segoe UI',sans-serif">
<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">
<div style="max-width:32rem;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;text-align:center">
<p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#176b62">Kestara</p>
<h1 style="margin:0;font-size:22px">Lowongan tidak ditemukan</h1>
<p style="margin:8px 0 0;font-size:14px;line-height:1.6;color:#475569">Lowongan ini sudah tidak tersedia atau tidak termasuk yang dapat Anda lihat.</p>
<a href="/lowongan" style="display:inline-block;margin-top:20px;padding:12px 20px;border-radius:12px;background:#176b62;color:#ffffff;font-weight:600;text-decoration:none">Lihat lowongan lain</a>
</div>
</div>
</body>
</html>`;

  return new NextResponse(html, {
    status: 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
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
  const isProtected = isProtectedPath(path);

  const redirectTo = (pathname: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = "";
    return NextResponse.redirect(url);
  };

  // Public vacancy detail: answer a real 404 for an id the caller cannot see,
  // before the page streams its 200 response.
  const jobSegment = jobDetailSegment(path);
  if (jobSegment) {
    const { data: visibleJob, error: jobLookupError } = JOB_ID_PATTERN.test(jobSegment)
      ? await supabase.from("jobs").select("id").eq("id", jobSegment).maybeSingle()
      : { data: null, error: null };

    if (jobLookupError) {
      // A lookup failure must not turn a valid vacancy into a 404; the page
      // still reports the outage on its own.
      console.error("proxy: job lookup failed", jobLookupError.code);
    } else if (!visibleJob) {
      return vacancyNotFoundResponse();
    }
  }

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
