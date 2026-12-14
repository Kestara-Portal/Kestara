import { describe, expect, it } from "vitest";

import type { CurrentUser } from "@/features/auth/server";
import {
  CANCELLATION_REASON_MAX,
  MENTORSHIP_CANCELLED_NOTIFICATION_TYPE,
  canCancelSessionAt,
  canCancelSessionStatus,
  canSoftDeleteSessionStatus,
  getCancellationNotificationRecipient,
  isSessionParticipant,
  validateCancelSession,
  validateSessionId,
} from "@/features/mentorship";
import {
  cancelMentorshipSession,
  softDeleteMentorshipSession,
  type MentorshipActionDeps,
} from "@/features/mentorship/server";
import { AppError } from "@/lib/utils/errors";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const JOBSEEKER_ID = "22222222-2222-4222-8222-222222222222";
const MENTOR_ID = "33333333-3333-4333-8333-333333333333";
const OTHER_USER_ID = "44444444-4444-4444-8444-444444444444";

function makeUser(
  id: string,
  role: CurrentUser["role"],
): CurrentUser {
  return {
    id,
    email: `${role}@kestara.test`,
    role,
    fullName: `Test ${role}`,
    accountStatus: "active",
  };
}

describe("KP-112 mentorship validations", () => {
  it("validates session UUID", () => {
    expect(validateSessionId("")).toBe("ID sesi bimbingan wajib diisi.");
    expect(validateSessionId("not-a-uuid")).toBe(
      "Format ID sesi bimbingan tidak valid.",
    );
    expect(validateSessionId(SESSION_ID)).toBeNull();
  });

  it("normalizes optional cancellation reason and enforces max length", () => {
    expect(validateCancelSession(undefined)).toEqual({
      success: true,
      data: { reason: null },
    });
    expect(validateCancelSession({ reason: "   " })).toEqual({
      success: true,
      data: { reason: null },
    });
    expect(validateCancelSession({ reason: "  Berhalangan hadir  " })).toEqual({
      success: true,
      data: { reason: "Berhalangan hadir" },
    });

    const maxReason = "a".repeat(CANCELLATION_REASON_MAX);
    expect(validateCancelSession({ reason: maxReason })).toEqual({
      success: true,
      data: { reason: maxReason },
    });

    const tooLong = validateCancelSession({
      reason: "a".repeat(CANCELLATION_REASON_MAX + 1),
    });
    expect(tooLong.success).toBe(false);
  });

  it("enforces cancellable and soft-deletable status rules", () => {
    expect(canCancelSessionStatus("requested")).toBe(true);
    expect(canCancelSessionStatus("pending")).toBe(true);
    expect(canCancelSessionStatus("approved")).toBe(true);
    expect(canCancelSessionStatus("rejected")).toBe(false);
    expect(canCancelSessionStatus("cancelled")).toBe(false);
    expect(canCancelSessionStatus("completed")).toBe(false);

    expect(canSoftDeleteSessionStatus("cancelled")).toBe(true);
    expect(canSoftDeleteSessionStatus("rejected")).toBe(true);
    expect(canSoftDeleteSessionStatus("requested")).toBe(false);
    expect(canSoftDeleteSessionStatus("approved")).toBe(false);
    expect(canSoftDeleteSessionStatus("completed")).toBe(false);
  });

  it("rejects cancellation at or after scheduled_start", () => {
    const now = new Date("2026-12-10T10:00:00.000Z");

    expect(canCancelSessionAt("requested", "2026-12-10T10:00:01.000Z", now)).toBe(
      true,
    );
    expect(canCancelSessionAt("approved", "2026-12-10T10:00:00.000Z", now)).toBe(
      false,
    );
    expect(canCancelSessionAt("approved", "2026-12-10T09:59:59.000Z", now)).toBe(
      false,
    );
  });

  it("routes cancellation notifications to the counterparty only", () => {
    const participants = { jobseekerId: JOBSEEKER_ID, mentorId: MENTOR_ID };

    expect(isSessionParticipant(participants, JOBSEEKER_ID)).toBe(true);
    expect(isSessionParticipant(participants, MENTOR_ID)).toBe(true);
    expect(isSessionParticipant(participants, OTHER_USER_ID)).toBe(false);

    expect(
      getCancellationNotificationRecipient(participants, MENTOR_ID),
    ).toBe(JOBSEEKER_ID);
    expect(
      getCancellationNotificationRecipient(participants, JOBSEEKER_ID),
    ).toBe(MENTOR_ID);
    expect(
      getCancellationNotificationRecipient(participants, OTHER_USER_ID),
    ).toBeNull();
  });
});

describe("KP-112 mentorship service, authorization, and concurrency", () => {
  it("rejects non-jobseeker and non-mentor roles before calling RPC", async () => {
    let called = false;
    const deps: MentorshipActionDeps = {
      async callCancelRpc() {
        called = true;
        return { data: null, error: null };
      },
      async callSoftDeleteRpc() {
        called = true;
        return { data: null, error: null };
      },
    };

    const recruiter = makeUser(OTHER_USER_ID, "recruiter");
    await expect(
      cancelMentorshipSession(SESSION_ID, recruiter, { reason: null }, deps),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    await expect(
      softDeleteMentorshipSession(SESSION_ID, recruiter, deps),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    expect(called).toBe(false);
  });

  it("rejects suspended and deactivated accounts before calling RPC", async () => {
    let called = false;
    const deps: MentorshipActionDeps = {
      async callCancelRpc() {
        called = true;
        return { data: null, error: null };
      },
      async callSoftDeleteRpc() {
        called = true;
        return { data: null, error: null };
      },
    };

    const suspended: CurrentUser = {
      ...makeUser(JOBSEEKER_ID, "jobseeker"),
      accountStatus: "suspended",
    };
    const deactivated: CurrentUser = {
      ...makeUser(MENTOR_ID, "mentor"),
      accountStatus: "deactivated",
    };

    await expect(
      cancelMentorshipSession(SESSION_ID, suspended, { reason: null }, deps),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    await expect(
      softDeleteMentorshipSession(SESSION_ID, deactivated, deps),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    expect(called).toBe(false);
  });

  it("maps RPC errors including SQLSTATE 42501 to expected HTTP statuses", async () => {
    const jobseeker = makeUser(JOBSEEKER_ID, "jobseeker");
    const makeErrorDeps = (
      error: { code?: string; message?: string },
    ): MentorshipActionDeps => ({
      async callCancelRpc() {
        return { data: null, error };
      },
      async callSoftDeleteRpc() {
        return { data: null, error };
      },
    });

    await expect(
      cancelMentorshipSession(
        SESSION_ID,
        jobseeker,
        { reason: null },
        makeErrorDeps({ code: "42501", message: "permission denied" }),
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    await expect(
      cancelMentorshipSession(
        SESSION_ID,
        jobseeker,
        { reason: null },
        makeErrorDeps({ message: "NOT_FOUND" }),
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });

    await expect(
      cancelMentorshipSession(
        SESSION_ID,
        jobseeker,
        { reason: null },
        makeErrorDeps({ message: "CONFLICT_PAST_START" }),
      ),
    ).rejects.toMatchObject({ code: "CONFLICT_PAST_START", status: 409 });

    await expect(
      softDeleteMentorshipSession(
        SESSION_ID,
        jobseeker,
        makeErrorDeps({ message: "CONFLICT_STATUS" }),
      ),
    ).rejects.toMatchObject({ code: "CONFLICT_STATUS", status: 409 });
  });

  it("allows only one winner on concurrent cancellations and sends one notification", async () => {
    let status: "approved" | "cancelled" = "approved";
    let deletedAt: string | null = null;
    const notifications: Array<{ userId: string; type: string }> = [];

    const atomicDeps = (actorId: string): MentorshipActionDeps => ({
      async callCancelRpc(sessionId, reason) {
        if (status !== "approved" || deletedAt !== null) {
          return { data: null, error: { message: "CONFLICT_STATUS" } };
        }
        status = "cancelled";
        const cancelledAt = "2026-12-07T03:00:00.000Z";
        const recipient = getCancellationNotificationRecipient(
          { jobseekerId: JOBSEEKER_ID, mentorId: MENTOR_ID },
          actorId,
        );
        if (recipient) {
          notifications.push({
            userId: recipient,
            type: MENTORSHIP_CANCELLED_NOTIFICATION_TYPE,
          });
        }
        return {
          data: {
            id: sessionId,
            status: "cancelled",
            cancelledAt,
            cancelledBy: actorId,
            cancellationReason: reason,
          },
          error: null,
        };
      },
      async callSoftDeleteRpc(sessionId) {
        if (deletedAt !== null) {
          return { data: null, error: { message: "CONFLICT_ALREADY_DELETED" } };
        }
        if (status !== "cancelled") {
          return { data: null, error: { message: "CONFLICT_STATUS" } };
        }
        deletedAt = "2026-12-07T03:05:00.000Z";
        return {
          data: {
            id: sessionId,
            status,
            deletedAt,
            deletedBy: actorId,
          },
          error: null,
        };
      },
    });

    const mentor = makeUser(MENTOR_ID, "mentor");
    const jobseeker = makeUser(JOBSEEKER_ID, "jobseeker");

    const results = await Promise.allSettled([
      cancelMentorshipSession(
        SESSION_ID,
        mentor,
        { reason: "Sakit mendadak" },
        atomicDeps(mentor.id),
      ),
      cancelMentorshipSession(
        SESSION_ID,
        jobseeker,
        { reason: "Bentrok" },
        atomicDeps(jobseeker.id),
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      AppError,
    );
    expect(notifications).toEqual([
      {
        userId: JOBSEEKER_ID,
        type: MENTORSHIP_CANCELLED_NOTIFICATION_TYPE,
      },
    ]);

    const deleteResult = await softDeleteMentorshipSession(
      SESSION_ID,
      jobseeker,
      atomicDeps(jobseeker.id),
    );
    expect(deleteResult.deletedBy).toBe(JOBSEEKER_ID);
    expect(notifications).toHaveLength(1);
  });
});
