"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, inputClasses, textareaClasses } from "@/components/ui/form-field";
import { apiRequest } from "@/lib/client/api";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import {
  DEFAULT_MENTOR_AVAILABILITY,
  MENTORSHIP_DAY_LABELS,
  type ActiveMentor,
} from "../dto";
import { mentorshipRequestSchema, type MentorshipRequestInput } from "../validations";

type Values = { mentorId: string; date: string; time: string; topic: string };
const EMPTY: Values = { mentorId: "", date: "", time: "", topic: "" };

function localDateValue() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function hoursForDay(startTime: string, endTime: string) {
  const startMinutes =
    Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5));
  const endMinutes = Number(endTime.slice(0, 2)) * 60 + Number(endTime.slice(3, 5));
  const firstSlot = Math.ceil(startMinutes / 60) * 60;
  const slots: string[] = [];
  for (let slot = firstSlot; slot + 60 <= endMinutes; slot += 60) {
    slots.push(`${String(Math.floor(slot / 60)).padStart(2, "0")}:00`);
  }
  return slots;
}

function availabilityDescription(mentor: ActiveMentor) {
  const availability = mentor.availability.length
    ? mentor.availability
    : DEFAULT_MENTOR_AVAILABILITY;
  const days = new Map<number, string[]>();
  for (const slot of availability) {
    const times = days.get(slot.dayOfWeek) ?? [];
    times.push(`${slot.startTime}-${slot.endTime}`);
    days.set(slot.dayOfWeek, times);
  }
  const schedule = [...days.entries()]
    .map(([day, times]) => `${MENTORSHIP_DAY_LABELS[day]} ${times.join(", ")}`)
    .join(" · ");
  return mentor.usesDefaultAvailability ? `${schedule} (jadwal default)` : schedule;
}

export function MentorshipRequestForm({ mentors }: { mentors: ActiveMentor[] }) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  const selectedMentor = mentors.find((mentor) => mentor.id === values.mentorId);
  const slots = useMemo(() => {
    if (!selectedMentor || !values.date) return [];
    const date = new Date(`${values.date}T12:00:00`);
    const dayOfWeek = date.getDay();
    const availability = selectedMentor.availability.length
      ? selectedMentor.availability
      : DEFAULT_MENTOR_AVAILABILITY;
    return availability
      .filter((entry) => entry.dayOfWeek === dayOfWeek)
      .flatMap((entry) => hoursForDay(entry.startTime, entry.endTime));
  }, [selectedMentor, values.date]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(null);

    const parsed = mentorshipRequestSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFeedback({ tone: "error", message: "Periksa kembali pilihan jadwal dan topik Anda." });
      return;
    }

    setFieldErrors({});
    setPending(true);
    const result = await apiRequest<{ id: string; status: string }>("/api/mentorship/sessions", {
      method: "POST",
      body: parsed.data satisfies MentorshipRequestInput,
    });
    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fields);
      setFeedback({ tone: "error", message: result.message });
      return;
    }

    setValues(EMPTY);
    setFeedback({
      tone: "success",
      message: "Permintaan bimbingan terkirim dan menunggu persetujuan mentor.",
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {feedback ? (
        <div>
          <Alert tone={feedback.tone}>{feedback.message}</Alert>
          {feedback.tone === "success" ? (
            <Link
              href="/dashboard"
              className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Lihat status di dashboard
            </Link>
          ) : null}
        </div>
      ) : null}

      <FormField
        id="mentorId"
        label="Pilih mentor"
        required
        error={fieldErrors.mentorId}
        hint={mentors.length ? "Jadwal ketersediaan ditampilkan setelah mentor dipilih." : undefined}
      >
        <select
          id="mentorId"
          className={inputClasses}
          value={values.mentorId}
          disabled={mentors.length === 0}
          onChange={(event) =>
            setValues({ ...values, mentorId: event.target.value, time: "" })
          }
          aria-invalid={Boolean(fieldErrors.mentorId)}
          aria-describedby={fieldErrors.mentorId ? "mentorId-error" : "mentorId-hint"}
        >
          <option value="">Pilih mentor</option>
          {mentors.map((mentor) => (
            <option key={mentor.id} value={mentor.id}>
              {mentor.fullName}
            </option>
          ))}
        </select>
      </FormField>

      {selectedMentor ? (
        <div className="rounded-[14px] border border-brand/20 bg-brand-soft/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-dark">
            Ketersediaan {selectedMentor.fullName}
          </p>
          <p className="mt-1 text-sm leading-6 text-foreground">
            {availabilityDescription(selectedMentor)}
          </p>
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="date" label="Tanggal sesi" required error={fieldErrors.date}>
          <input
            id="date"
            type="date"
            min={localDateValue()}
            className={inputClasses}
            value={values.date}
            onChange={(event) => setValues({ ...values, date: event.target.value, time: "" })}
            aria-invalid={Boolean(fieldErrors.date)}
            aria-describedby={fieldErrors.date ? "date-error" : undefined}
          />
        </FormField>

        <FormField
          id="time"
          label="Jam sesi"
          required
          error={fieldErrors.time}
          hint={
            selectedMentor && values.date && slots.length === 0
              ? "Mentor tidak memiliki jadwal tersedia pada tanggal ini."
              : "Sesi berlangsung selama satu jam."
          }
        >
          <select
            id="time"
            className={inputClasses}
            value={values.time}
            disabled={!values.date || slots.length === 0}
            onChange={(event) => setValues({ ...values, time: event.target.value })}
            aria-invalid={Boolean(fieldErrors.time)}
            aria-describedby={fieldErrors.time ? "time-error" : "time-hint"}
          >
            <option value="">Pilih jam</option>
            {slots.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <FormField
        id="topic"
        label="Topik bimbingan karir"
        required
        hint="Ceritakan hal yang ingin Anda diskusikan, minimal 5 karakter."
        error={fieldErrors.topic}
      >
        <textarea
          id="topic"
          rows={4}
          maxLength={1000}
          className={textareaClasses}
          value={values.topic}
          onChange={(event) => setValues({ ...values, topic: event.target.value })}
          aria-invalid={Boolean(fieldErrors.topic)}
          aria-describedby={fieldErrors.topic ? "topic-error" : "topic-hint"}
        />
      </FormField>

      {mentors.length === 0 ? (
        <Alert tone="error">
          Belum ada mentor aktif yang dapat dipilih. Silakan coba kembali nanti.
        </Alert>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" loading={pending} disabled={mentors.length === 0}>
          {pending ? "Mengirim permintaan..." : "Ajukan jadwal"}
        </Button>
      </div>
    </form>
  );
}
