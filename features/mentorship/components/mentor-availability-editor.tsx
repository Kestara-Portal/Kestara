"use client";

import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, inputClasses } from "@/components/ui/form-field";
import { apiRequest } from "@/lib/client/api";

import {
  DEFAULT_MENTOR_AVAILABILITY,
  MENTORSHIP_DAY_LABELS,
  type MentorAvailability,
  type MentorAvailabilitySchedule,
} from "../dto";
import { mentorAvailabilityUpdateSchema } from "../validations";

function formatAvailabilitySummary(schedule: MentorAvailabilitySchedule): string {
  const activeSlots = schedule.slots.length
    ? schedule.slots
    : DEFAULT_MENTOR_AVAILABILITY;
  const byDay = new Map<number, string[]>();
  for (const slot of activeSlots) {
    const list = byDay.get(slot.dayOfWeek) ?? [];
    list.push(`${slot.startTime}-${slot.endTime}`);
    byDay.set(slot.dayOfWeek, list);
  }
  const summary = [...byDay.entries()]
    .map(([day, ranges]) => `${MENTORSHIP_DAY_LABELS[day]} (${ranges.join(", ")})`)
    .join(" · ");

  return schedule.usesDefaultAvailability
    ? `${summary} — jadwal default aktif`
    : summary;
}

export function MentorAvailabilityEditor({
  initialSchedule,
}: {
  initialSchedule: MentorAvailabilitySchedule;
}) {
  const [savedSchedule, setSavedSchedule] =
    useState<MentorAvailabilitySchedule>(initialSchedule);
  const [slots, setSlots] = useState<MentorAvailability[]>(
    initialSchedule.slots.length
      ? initialSchedule.slots
      : DEFAULT_MENTOR_AVAILABILITY.map((slot) => ({ ...slot })),
  );
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  function addSlot() {
    setFeedback(null);
    setSlots((prev) => [
      ...prev,
      { dayOfWeek: 1, startTime: "09:00", endTime: "12:00" },
    ]);
  }

  function removeSlot(index: number) {
    setFeedback(null);
    setSlots((prev) => prev.filter((_, idx) => idx !== index));
  }

  function updateSlot(
    index: number,
    field: keyof MentorAvailability,
    value: string | number,
  ) {
    setFeedback(null);
    setSlots((prev) =>
      prev.map((slot, idx) =>
        idx === index ? { ...slot, [field]: value } : slot,
      ),
    );
  }

  async function saveSlots(nextSlots: MentorAvailability[]) {
    if (pending) return;
    setFeedback(null);

    const parsed = mentorAvailabilityUpdateSchema.safeParse({ slots: nextSlots });
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setFeedback({
        tone: "error",
        message:
          firstIssue?.message ??
          "Periksa kembali slot waktu ketersediaan Anda.",
      });
      return;
    }

    setPending(true);
    const result = await apiRequest<MentorAvailabilitySchedule>(
      "/api/mentorship/availability",
      {
        method: "PUT",
        body: parsed.data,
      },
    );
    setPending(false);

    if (!result.ok) {
      setFeedback({ tone: "error", message: result.message });
      return;
    }

    setSavedSchedule(result.data);
    setSlots(
      result.data.slots.length
        ? result.data.slots
        : DEFAULT_MENTOR_AVAILABILITY.map((slot) => ({ ...slot })),
    );
    setFeedback({
      tone: "success",
      message: result.data.usesDefaultAvailability
        ? "Jadwal dikembalikan ke ketersediaan default (Senin-Jumat 09:00-17:00)."
        : "Slot ketersediaan jadwal berhasil disimpan.",
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void saveSlots(slots);
  }

  return (
    <section
      aria-labelledby="mentor-availability-heading"
      className="rounded-[16px] border border-line bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="mentor-availability-heading"
            className="text-lg font-semibold text-foreground"
          >
            Ketersediaan jadwal mingguan
          </h2>
          <p className="mt-1 text-sm text-muted">
            Atur hari dan rentang jam yang dapat dipilih pencari kerja saat mengajukan sesi.
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={addSlot} disabled={pending}>
          Tambah slot
        </Button>
      </div>

      <div className="mt-4 rounded-[12px] border border-brand/20 bg-brand-soft/50 px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-dark">
          Jadwal aktif saat ini
        </p>
        <p className="mt-1 text-sm text-foreground">
          {formatAvailabilitySummary(savedSchedule)}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

        {slots.length === 0 ? (
          <p className="rounded-[12px] border border-dashed border-line px-4 py-4 text-sm text-muted">
            Belum ada slot khusus. Klik &quot;Tambah slot&quot; atau simpan untuk memakai jadwal default Senin-Jumat 09:00-17:00.
          </p>
        ) : (
          <ul className="space-y-3">
            {slots.map((slot, index) => (
              <li
                key={`${index}-${slot.dayOfWeek}`}
                className="grid gap-3 rounded-[12px] border border-line bg-slate-50/70 p-3 sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-end"
              >
                <FormField id={`availability-day-${index}`} label="Hari">
                  <select
                    id={`availability-day-${index}`}
                    className={inputClasses}
                    value={slot.dayOfWeek}
                    onChange={(event) =>
                      updateSlot(index, "dayOfWeek", Number(event.target.value))
                    }
                    disabled={pending}
                  >
                    {MENTORSHIP_DAY_LABELS.map((label, dayValue) => (
                      <option key={label} value={dayValue}>
                        {label}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField id={`availability-start-${index}`} label="Jam mulai">
                  <input
                    id={`availability-start-${index}`}
                    type="time"
                    className={inputClasses}
                    value={slot.startTime}
                    onChange={(event) =>
                      updateSlot(index, "startTime", event.target.value)
                    }
                    disabled={pending}
                  />
                </FormField>

                <FormField id={`availability-end-${index}`} label="Jam selesai">
                  <input
                    id={`availability-end-${index}`}
                    type="time"
                    className={inputClasses}
                    value={slot.endTime}
                    onChange={(event) =>
                      updateSlot(index, "endTime", event.target.value)
                    }
                    disabled={pending}
                  />
                </FormField>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => removeSlot(index)}
                    disabled={pending}
                    aria-label={`Hapus slot ${MENTORSHIP_DAY_LABELS[slot.dayOfWeek]} ${slot.startTime}-${slot.endTime}`}
                  >
                    Hapus
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          <Button
            type="button"
            variant="ghost"
            onClick={() => void saveSlots([])}
            disabled={pending}
          >
            Reset ke default
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? "Menyimpan jadwal..." : "Simpan ketersediaan"}
          </Button>
        </div>
      </form>
    </section>
  );
}
