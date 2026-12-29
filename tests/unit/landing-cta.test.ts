import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteCtaBand } from "@/components/marketing/site-cta-band";
import { SiteFooterView } from "@/components/marketing/site-footer";

describe("landing call to action", () => {
  it("asks a guest to register or sign in", () => {
    const html = renderToStaticMarkup(createElement(SiteCtaBand, { signedIn: false }));

    expect(html).toContain('href="/auth/register"');
    expect(html).toContain('href="/auth/login"');
    expect(html).toContain("Buat akun dan susun profil kompetensimu");
  });

  it("is removed for a signed-in visitor", () => {
    const html = renderToStaticMarkup(createElement(SiteCtaBand, { signedIn: true }));

    expect(html).toBe("");
  });
});

describe("landing footer", () => {
  it("offers sign-in and registration to a guest", () => {
    const html = renderToStaticMarkup(createElement(SiteFooterView, { signedIn: false }));

    expect(html).toContain('href="/lowongan"');
    expect(html).toContain('href="/auth/login"');
    expect(html).toContain('href="/auth/register"');
  });

  it("drops the sign-in prompt for a signed-in visitor", () => {
    const html = renderToStaticMarkup(createElement(SiteFooterView, { signedIn: true }));

    expect(html).toContain('href="/lowongan"');
    expect(html).not.toContain('href="/auth/login"');
    expect(html).not.toContain('href="/auth/register"');
  });
});
