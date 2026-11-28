"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, inputClasses, textareaClasses } from "@/components/ui/form-field";
import { apiRequest } from "@/lib/client/api";
import { profileUpdateSchema } from "@/lib/validations/profile";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

type ProfileFormProps = {
  initial: {
    fullName: string;
    phoneNumber: string;
    bio: string;
    educationLevel: string;
    yearsOfExperience: string;
    experienceSummary: string;
  };
  /** The account email. Shown read-only: it is owned by Supabase Auth. */
  email: string | null;
};

/**
 * Direct-edit profile form.
 *
 * The fields are editable as soon as the page opens; there is no separate edit
 * mode to unlock. The same schema runs here and on the server, so an invalid
 * value never reaches the database.
 */
export function ProfileForm({ initial, email }: ProfileFormProps) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    // Client-side validation (repeated on the server).
    const parsed = profileUpdateSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFeedback({
        tone: "error",
        message: "Periksa kembali kolom yang ditandai sebelum menyimpan.",
      });
      return;
    }
    setFieldErrors({});
    setPending(true);

    const result = await apiRequest<{ profile: unknown }>("/api/profile", {
      method: "PATCH",
      body: {
        fullName: parsed.data.fullName,
        phoneNumber: parsed.data.phoneNumber ?? "",
        bio: parsed.data.bio ?? "",
        educationLevel: parsed.data.educationLevel ?? "",
        yearsOfExperience: parsed.data.yearsOfExperience ?? "",
        experienceSummary: parsed.data.experienceSummary ?? "",
      },
    });

    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fields);
      setFeedback({ tone: "error", message: result.message });
      return;
    }

    setFeedback({ tone: "success", message: "Perubahan profil berhasil disimpan." });
    // Re-render the server-rendered sections so the page shows the saved values.
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <FormField id="fullName" label="Nama lengkap" required error={fieldErrors.fullName}>
          <input
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            className={inputClasses}
            value={values.fullName}
            onChange={(event) => setValues({ ...values, fullName: event.target.value })}
            aria-invalid={Boolean(fieldErrors.fullName)}
            aria-describedby={fieldErrors.fullName ? "fullName-error" : undefined}
            disabled={pending}
          />
        </FormField>

        <FormField
          id="phoneNumber"
          label="Nomor telepon"
          hint="Bersifat privat, tidak ditampilkan ke publik."
          error={fieldErrors.phoneNumber}
        >
          <input
            id="phoneNumber"
            name="phoneNumber"
            type="tel"
            autoComplete="tel"
            className={inputClasses}
            value={values.phoneNumber}
            onChange={(event) => setValues({ ...values, phoneNumber: event.target.value })}
            aria-invalid={Boolean(fieldErrors.phoneNumber)}
            aria-describedby={fieldErrors.phoneNumber ? "phoneNumber-error" : undefined}
            disabled={pending}
          />
        </FormField>
      </div>

      <FormField id="bio" label="Bio singkat" error={fieldErrors.bio}>
        <textarea
          id="bio"
          name="bio"
          rows={4}
          className={textareaClasses}
          value={values.bio}
          onChange={(event) => setValues({ ...values, bio: event.target.value })}
          aria-invalid={Boolean(fieldErrors.bio)}
          aria-describedby={fieldErrors.bio ? "bio-error" : undefined}
          disabled={pending}
        />
      </FormField>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <FormField
          id="educationLevel"
          label="Jenjang pendidikan"
          hint="Contoh: S1 Teknik Informatika."
          error={fieldErrors.educationLevel}
        >
          <input
            id="educationLevel"
            name="educationLevel"
            type="text"
            className={inputClasses}
            value={values.educationLevel}
            onChange={(event) => setValues({ ...values, educationLevel: event.target.value })}
            aria-invalid={Boolean(fieldErrors.educationLevel)}
            aria-describedby={fieldErrors.educationLevel ? "educationLevel-error" : undefined}
            disabled={pending}
          />
        </FormField>

        <FormField
          id="yearsOfExperience"
          label="Lama pengalaman kerja"
          hint="Dalam tahun. Kosongkan jika belum ada."
          error={fieldErrors.yearsOfExperience}
        >
          <input
            id="yearsOfExperience"
            name="yearsOfExperience"
            type="number"
            inputMode="numeric"
            min={0}
            max={80}
            step={1}
            className={inputClasses}
            value={values.yearsOfExperience}
            onChange={(event) => setValues({ ...values, yearsOfExperience: event.target.value })}
            aria-invalid={Boolean(fieldErrors.yearsOfExperience)}
            aria-describedby={fieldErrors.yearsOfExperience ? "yearsOfExperience-error" : undefined}
            disabled={pending}
          />
        </FormField>
      </div>

      <FormField
        id="experienceSummary"
        label="Ringkasan pengalaman"
        hint="Ringkas peran, bidang, dan pencapaian utama."
        error={fieldErrors.experienceSummary}
      >
        <textarea
          id="experienceSummary"
          name="experienceSummary"
          rows={3}
          className={textareaClasses}
          value={values.experienceSummary}
          onChange={(event) => setValues({ ...values, experienceSummary: event.target.value })}
          aria-invalid={Boolean(fieldErrors.experienceSummary)}
          aria-describedby={fieldErrors.experienceSummary ? "experienceSummary-error" : undefined}
          disabled={pending}
        />
      </FormField>

      <div className="rounded-[10px] border border-line bg-slate-50 px-3.5 py-2.5">
        <p className="text-xs font-medium text-muted">Email akun</p>
        <p className="mt-0.5 text-sm font-semibold break-all text-foreground">
          {email ?? "Belum tersedia"}
        </p>
        <p className="mt-1 text-xs text-muted">
          Email dipakai untuk masuk dan tidak dapat diubah dari halaman ini.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button type="submit" loading={pending}>
          {pending ? "Menyimpan..." : "Simpan profil"}
        </Button>
      </div>
    </form>
  );
}
