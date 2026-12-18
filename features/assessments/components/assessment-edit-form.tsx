"use client";

import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, inputClasses, textareaClasses } from "@/components/ui/form-field";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import { updateAssessmentAction } from "../actions";
import {
  ASSESSMENT_STATUSES,
  ASSESSMENT_SUGGESTED_CATEGORIES,
  assessmentStatusLabel,
  type AssessmentStatus,
  type AssessmentSummaryDTO,
} from "../dto";
import {
  ASSESSMENT_CATEGORY_MAX,
  ASSESSMENT_DESCRIPTION_MAX,
  ASSESSMENT_DURATION_MAX,
  ASSESSMENT_DURATION_MIN,
  ASSESSMENT_PASSING_SCORE_MAX,
  ASSESSMENT_PASSING_SCORE_MIN,
  ASSESSMENT_SKILL_TAG_MAX,
  ASSESSMENT_TITLE_MAX,
  updateAssessmentSchema,
} from "../validations";

type EditFormValues = {
  title: string;
  category: string;
  skillTag: string;
  description: string;
  durationMinutes: string;
  passingScore: string;
  status: AssessmentStatus;
};

function toInitialValues(assessment: AssessmentSummaryDTO): EditFormValues {
  return {
    title: assessment.title,
    category: assessment.category,
    skillTag: assessment.skillTag ?? "",
    description: assessment.description,
    durationMinutes:
      assessment.durationMinutes === null ? "" : String(assessment.durationMinutes),
    passingScore: String(assessment.passingScore),
    status: assessment.status,
  };
}

export function AssessmentEditForm({
  assessment,
  onSuccess,
  onCancel,
}: {
  assessment: AssessmentSummaryDTO;
  onSuccess: (message: string) => void;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<EditFormValues>(() => toInitialValues(assessment));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(null);

    const parsed = updateAssessmentSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFeedback("Periksa kembali pembaruan deskripsi dan pengaturan tes Anda.");
      return;
    }

    if (parsed.data.status === "published" && assessment.questionCount === 0) {
      setFieldErrors({
        status: "Tes berstatus Terbit wajib memiliki minimal 1 soal valid di bank soal.",
      });
      setFeedback("Tambahkan minimal 1 soal terlebih dahulu sebelum menerbitkan tes ini.");
      return;
    }

    setFieldErrors({});
    setPending(true);

    const result = await updateAssessmentAction(assessment.id, parsed.data);
    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      setFeedback(result.message);
      return;
    }

    onSuccess(result.message);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {feedback ? <Alert tone="error">{feedback}</Alert> : null}

      <FormField
        id={`edit-description-${assessment.id}`}
        label="Deskripsi tes keterampilan"
        required
        hint={`Perbarui panduan, cakupan kompetensi, atau instruksi pengujian (maks. ${ASSESSMENT_DESCRIPTION_MAX} karakter).`}
        error={fieldErrors.description}
      >
        <textarea
          id={`edit-description-${assessment.id}`}
          rows={3}
          className={textareaClasses}
          value={values.description}
          onChange={(event) => setValues({ ...values, description: event.target.value })}
          aria-invalid={Boolean(fieldErrors.description)}
          aria-describedby={
            fieldErrors.description
              ? `edit-description-${assessment.id}-error`
              : `edit-description-${assessment.id}-hint`
          }
        />
      </FormField>

      <FormField
        id={`edit-title-${assessment.id}`}
        label="Judul tes"
        required
        hint={`Maksimal ${ASSESSMENT_TITLE_MAX} karakter.`}
        error={fieldErrors.title}
      >
        <input
          id={`edit-title-${assessment.id}`}
          type="text"
          className={inputClasses}
          value={values.title}
          onChange={(event) => setValues({ ...values, title: event.target.value })}
          aria-invalid={Boolean(fieldErrors.title)}
          aria-describedby={
            fieldErrors.title
              ? `edit-title-${assessment.id}-error`
              : `edit-title-${assessment.id}-hint`
          }
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id={`edit-category-${assessment.id}`}
          label="Kategori tes"
          required
          hint={`Maksimal ${ASSESSMENT_CATEGORY_MAX} karakter.`}
          error={fieldErrors.category}
        >
          <input
            id={`edit-category-${assessment.id}`}
            type="text"
            list={`edit-category-list-${assessment.id}`}
            className={inputClasses}
            value={values.category}
            onChange={(event) => setValues({ ...values, category: event.target.value })}
            aria-invalid={Boolean(fieldErrors.category)}
            aria-describedby={
              fieldErrors.category
                ? `edit-category-${assessment.id}-error`
                : `edit-category-${assessment.id}-hint`
            }
          />
          <datalist id={`edit-category-list-${assessment.id}`}>
            {ASSESSMENT_SUGGESTED_CATEGORIES.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </FormField>

        <FormField
          id={`edit-skill-tag-${assessment.id}`}
          label="Tag keterampilan"
          hint={`Boleh dikosongkan, maksimal ${ASSESSMENT_SKILL_TAG_MAX} karakter.`}
          error={fieldErrors.skillTag}
        >
          <input
            id={`edit-skill-tag-${assessment.id}`}
            type="text"
            className={inputClasses}
            value={values.skillTag}
            onChange={(event) => setValues({ ...values, skillTag: event.target.value })}
            aria-invalid={Boolean(fieldErrors.skillTag)}
            aria-describedby={
              fieldErrors.skillTag
                ? `edit-skill-tag-${assessment.id}-error`
                : `edit-skill-tag-${assessment.id}-hint`
            }
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          id={`edit-duration-${assessment.id}`}
          label="Durasi tes (menit)"
          hint={`${ASSESSMENT_DURATION_MIN}-${ASSESSMENT_DURATION_MAX}, boleh kosong.`}
          error={fieldErrors.durationMinutes}
        >
          <input
            id={`edit-duration-${assessment.id}`}
            type="text"
            inputMode="numeric"
            className={inputClasses}
            value={values.durationMinutes}
            onChange={(event) => setValues({ ...values, durationMinutes: event.target.value })}
            aria-invalid={Boolean(fieldErrors.durationMinutes)}
            aria-describedby={
              fieldErrors.durationMinutes
                ? `edit-duration-${assessment.id}-error`
                : `edit-duration-${assessment.id}-hint`
            }
          />
        </FormField>

        <FormField
          id={`edit-passing-score-${assessment.id}`}
          label="Skor minimum lulus"
          required
          hint={`${ASSESSMENT_PASSING_SCORE_MIN} sampai ${ASSESSMENT_PASSING_SCORE_MAX}.`}
          error={fieldErrors.passingScore}
        >
          <input
            id={`edit-passing-score-${assessment.id}`}
            type="text"
            inputMode="numeric"
            className={inputClasses}
            value={values.passingScore}
            onChange={(event) => setValues({ ...values, passingScore: event.target.value })}
            aria-invalid={Boolean(fieldErrors.passingScore)}
            aria-describedby={
              fieldErrors.passingScore
                ? `edit-passing-score-${assessment.id}-error`
                : `edit-passing-score-${assessment.id}-hint`
            }
          />
        </FormField>

        <FormField
          id={`edit-status-${assessment.id}`}
          label="Status publikasi"
          required
          hint="Terbit memerlukan minimal 1 soal valid."
          error={fieldErrors.status}
        >
          <select
            id={`edit-status-${assessment.id}`}
            className={inputClasses}
            value={values.status}
            onChange={(event) =>
              setValues({ ...values, status: event.target.value as AssessmentStatus })
            }
            aria-invalid={Boolean(fieldErrors.status)}
            aria-describedby={
              fieldErrors.status
                ? `edit-status-${assessment.id}-error`
                : `edit-status-${assessment.id}-hint`
            }
          >
            {ASSESSMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {assessmentStatusLabel(status)}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <div className="flex flex-wrap justify-end gap-3 pt-1">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={pending}>
          {pending ? "Menyimpan..." : "Simpan Pembaruan Tes"}
        </Button>
      </div>
    </form>
  );
}
