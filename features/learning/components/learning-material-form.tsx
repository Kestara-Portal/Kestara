"use client";

import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, inputClasses, textareaClasses } from "@/components/ui/form-field";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import { createTrainingMaterialAction } from "../actions";
import {
  LEARNING_BODY_MAX,
  LEARNING_MEDIA_URL_MAX,
  LEARNING_MINUTES_MAX,
  LEARNING_MINUTES_MIN,
  LEARNING_SKILL_TAG_MAX,
  LEARNING_SUMMARY_MAX,
  trainingMaterialSchema,
  trainingMaterialUpdateSchema,
} from "../validations";
import {
  LEARNING_CATEGORY_MAX,
  LEARNING_CONTENT_TYPES,
  contentTypeLabel,
  type LearningContentType,
  type LearningMaterialDetail,
} from "../dto";

type FormValues = {
  title: string;
  summary: string;
  contentType: LearningContentType;
  contentBody: string;
  mediaUrl: string;
  category: string;
  skillTag: string;
  estimatedMinutes: string;
  isPublished: boolean;
};

const EMPTY: FormValues = {
  title: "",
  summary: "",
  contentType: "article",
  contentBody: "",
  mediaUrl: "",
  category: "",
  skillTag: "",
  estimatedMinutes: "",
  isPublished: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseFieldErrors(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function initialValues(material?: LearningMaterialDetail): FormValues {
  if (!material) return EMPTY;
  return {
    title: material.title,
    summary: material.summary,
    contentType: material.contentType,
    contentBody: material.contentBody ?? "",
    mediaUrl: material.mediaUrl ?? "",
    category: material.category ?? "",
    skillTag: material.skillTag ?? "",
    estimatedMinutes: material.estimatedMinutes === null ? "" : String(material.estimatedMinutes),
    isPublished: material.isPublished,
  };
}

export function LearningMaterialForm({
  mode,
  material,
  onSuccess,
  onCancel,
}: {
  mode: "create" | "edit";
  material?: LearningMaterialDetail;
  onSuccess: (message: string) => void;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(material));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const isVideo = values.contentType === "video";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(null);

    const schema = mode === "edit" ? trainingMaterialUpdateSchema : trainingMaterialSchema;
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFeedback("Periksa kembali isian materi Anda.");
      return;
    }
    setFieldErrors({});
    setPending(true);

    let result: { ok: boolean; message: string; fieldErrors: Record<string, string> };
    try {
      if (mode === "edit" && material) {
        const response = await fetch(`/api/admin/learning/${material.id}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(parsed.data),
        });
        let responseBody: unknown = null;
        try {
          responseBody = await response.json();
        } catch {
          responseBody = null;
        }

        if (response.ok) {
          result = {
            ok: true,
            message: "Perubahan materi berhasil disimpan.",
            fieldErrors: {},
          };
        } else {
          const error = isRecord(responseBody) && isRecord(responseBody.error)
            ? responseBody.error
            : {};
          result = {
            ok: false,
            message:
              typeof error.message === "string"
                ? error.message
                : "Perubahan materi belum dapat disimpan. Coba lagi.",
            fieldErrors: parseFieldErrors(error.fieldErrors),
          };
        }
      } else {
        result = await createTrainingMaterialAction(parsed.data);
      }
    } catch (error) {
      console.error("learning material form submit gagal:", error);
      setPending(false);
      setFeedback("Perubahan materi belum dapat disimpan. Periksa koneksi lalu coba lagi.");
      return;
    }
    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      setFeedback(result.message);
      return;
    }

    onSuccess(result.message);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {feedback ? <Alert tone="error">{feedback}</Alert> : null}

      <FormField
        id="title"
        label="Judul materi"
        required
        hint="Singkat dan spesifik, misalnya Menyusun CV untuk seleksi awal."
        error={fieldErrors.title}
      >
        <input
          id="title"
          type="text"
          className={inputClasses}
          value={values.title}
          onChange={(event) => setValues({ ...values, title: event.target.value })}
          aria-invalid={Boolean(fieldErrors.title)}
          aria-describedby={fieldErrors.title ? "title-error" : "title-hint"}
        />
      </FormField>

      <FormField
        id="summary"
        label="Ringkasan"
        required
        hint={`Satu sampai dua kalimat, maksimal ${LEARNING_SUMMARY_MAX} karakter.`}
        error={fieldErrors.summary}
      >
        <textarea
          id="summary"
          rows={2}
          className={textareaClasses}
          value={values.summary}
          onChange={(event) => setValues({ ...values, summary: event.target.value })}
          aria-invalid={Boolean(fieldErrors.summary)}
          aria-describedby={fieldErrors.summary ? "summary-error" : "summary-hint"}
        />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="contentType" label="Jenis konten" required error={fieldErrors.contentType}>
          <select
            id="contentType"
            className={inputClasses}
            value={values.contentType}
            onChange={(event) =>
              setValues({ ...values, contentType: event.target.value as LearningContentType })
            }
            aria-invalid={Boolean(fieldErrors.contentType)}
            aria-describedby={fieldErrors.contentType ? "contentType-error" : undefined}
          >
            {LEARNING_CONTENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {contentTypeLabel(type)}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          id="estimatedMinutes"
          label="Perkiraan durasi (menit)"
          hint={`${LEARNING_MINUTES_MIN} sampai ${LEARNING_MINUTES_MAX}, boleh dikosongkan.`}
          error={fieldErrors.estimatedMinutes}
        >
          <input
            id="estimatedMinutes"
            type="text"
            inputMode="numeric"
            className={inputClasses}
            value={values.estimatedMinutes}
            onChange={(event) => setValues({ ...values, estimatedMinutes: event.target.value })}
            aria-invalid={Boolean(fieldErrors.estimatedMinutes)}
            aria-describedby={
              fieldErrors.estimatedMinutes ? "estimatedMinutes-error" : "estimatedMinutes-hint"
            }
          />
        </FormField>
      </div>

      <FormField
        id="contentBody"
        label="Isi materi"
        required={mode === "edit" || !isVideo}
        hint={
          mode === "edit"
            ? `Teks materi wajib diisi minimal 20 karakter, maksimal ${LEARNING_BODY_MAX} karakter.`
            : isVideo
            ? "Opsional untuk video: catatan atau poin ringkas."
            : `Teks materi, minimal 20 karakter, maksimal ${LEARNING_BODY_MAX} karakter.`
        }
        error={fieldErrors.contentBody}
      >
        <textarea
          id="contentBody"
          rows={8}
          className={textareaClasses}
          value={values.contentBody}
          onChange={(event) => setValues({ ...values, contentBody: event.target.value })}
          aria-invalid={Boolean(fieldErrors.contentBody)}
          aria-describedby={fieldErrors.contentBody ? "contentBody-error" : "contentBody-hint"}
        />
      </FormField>

      <FormField
        id="mediaUrl"
        label="Tautan media"
        required={mode === "edit" || isVideo}
        hint={`Alamat http:// atau https://. Maksimal ${LEARNING_MEDIA_URL_MAX} karakter. YouTube dan Vimeo tampil sebagai video tersemat.`}
        error={fieldErrors.mediaUrl}
      >
        <input
          id="mediaUrl"
          type="url"
          className={inputClasses}
          value={values.mediaUrl}
          onChange={(event) => setValues({ ...values, mediaUrl: event.target.value })}
          aria-invalid={Boolean(fieldErrors.mediaUrl)}
          aria-describedby={fieldErrors.mediaUrl ? "mediaUrl-error" : "mediaUrl-hint"}
        />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="category"
          label="Kategori"
          hint={`Boleh dikosongkan, maksimal ${LEARNING_CATEGORY_MAX} karakter.`}
          error={fieldErrors.category}
        >
          <input
            id="category"
            type="text"
            className={inputClasses}
            value={values.category}
            onChange={(event) => setValues({ ...values, category: event.target.value })}
            aria-invalid={Boolean(fieldErrors.category)}
            aria-describedby={fieldErrors.category ? "category-error" : "category-hint"}
          />
        </FormField>

        <FormField
          id="skillTag"
          label="Tag keterampilan"
          hint={`Boleh dikosongkan, maksimal ${LEARNING_SKILL_TAG_MAX} karakter.`}
          error={fieldErrors.skillTag}
        >
          <input
            id="skillTag"
            type="text"
            className={inputClasses}
            value={values.skillTag}
            onChange={(event) => setValues({ ...values, skillTag: event.target.value })}
            aria-invalid={Boolean(fieldErrors.skillTag)}
            aria-describedby={fieldErrors.skillTag ? "skillTag-error" : "skillTag-hint"}
          />
        </FormField>
      </div>

      <div className="flex min-h-11 items-start gap-3 rounded-[10px] border border-line bg-white px-3.5 py-2.5">
        <input
          id="isPublished"
          type="checkbox"
          className="mt-0.5 h-5 w-5 rounded border-control-border text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          checked={values.isPublished}
          onChange={(event) => setValues({ ...values, isPublished: event.target.checked })}
        />
        <div>
          <label htmlFor="isPublished" className="text-sm font-medium text-foreground">
            Terbitkan sekarang
          </label>
          <p id="isPublished-hint" className="text-xs text-muted">
            Tanpa centang ini materi tersimpan sebagai draf dan belum terlihat oleh pencari kerja.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={pending}>
          {pending
            ? "Menyimpan..."
            : mode === "edit"
              ? "Simpan perubahan"
              : "Simpan materi"}
        </Button>
      </div>
    </form>
  );
}
