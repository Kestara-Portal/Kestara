"use client";

import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, inputClasses, textareaClasses } from "@/components/ui/form-field";
import { apiRequest } from "@/lib/client/api";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import {
  FORUM_BODY_MAX,
  FORUM_CATEGORY_MAX,
  FORUM_TITLE_MAX,
  forumTopicCreateSchema,
} from "../validations";

type Values = { title: string; category: string; body: string };

const EMPTY: Values = { title: "", category: "", body: "" };

export function ForumTopicForm() {
  const [values, setValues] = useState<Values>(EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(null);

    const parsed = forumTopicCreateSchema.safeParse(values);
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFeedback({ tone: "error", message: "Periksa kembali isian topik Anda." });
      return;
    }
    setFieldErrors({});
    setPending(true);

    const result = await apiRequest<{ topicId: string }>("/api/forum/topics", {
      method: "POST",
      body: parsed.data,
    });
    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fields);
      setFeedback({ tone: "error", message: result.message });
      return;
    }

    setFeedback({ tone: "success", message: "Topik berhasil dipublikasikan." });
    setValues(EMPTY);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <FormField
        id="title"
        label="Judul topik"
        required
        hint={`Singkat dan jelas, maksimal ${FORUM_TITLE_MAX} karakter.`}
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
        id="category"
        label="Kategori"
        hint={`Boleh dikosongkan, maksimal ${FORUM_CATEGORY_MAX} karakter.`}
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
        id="body"
        label="Isi topik"
        required
        hint={`Ceritakan pengalaman atau pertanyaan Anda, maksimal ${FORUM_BODY_MAX} karakter.`}
        error={fieldErrors.body}
      >
        <textarea
          id="body"
          rows={8}
          className={textareaClasses}
          value={values.body}
          onChange={(event) => setValues({ ...values, body: event.target.value })}
          aria-invalid={Boolean(fieldErrors.body)}
          aria-describedby={fieldErrors.body ? "body-error" : "body-hint"}
        />
      </FormField>

      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          {pending ? "Mempublikasikan..." : "Publikasikan topik"}
        </Button>
      </div>
    </form>
  );
}