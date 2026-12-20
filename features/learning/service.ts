import { createClient } from "@/lib/supabase/server";
import type { LearningProgressRow, UserRow } from "@/types/database";
import { AppError } from "@/lib/utils/errors";

import {
  toMaterialDetail,
  toMaterialSummary,
  type LearningProgressRecord,
  type LearningProgressStatus,
  type LearningMaterialDetail,
  type LearningMaterialSummary,
  type TrainingMaterialRow,
} from "./dto";
import type { TrainingMaterialInput } from "./validations";

/**
 * KP-84: penulisan materi pelatihan oleh admin.
 *
 * Aktor selalu datang dari requireRole(["admin"]) di lapisan aksi, dan created_by
 * diisi dari sesi, bukan dari body request. RLS di database memeriksa ulang
 * peran lewat public.is_admin(), jadi service ini bukan satu-satunya penjaga.
 */

const SELECT_COLUMNS =
  "id, title, summary, content_type, content_body, media_url, category, skill_tag, estimated_minutes, is_published, created_by, created_at, updated_at, deleted_at, deleted_by";

function toWriteError(code: string | undefined, fallbackMessage: string): AppError {
  // 42501: RLS menolak peran pemanggil.
  if (code === "42501") {
    return new AppError("Anda tidak memiliki akses untuk mengelola materi pelatihan.", "FORBIDDEN", 403);
  }
  // 23514 (check), 23502 (not null), 22001 (value too long): data ditolak database.
  if (code === "23514" || code === "23502" || code === "22001") {
    return new AppError("Data materi tidak valid. Periksa kembali isian Anda.", "VALIDATION_ERROR", 422);
  }
  return new AppError(fallbackMessage, "TRAINING_MATERIAL_WRITE_FAILED", 500);
}

function progressWriteError(code: string | undefined, fallbackMessage: string): AppError {
  if (code === "42501") {
    return new AppError(
      "Anda tidak memiliki akses untuk melihat atau mengubah progres belajar.",
      "FORBIDDEN",
      403,
    );
  }
  if (code === "23514" || code === "23502" || code === "22001") {
    return new AppError("Status progres belajar tidak valid.", "VALIDATION_ERROR", 422);
  }
  if (code === "23503") {
    return new AppError("Pengguna atau materi tidak ditemukan.", "NOT_FOUND", 404);
  }
  return new AppError(fallbackMessage, "LEARNING_PROGRESS_WRITE_FAILED", 500);
}

function toRowPayload(input: TrainingMaterialInput) {
  return {
    title: input.title,
    summary: input.summary,
    content_type: input.contentType,
    content_body: input.contentBody,
    media_url: input.mediaUrl,
    category: input.category,
    skill_tag: input.skillTag,
    estimated_minutes: input.estimatedMinutes,
    is_published: input.isPublished,
  };
}

export async function listTrainingMaterialsForAdmin(): Promise<LearningMaterialSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_materials")
    .select(SELECT_COLUMNS)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (error) {
    console.error("listTrainingMaterialsForAdmin gagal:", error.code);
    throw toWriteError(error.code, "Daftar materi gagal dimuat.");
  }

  return ((data ?? []) as unknown as TrainingMaterialRow[]).map(toMaterialSummary);
}

export async function getTrainingMaterialForAdmin(id: string): Promise<LearningMaterialDetail> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_materials")
    .select(SELECT_COLUMNS)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) {
    console.error("getTrainingMaterialForAdmin gagal:", error.code);
    throw toWriteError(error.code, "Materi gagal dimuat.");
  }

  const row = data as unknown as TrainingMaterialRow | null;
  if (!row) {
    throw new AppError("Materi tidak ditemukan.", "NOT_FOUND", 404);
  }

  return toMaterialDetail(row);
}

export async function createTrainingMaterial(
  input: TrainingMaterialInput,
  createdBy: string,
): Promise<LearningMaterialDetail> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_materials")
    .insert({ ...toRowPayload(input), created_by: createdBy })
    .select(SELECT_COLUMNS)
    .single();

  if (error) {
    console.error("createTrainingMaterial gagal:", error.code);
    throw toWriteError(error.code, "Materi belum dapat disimpan. Coba lagi nanti.");
  }

  return toMaterialDetail(data as unknown as TrainingMaterialRow);
}

export async function updateTrainingMaterial(
  id: string,
  input: TrainingMaterialInput,
): Promise<LearningMaterialDetail> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_materials")
    .update(toRowPayload(input))
    .eq("id", id)
    .is("deleted_at", null)
    .select(SELECT_COLUMNS)
    .maybeSingle();

  if (error) {
    console.error("updateTrainingMaterial gagal:", error.code);
    throw toWriteError(error.code, "Perubahan materi belum dapat disimpan. Coba lagi nanti.");
  }

  const row = data as unknown as TrainingMaterialRow | null;
  if (!row) {
    throw new AppError("Materi tidak ditemukan.", "NOT_FOUND", 404);
  }

  return toMaterialDetail(row);
}

export async function setTrainingMaterialPublished(
  id: string,
  isPublished: boolean,
): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_materials")
    .update({ is_published: isPublished })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("setTrainingMaterialPublished gagal:", error.code);
    throw toWriteError(error.code, "Status terbit materi belum dapat diubah.");
  }

  if (!data) {
    throw new AppError("Materi tidak ditemukan.", "NOT_FOUND", 404);
  }
}

export async function deleteTrainingMaterial(id: string, deletedBy: string): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_materials")
    .update({
      is_published: false,
      deleted_at: new Date().toISOString(),
      deleted_by: deletedBy,
    })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("deleteTrainingMaterial gagal:", error.code);
    throw toWriteError(error.code, "Materi belum dapat diarsipkan.");
  }

  if (!data) {
    throw new AppError("Materi tidak ditemukan atau sudah dihapus.", "NOT_FOUND", 404);
  }
}

export async function getLearningProgressForUser(
  userId: string,
  materialId: string,
): Promise<LearningProgressRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("learning_progress")
    .select(
      "id, user_id, training_material_id, status, started_at, completed_at, last_activity_at, created_at, updated_at",
    )
    .eq("user_id", userId)
    .eq("training_material_id", materialId)
    .maybeSingle();

  if (error) {
    console.error("getLearningProgressForUser gagal:", error.code);
    throw progressWriteError(error.code, "Status progres belajar gagal dimuat.");
  }

  return (data as unknown as LearningProgressRow | null) ?? null;
}

export async function listLearningProgressForAdmin(
  materialId: string,
): Promise<LearningProgressRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("learning_progress")
    .select(
      "id, user_id, training_material_id, status, started_at, completed_at, last_activity_at, updated_at",
    )
    .eq("training_material_id", materialId)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("listLearningProgressForAdmin gagal:", error.code);
    throw progressWriteError(error.code, "Daftar progres belajar gagal dimuat.");
  }

  const rows = (data ?? []) as unknown as LearningProgressRow[];
  if (rows.length === 0) return [];

  const userIds = Array.from(new Set(rows.map((row) => row.user_id)));
  const { data: users, error: usersError } = await supabase
    .from("users")
    .select("id, full_name")
    .in("id", userIds);

  if (usersError) {
    console.error("listLearningProgressForAdmin users gagal:", usersError.code);
    throw progressWriteError(usersError.code, "Nama pengguna pada progres belajar gagal dimuat.");
  }

  const userNames = new Map(
    ((users ?? []) as Pick<UserRow, "id" | "full_name">[]).map((user) => [
      user.id,
      user.full_name,
    ]),
  );

  return rows.map((row) => ({
    userId: row.user_id,
    userName: userNames.get(row.user_id) ?? "Pengguna tidak diketahui",
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    lastActivityAt: row.last_activity_at,
    updatedAt: row.updated_at,
  }));
}

export async function saveLearningProgress(
  userId: string,
  materialId: string,
  status: LearningProgressStatus,
  preserveCompleted = false,
): Promise<LearningProgressRow> {
  const existing = await getLearningProgressForUser(userId, materialId);
  if (preserveCompleted && existing?.status === "completed" && status === "in_progress") {
    return existing;
  }

  const now = new Date().toISOString();
  const startedAt =
    status === "not_started" ? null : (existing?.started_at ?? now);
  const completedAt =
    status === "completed" ? (existing?.completed_at ?? now) : null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("learning_progress")
    .upsert(
      {
        user_id: userId,
        training_material_id: materialId,
        status,
        started_at: startedAt,
        completed_at: completedAt,
        last_activity_at: now,
      },
      { onConflict: "user_id,training_material_id" },
    )
    .select(
      "id, user_id, training_material_id, status, started_at, completed_at, last_activity_at, created_at, updated_at",
    )
    .single();

  if (error) {
    console.error("saveLearningProgress gagal:", error.code);
    throw progressWriteError(error.code, "Status progres belajar belum dapat disimpan.");
  }

  return data as unknown as LearningProgressRow;
}
