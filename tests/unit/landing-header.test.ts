import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteHeaderView } from "@/features/auth/server";

const user = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "pelamar@example.test",
  fullName: "Pelamar Uji",
  role: "jobseeker" as const,
  accountStatus: "active",
};

describe("landing header", () => {
  it("offers sign-in and registration to a guest", () => {
    const html = renderToStaticMarkup(createElement(SiteHeaderView, { user: null }));

    expect(html).toContain('href="/auth/login"');
    expect(html).toContain('href="/auth/register"');
    expect(html).toContain('href="/lowongan"');
    expect(html).not.toContain('href="/dashboard"');
  });

  it("sends a signed-in visitor to the dashboard instead", () => {
    const html = renderToStaticMarkup(createElement(SiteHeaderView, { user }));

    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('href="/lowongan"');
    expect(html).not.toContain('href="/auth/login"');
    expect(html).not.toContain('href="/auth/register"');
  });

  it("names the brand link for assistive technology", () => {
    const html = renderToStaticMarkup(createElement(SiteHeaderView, { user: null }));

    expect(html).toContain('aria-label="Beranda Kestara"');
    expect(html).toContain('aria-label="Navigasi utama"');
  });
});
