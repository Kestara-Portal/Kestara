import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import {
  toMaterialDetail,
  toMaterialSummary,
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
  "id, title, summary, content_type, content_body, media_url, category, skill_tag, estimated_minutes, is_published, created_by, created_at, updated_at";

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

export async function deleteTrainingMaterial(id: string): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_materials")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("deleteTrainingMaterial gagal:", error.code);
    throw toWriteError(error.code, "Materi belum dapat dihapus.");
  }

  if (!data) {
    throw new AppError("Materi tidak ditemukan.", "NOT_FOUND", 404);
  }
}
