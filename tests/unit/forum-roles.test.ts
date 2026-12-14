import { describe, expect, it } from "vitest";

import { canWriteForum } from "@/features/forum";

describe("canWriteForum", () => {
  it("allows the three public roles", () => {
    for (const role of ["jobseeker", "mentor", "recruiter"]) {
      expect(canWriteForum(role)).toBe(true);
    }
  });

  it("denies admin and unknown roles", () => {
    expect(canWriteForum("admin")).toBe(false);
    expect(canWriteForum("")).toBe(false);
    expect(canWriteForum("superuser")).toBe(false);
  });
});