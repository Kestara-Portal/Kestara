import { describe, expect, it } from "vitest";

import { mentorshipRequestSchema } from "@/features/mentorship";

const validRequest = {
  mentorId: "550e8400-e29b-41d4-a716-446655440000",
  date: "2027-01-15",
  time: "09:00",
  topic: "Persiapan wawancara kerja",
};

describe("mentorshipRequestSchema", () => {
  it("accepts a complete request with an hourly slot", () => {
    expect(mentorshipRequestSchema.safeParse(validRequest).success).toBe(true);
  });

  it.each(["mentorId", "date", "time", "topic"] as const)(
    "requires %s",
    (field) => {
      expect(
        mentorshipRequestSchema.safeParse({ ...validRequest, [field]: "" }).success,
      ).toBe(false);
    },
  );

  it("rejects malformed dates, non-hour slots, and whitespace-only topics", () => {
    expect(
      mentorshipRequestSchema.safeParse({ ...validRequest, date: "15-01-2027" }).success,
    ).toBe(false);
    expect(
      mentorshipRequestSchema.safeParse({ ...validRequest, time: "09:30" }).success,
    ).toBe(false);
    expect(
      mentorshipRequestSchema.safeParse({ ...validRequest, topic: "     " }).success,
    ).toBe(false);
  });
});
