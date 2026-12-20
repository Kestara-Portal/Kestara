import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import {
  isLearningId,
  isLearningProgressStatus,
  learningSearchPattern,
  normaliseLearningFilters,
  type LearningHistoryEntry,
  toMaterialDetail,
  toMaterialSummary,
  type LearningCatalogue,
  type LearningMaterialDetail,
  type TrainingMaterialRow,
} from "./dto";

/**
 * KP-88 / E03-R: membaca materi pelatihan yang sudah diterbitkan.
 *
 * Query berjalan dengan sesi pengguna, jadi RLS yang menentukan baris terlihat
 * (hanya is_published = true untuk selain admin). Filter tambahan di sini hanya
 * mempersempit hasil, bukan menggantikan RLS.
 */

const SELECT_COLUMNS =
  "id, title, summary, content_type, content_body, media_url, category, skill_tag, estimated_minutes, is_published, created_by, created_at, updated_at, deleted_at, deleted_by";

const LOAD_FAILED = "Materi pelatihan gagal dimuat.";

function loadError(code: string | undefined): AppError {
  console.error("training_materials read gagal:", code ?? "unknown");
  return new AppError(LOAD_FAILED, "TRAINING_MATERIAL_LOAD_FAILED", 500);
}

export async function getPublishedMaterials(params: {
  q?: string | string[];
  category?: string | string[];
}): Promise<LearningCatalogue> {
  const filters = normaliseLearningFilters(params);
  const supabase = await createClient();

  let query = supabase
    .from("training_materials")
    .select(SELECT_COLUMNS)
    .eq("is_published", true)
    .is("deleted_at", null);

  if (filters.category) {
    query = query.eq("category", filters.category);
  }

  if (filters.query.length > 0) {
    const pattern = learningSearchPattern(filters.query);
    query = query.or(
      `title.ilike.${pattern},summary.ilike.${pattern},skill_tag.ilike.${pattern}`,
    );
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (error) {
    throw loadError(error.code);
  }

  const items = ((data ?? []) as unknown as TrainingMaterialRow[]).map(toMaterialSummary);

  const { data: categoryRows, error: categoryError } = await supabase
    .from("training_materials")
    .select("category")
    .eq("is_published", true)
    .is("deleted_at", null)
    .not("category", "is", null);

  if (categoryError) {
    throw loadError(categoryError.code);
  }

  const categories = Array.from(
    new Set(
      ((categoryRows ?? []) as { category: string | null }[])
        .map((row) => row.category)
        .filter((value): value is string => Boolean(value)),
    ),
  ).sort((a, b) => a.localeCompare(b, "id"));

  return { items, total: items.length, categories, filters };
}

export async function getPublishedMaterial(id: string): Promise<LearningMaterialDetail> {
  if (!isLearningId(id)) {
    throw new AppError("Materi tidak ditemukan.", "NOT_FOUND", 404);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_materials")
    .select(SELECT_COLUMNS)
    .eq("id", id)
    .eq("is_published", true)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) {
    throw loadError(error.code);
  }

  const row = data as unknown as TrainingMaterialRow | null;
  if (!row) {
    throw new AppError("Materi tidak ditemukan.", "NOT_FOUND", 404);
  }

  return toMaterialDetail(row);
}

interface LearningHistoryRow {
  training_material_id: string;
  title: string;
  status: string;
  last_activity_at: string;
  completed_at: string | null;
  deleted_at: string | null;
}

export async function getMyLearningHistory(): Promise<LearningHistoryEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_learning_history");

  if (error) {
    throw loadError(error.code);
  }

  return ((data ?? []) as unknown as LearningHistoryRow[]).map((row) => {
    if (!isLearningProgressStatus(row.status)) {
      throw new AppError(
        "Riwayat belajar memuat status yang tidak valid.",
        "INVALID_LEARNING_HISTORY",
        500,
      );
    }

    return {
      materialId: row.training_material_id,
      title: row.title,
      status: row.status,
      lastActivityAt: row.last_activity_at,
      completedAt: row.completed_at,
      deletedAt: row.deleted_at,
    };
  });
}
