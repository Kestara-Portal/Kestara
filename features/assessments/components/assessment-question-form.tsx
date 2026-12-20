"use client";

import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import { addAssessmentQuestionAction } from "../actions";
import { addAssessmentQuestionSchema } from "../validations";
import {
  QuestionFields,
  createEmptyQuestionDraft,
  type QuestionDraft,
} from "./question-fields";

export function AssessmentQuestionForm({
  assessmentId,
  onSuccess,
  onCancel,
}: {
  assessmentId: string;
  onSuccess: (message: string) => void;
  onCancel?: () => void;
}) {
  const [question, setQuestion] = useState<QuestionDraft>(() => createEmptyQuestionDraft());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(null);

    const parsed = addAssessmentQuestionSchema.safeParse(question);
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFeedback("Periksa kembali isian soal dan pilihan jawaban Anda.");
      return;
    }

    setFieldErrors({});
    setPending(true);

    const result = await addAssessmentQuestionAction(assessmentId, parsed.data);
    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      setFeedback(result.message);
      return;
    }

    setQuestion(createEmptyQuestionDraft());
    onSuccess(result.message);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {feedback ? <Alert tone="error">{feedback}</Alert> : null}

      <QuestionFields
        idPrefix={`add-question-${assessmentId}`}
        question={question}
        onChange={setQuestion}
        fieldErrors={fieldErrors}
        radioGroupName={`add-question-correct-${assessmentId}`}
      />

      <div className="flex flex-wrap justify-end gap-3">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
            Batal
          </Button>
        ) : null}
        <Button type="submit" loading={pending}>
          {pending ? "Menyimpan..." : "Tambahkan ke Bank Soal"}
        </Button>
      </div>
    </form>
  );
}
