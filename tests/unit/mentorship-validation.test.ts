import { describe, expect, it } from "vitest";

import {
  mentorAvailabilityUpdateSchema,
  mentorshipRequestSchema,
  mentorshipSessionUpdateSchema,
} from "@/features/mentorship";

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

describe("mentorAvailabilityUpdateSchema", () => {
  it("accepts valid non-overlapping slots and consecutive slots on the same day", () => {
    expect(
      mentorAvailabilityUpdateSchema.safeParse({
        slots: [
          { dayOfWeek: 1, startTime: "09:00", endTime: "12:00" },
          { dayOfWeek: 1, startTime: "12:00", endTime: "15:00" },
          { dayOfWeek: 3, startTime: "10:00", endTime: "14:00" },
        ],
      }).success,
    ).toBe(true);
  });

  it("accepts an empty array to reset to default availability", () => {
    expect(mentorAvailabilityUpdateSchema.safeParse({ slots: [] }).success).toBe(true);
  });

  it("rejects slots where endTime is equal to or earlier than startTime", () => {
    expect(
      mentorAvailabilityUpdateSchema.safeParse({
        slots: [{ dayOfWeek: 1, startTime: "11:00", endTime: "11:00" }],
      }).success,
    ).toBe(false);
    expect(
      mentorAvailabilityUpdateSchema.safeParse({
        slots: [{ dayOfWeek: 1, startTime: "14:00", endTime: "12:00" }],
      }).success,
    ).toBe(false);
  });

  it("rejects overlapping slots on the same day", () => {
    expect(
      mentorAvailabilityUpdateSchema.safeParse({
        slots: [
          { dayOfWeek: 2, startTime: "09:00", endTime: "12:00" },
          { dayOfWeek: 2, startTime: "11:00", endTime: "14:00" },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects invalid dayOfWeek or malformed time strings", () => {
    expect(
      mentorAvailabilityUpdateSchema.safeParse({
        slots: [{ dayOfWeek: 7, startTime: "09:00", endTime: "12:00" }],
      }).success,
    ).toBe(false);
    expect(
      mentorAvailabilityUpdateSchema.safeParse({
        slots: [{ dayOfWeek: 1, startTime: "9:00", endTime: "12:00" }],
      }).success,
    ).toBe(false);
  });
});

describe("mentorshipSessionUpdateSchema", () => {
  it("accepts valid status updates and mentorNotes", () => {
    expect(
      mentorshipSessionUpdateSchema.safeParse({ status: "approved" }).success,
    ).toBe(true);
    expect(
      mentorshipSessionUpdateSchema.safeParse({ status: "rejected" }).success,
    ).toBe(true);
    expect(
      mentorshipSessionUpdateSchema.safeParse({ status: "completed" }).success,
    ).toBe(true);
    expect(
      mentorshipSessionUpdateSchema.safeParse({
        mentorNotes: "Perbaiki ringkasan pengalaman pada CV.",
      }).success,
    ).toBe(true);
  });

  it("rejects empty payloads, invalid statuses, and blank or oversized notes", () => {
    expect(mentorshipSessionUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      mentorshipSessionUpdateSchema.safeParse({ status: "pending" }).success,
    ).toBe(false);
    expect(
      mentorshipSessionUpdateSchema.safeParse({ status: "cancelled" }).success,
    ).toBe(false);
    expect(
      mentorshipSessionUpdateSchema.safeParse({ mentorNotes: "   " }).success,
    ).toBe(false);
    expect(
      mentorshipSessionUpdateSchema.safeParse({
        mentorNotes: "a".repeat(2001),
      }).success,
    ).toBe(false);
  });
});
