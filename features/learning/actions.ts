"use server";

import { revalidatePath } from "next/cache";

import { AuthError, requireRole } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import {
  createTrainingMaterial,
  deleteTrainingMaterial,
  setTrainingMaterialPublished,
  updateTrainingMaterial,
} from "./service";
import { trainingMaterialUpdateSchema, trainingMaterialSchema, validateLearningId } from "./validations";

/**
 * KP-84: aksi server pengelolaan materi pelatihan.
 *
 * Setiap aksi memeriksa peran admin lewat requireRole sebelum menyentuh
 * database. Id aksi server dikirim ke browser, jadi pemeriksaan di halaman saja
 * tidak cukup. Hasil selalu berbentuk { ok, message, fieldErrors } agar form bisa
 * menampilkan pesan per kolom tanpa menebak isi pesan.
 */

export interface LearningActionResult {
  ok: boolean;
  message: string;
  fieldErrors: Record<string, string>;
  materialId?: string;
}

const GENERIC_FAILURE = "Terjadi kesalahan. Silakan coba lagi.";

function failure(message: string, fieldErrors: Record<string, string> = {}): LearningActionResult {
  return { ok: false, message, fieldErrors };
}

function success(message: string, materialId?: string): LearningActionResult {
  return { ok: true, message, fieldErrors: {}, materialId };
}

async function runAdminAction(
  work: (userId: string) => Promise<LearningActionResult>,
): Promise<LearningActionResult> {
  try {
    const user = await requireRole(["admin"]);
    return await work(user.id);
  } catch (error) {
    if (error instanceof AuthError || error instanceof AppError) {
      return failure(error.message);
    }
    console.error("learning action gagal:", error instanceof Error ? error.name : "unknown");
    return failure(GENERIC_FAILURE);
  }
}

function refreshLearningPaths(materialId?: string) {
  revalidatePath("/admin/learning");
  revalidatePath("/learning");
  if (materialId) revalidatePath(`/learning/${materialId}`);
}

export async function createTrainingMaterialAction(
  input: unknown,
): Promise<LearningActionResult> {
  return runAdminAction(async (userId) => {
    const parsed = trainingMaterialSchema.safeParse(input);
    if (!parsed.success) {
      return failure("Periksa kembali isian materi Anda.", zodFieldErrors(parsed.error));
    }

    const material = await createTrainingMaterial(parsed.data, userId);
    refreshLearningPaths(material.id);

    return success(
      material.isPublished
        ? "Materi berhasil dibuat dan diterbitkan."
        : "Materi berhasil dibuat sebagai draf.",
      material.id,
    );
  });
}

export async function updateTrainingMaterialAction(
  id: string,
  input: unknown,
): Promise<LearningActionResult> {
  return runAdminAction(async () => {
    const idError = validateLearningId(id);
    if (idError) return failure(idError, { id: idError });

    const parsed = trainingMaterialUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return failure("Periksa kembali isian materi Anda.", zodFieldErrors(parsed.error));
    }

    const material = await updateTrainingMaterial(id, parsed.data);
    refreshLearningPaths(id);

    return success("Perubahan materi berhasil disimpan.", material.id);
  });
}

export async function setTrainingMaterialPublishedAction(
  id: string,
  isPublished: boolean,
): Promise<LearningActionResult> {
  return runAdminAction(async () => {
    const idError = validateLearningId(id);
    if (idError) return failure(idError, { id: idError });

    if (typeof isPublished !== "boolean") {
      return failure("Status terbit tidak valid.", {
        isPublished: "Status terbit harus berupa nilai benar atau salah.",
      });
    }

    await setTrainingMaterialPublished(id, isPublished);
    refreshLearningPaths(id);

    return success(isPublished ? "Materi diterbitkan." : "Materi ditarik menjadi draf.", id);
  });
}

export async function deleteTrainingMaterialAction(id: string): Promise<LearningActionResult> {
  return runAdminAction(async (userId) => {
    const idError = validateLearningId(id);
    if (idError) return failure(idError, { id: idError });

    await deleteTrainingMaterial(id, userId);
    refreshLearningPaths(id);

    return success("Modul berhasil diarsipkan. Riwayat belajar pengguna tetap tersimpan.");
  });
}
