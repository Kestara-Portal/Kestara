"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, textareaClasses } from "@/components/ui/form-field";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import { updateForumPostAction } from "../actions";
import { forumAuthorLabel, type ForumPostView } from "../dto";
import { formatForumDate, formatForumEditedLabel } from "../format";
import { FORUM_BODY_MAX, forumPostEditSchema } from "../validations";

/**
 * Satu postingan forum (pembuka topik atau balasan).
 *
 * Tombol Edit hanya dirender untuk postingan milik pembaca, dan server memeriksa
 * ulang kepemilikan itu. Label "diedit" berasal dari edited_at di database,
 * bukan dari state lokal yang bisa dikarang.
 */
export function ForumPostCard({ post }: { post: ForumPostView }) {
  const router = useRouter();
  const [body, setBody] = useState(post.body);
  const [editedAt, setEditedAt] = useState(post.editedAt);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );
  const [pending, setPending] = useState(false);

  const date = formatForumDate(post.createdAt);
  const editedLabel = formatForumEditedLabel(editedAt);
  const fieldId = `post-body-${post.id}`;

  function startEditing() {
    setDraft(body);
    setFieldErrors({});
    setFeedback(null);
    setEditing(true);
  }

  function cancelEditing() {
    if (pending) return;
    setEditing(false);
    setFieldErrors({});
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const parsed = forumPostEditSchema.safeParse({ body: draft });
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFeedback({ tone: "error", message: "Periksa kembali isi postingan Anda." });
      return;
    }

    setFieldErrors({});
    setPending(true);
    const result = await updateForumPostAction(post.id, parsed.data);
    setPending(false);

    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      setFeedback({ tone: "error", message: result.message });
      return;
    }

    setBody(result.body ?? parsed.data.body);
    setEditedAt(result.editedAt ?? new Date().toISOString());
    setEditing(false);
    setFeedback({ tone: "success", message: result.message });
    router.refresh();
  }

  return (
    <article className="rounded-[14px] border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {forumAuthorLabel(post.authorName)}
          </p>
          <p className="text-xs text-muted">
            {date}
            {editedLabel ? <span className="ml-2">({editedLabel})</span> : null}
          </p>
        </div>

        {post.isAuthor && !editing ? (
          <Button type="button" variant="secondary" onClick={startEditing}>
            Edit
          </Button>
        ) : null}
      </div>

      {feedback ? (
        <div className="mt-3">
          <Alert tone={feedback.tone}>{feedback.message}</Alert>
        </div>
      ) : null}

      {editing ? (
        <form onSubmit={handleSubmit} className="mt-3 space-y-3" noValidate>
          <FormField
            id={fieldId}
            label="Isi postingan"
            required
            hint={`Maksimal ${FORUM_BODY_MAX} karakter.`}
            error={fieldErrors.body}
          >
            <textarea
              id={fieldId}
              rows={6}
              className={textareaClasses}
              value={draft}
              disabled={pending}
              onChange={(event) => setDraft(event.target.value)}
              aria-invalid={Boolean(fieldErrors.body)}
              aria-describedby={fieldErrors.body ? `${fieldId}-error` : `${fieldId}-hint`}
            />
          </FormField>

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={cancelEditing} disabled={pending}>
              Batal
            </Button>
            <Button type="submit" loading={pending}>
              {pending ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground">{body}</p>
      )}
    </article>
  );
}
