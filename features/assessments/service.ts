import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import {
  toAssessmentCertificateDTO,
  toAssessmentEvaluationRecapItemDTO,
  toAssessmentQuestionAdminDTO,
  toAssessmentSummaryDTO,
  toCandidateAttemptSummaryDTO,
  type AssessmentAttemptRow,
  type AssessmentCertificateDTO,
  type AssessmentCertificateRow,
  type AssessmentEvaluationRecapItemDTO,
  type AssessmentOptionRow,
  type AssessmentQuestionRow,
  type AssessmentRow,
  type AssessmentSummaryDTO,
  type CandidateAssessmentDetailDTO,
  type CandidateAssessmentSummaryDTO,
  type CandidateAttemptSummaryDTO,
} from "./dto";
import type {
  AssessmentQuestionInput,
  CreateAssessmentInput,
  SubmitAssessmentAttemptInput,
  UpdateAssessmentInput,
  UpdateCertificateStatusInput,
} from "./validations";

/**
 * E06-C/U: layanan pengelolaan tes kompetensi, bank soal, evaluasi hasil,
 * serta pembaruan skor & sertifikat pencari kerja.
 *
 * Semua pembacaan dan penulisan melewati session client pemanggil sehingga RLS
 * dan RPC atomik menjadi penjaga utama di sisi basis data.
 */

const ASSESSMENT_COLUMNS =
  "id, title, category, skill_tag, description, duration_minutes, passing_score, status, created_by, created_at, updated_at";

const QUESTION_COLUMNS =
  "id, assessment_id, prompt, question_type, points, sort_order, explanation, created_by, created_at, updated_at";

const OPTION_COLUMNS = "id, question_id, label, is_correct, sort_order, created_at";

const ATTEMPT_COLUMNS =
  "id, assessment_id, user_id, status, earned_points, max_points, score, passed, passing_score_snapshot, started_at, completed_at, evaluated_at, created_at, updated_at";

const CERTIFICATE_COLUMNS =
  "id, attempt_id, assessment_id, user_id, certificate_number, assessment_title_snapshot, skill_tag_snapshot, score_snapshot, status, issued_at, revoked_at, revoked_reason, created_at, updated_at";

function toAssessmentError(
  error: { code?: string; message?: string },
  fallbackMessage: string,
): AppError {
  const code = error.code;
  const msg = error.message ?? "";

  if (code === "42501") {
    return new AppError(
      "Anda tidak memiliki akses untuk mengelola bank soal tes kompetensi.",
      "FORBIDDEN",
      403,
    );
  }
  if (code === "P0002") {
    return new AppError("Data tes kompetensi atau hasil asesmen tidak ditemukan.", "NOT_FOUND", 404);
  }
  if (
    code === "22023" ||
    code === "23514" ||
    code === "23502" ||
    code === "22001" ||
    code === "22P02"
  ) {
    if (msg.includes("published assessment requires at least one question")) {
      return new AppError(
        "Tes berstatus Terbit wajib memiliki minimal 1 soal valid di bank soal.",
        "VALIDATION_ERROR",
        422,
      );
    }
    if (msg.includes("cannot activate certificate for non-passing attempt")) {
      return new AppError(
        "Sertifikat hanya dapat diaktifkan untuk percobaan yang memenuhi skor minimum kelulusan.",
        "VALIDATION_ERROR",
        422,
      );
    }
    return new AppError(
      "Data tes kompetensi atau bank soal tidak valid. Periksa kembali isian Anda.",
      "VALIDATION_ERROR",
      422,
    );
  }
  return new AppError(fallbackMessage, "ASSESSMENT_OPERATION_FAILED", 500);
}

export async function listAssessmentsForAdmin(): Promise<AssessmentSummaryDTO[]> {
  const supabase = await createClient();

  const { data: assessmentData, error: assessmentError } = await supabase
    .from("assessments")
    .select(ASSESSMENT_COLUMNS)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (assessmentError) {
    console.error("listAssessmentsForAdmin gagal:", assessmentError.code);
    throw toAssessmentError(assessmentError, "Daftar tes kompetensi gagal dimuat.");
  }

  const assessmentRows = (assessmentData ?? []) as unknown as AssessmentRow[];
  if (assessmentRows.length === 0) return [];

  const assessmentIds = assessmentRows.map((row) => row.id);
  const { data: questionData, error: questionError } = await supabase
    .from("assessment_questions")
    .select(QUESTION_COLUMNS)
    .in("assessment_id", assessmentIds)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (questionError) {
    console.error("listAssessmentsForAdmin (questions) gagal:", questionError.code);
    throw toAssessmentError(questionError, "Bank soal gagal dimuat.");
  }

  const questionRows = (questionData ?? []) as unknown as AssessmentQuestionRow[];
  const questionIds = questionRows.map((q) => q.id);

  let optionRows: AssessmentOptionRow[] = [];
  if (questionIds.length > 0) {
    const { data: optionData, error: optionError } = await supabase
      .from("assessment_options")
      .select(OPTION_COLUMNS)
      .in("question_id", questionIds)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (optionError) {
      console.error("listAssessmentsForAdmin (options) gagal:", optionError.code);
      throw toAssessmentError(optionError, "Pilihan jawaban bank soal gagal dimuat.");
    }

    optionRows = (optionData ?? []) as unknown as AssessmentOptionRow[];
  }

  const optionsByQuestion = new Map<string, AssessmentOptionRow[]>();
  for (const opt of optionRows) {
    const existing = optionsByQuestion.get(opt.question_id) ?? [];
    existing.push(opt);
    optionsByQuestion.set(opt.question_id, existing);
  }

  const questionsByAssessment = new Map<string, ReturnType<typeof toAssessmentQuestionAdminDTO>[]>();
  for (const q of questionRows) {
    const dto = toAssessmentQuestionAdminDTO(q, optionsByQuestion.get(q.id) ?? []);
    const existing = questionsByAssessment.get(q.assessment_id) ?? [];
    existing.push(dto);
    questionsByAssessment.set(q.assessment_id, existing);
  }

  return assessmentRows.map((row) =>
    toAssessmentSummaryDTO(row, questionsByAssessment.get(row.id) ?? []),
  );
}

export async function getAssessmentForAdmin(id: string): Promise<AssessmentSummaryDTO> {
  const supabase = await createClient();

  const { data: assessmentData, error: assessmentError } = await supabase
    .from("assessments")
    .select(ASSESSMENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (assessmentError) {
    console.error("getAssessmentForAdmin gagal:", assessmentError.code);
    throw toAssessmentError(assessmentError, "Tes kompetensi gagal dimuat.");
  }

  const assessmentRow = assessmentData as unknown as AssessmentRow | null;
  if (!assessmentRow) {
    throw new AppError("Kategori tes kompetensi tidak ditemukan.", "NOT_FOUND", 404);
  }

  const { data: questionData, error: questionError } = await supabase
    .from("assessment_questions")
    .select(QUESTION_COLUMNS)
    .eq("assessment_id", id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (questionError) {
    console.error("getAssessmentForAdmin (questions) gagal:", questionError.code);
    throw toAssessmentError(questionError, "Bank soal gagal dimuat.");
  }

  const questionRows = (questionData ?? []) as unknown as AssessmentQuestionRow[];
  const questionIds = questionRows.map((q) => q.id);

  let optionRows: AssessmentOptionRow[] = [];
  if (questionIds.length > 0) {
    const { data: optionData, error: optionError } = await supabase
      .from("assessment_options")
      .select(OPTION_COLUMNS)
      .in("question_id", questionIds)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (optionError) {
      console.error("getAssessmentForAdmin (options) gagal:", optionError.code);
      throw toAssessmentError(optionError, "Pilihan jawaban bank soal gagal dimuat.");
    }

    optionRows = (optionData ?? []) as unknown as AssessmentOptionRow[];
  }

  const optionsByQuestion = new Map<string, AssessmentOptionRow[]>();
  for (const opt of optionRows) {
    const existing = optionsByQuestion.get(opt.question_id) ?? [];
    existing.push(opt);
    optionsByQuestion.set(opt.question_id, existing);
  }

  const questions = questionRows.map((q) =>
    toAssessmentQuestionAdminDTO(q, optionsByQuestion.get(q.id) ?? []),
  );

  return toAssessmentSummaryDTO(assessmentRow, questions);
}

export async function createAssessmentWithQuestions(
  input: CreateAssessmentInput,
): Promise<AssessmentSummaryDTO> {
  const supabase = await createClient();

  const questionsPayload = input.questions.map((question) => ({
    prompt: question.prompt,
    points: question.points,
    explanation: question.explanation,
    options: question.options.map((option) => ({
      label: option.label,
      isCorrect: option.isCorrect,
    })),
  }));

  const { data, error } = await supabase.rpc("create_assessment_with_questions", {
    p_title: input.title,
    p_category: input.category,
    p_skill_tag: input.skillTag,
    p_description: input.description,
    p_duration_minutes: input.durationMinutes,
    p_passing_score: input.passingScore,
    p_status: input.status,
    p_questions: questionsPayload,
  });

  if (error) {
    console.error("createAssessmentWithQuestions gagal:", error.code);
    throw toAssessmentError(
      error,
      "Kategori tes kompetensi dan bank soal belum dapat disimpan. Coba lagi nanti.",
    );
  }

  const assessmentId = typeof data === "string" ? data : null;
  if (!assessmentId) {
    throw new AppError("Gagal menerima ID tes yang dibuat.", "ASSESSMENT_OPERATION_FAILED", 500);
  }

  return getAssessmentForAdmin(assessmentId);
}

export async function addQuestionToAssessment(
  assessmentId: string,
  input: AssessmentQuestionInput,
): Promise<string> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("add_assessment_question", {
    p_assessment_id: assessmentId,
    p_prompt: input.prompt,
    p_points: input.points,
    p_explanation: input.explanation,
    p_options: input.options.map((option) => ({
      label: option.label,
      isCorrect: option.isCorrect,
    })),
  });

  if (error) {
    console.error("addQuestionToAssessment gagal:", error.code);
    throw toAssessmentError(error, "Soal baru belum dapat ditambahkan ke bank soal.");
  }

  const questionId = typeof data === "string" ? data : null;
  if (!questionId) {
    throw new AppError("Gagal menerima ID soal yang dibuat.", "ASSESSMENT_OPERATION_FAILED", 500);
  }

  return questionId;
}

export async function updateAssessmentDetails(
  assessmentId: string,
  input: UpdateAssessmentInput,
): Promise<AssessmentSummaryDTO> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("update_assessment_details", {
    p_assessment_id: assessmentId,
    p_title: input.title,
    p_category: input.category,
    p_skill_tag: input.skillTag,
    p_description: input.description,
    p_duration_minutes: input.durationMinutes,
    p_passing_score: input.passingScore,
    p_status: input.status,
  });

  if (error) {
    console.error("updateAssessmentDetails gagal:", error.code);
    throw toAssessmentError(
      error,
      "Pembaruan informasi tes keterampilan belum dapat disimpan. Coba lagi nanti.",
    );
  }

  const updatedId = typeof data === "string" ? data : assessmentId;
  return getAssessmentForAdmin(updatedId);
}

export async function listEvaluationRecapForAdmin(
  assessmentId?: string,
): Promise<AssessmentEvaluationRecapItemDTO[]> {
  const supabase = await createClient();

  let query = supabase
    .from("assessment_attempts")
    .select(ATTEMPT_COLUMNS)
    .eq("status", "completed")
    .order("evaluated_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (assessmentId) {
    query = query.eq("assessment_id", assessmentId);
  }

  const { data: attemptData, error: attemptError } = await query;
  if (attemptError) {
    console.error("listEvaluationRecapForAdmin gagal:", attemptError.code);
    throw toAssessmentError(attemptError, "Rekap hasil evaluasi gagal dimuat.");
  }

  const attempts = (attemptData ?? []) as unknown as AssessmentAttemptRow[];
  if (attempts.length === 0) return [];

  const attemptIds = attempts.map((a) => a.id);
  const assessmentIds = [...new Set(attempts.map((a) => a.assessment_id))];
  const userIds = [...new Set(attempts.map((a) => a.user_id))];

  const [assessmentsRes, usersRes, certificatesRes] = await Promise.all([
    supabase.from("assessments").select("id, title").in("id", assessmentIds),
    supabase.from("users").select("id, full_name").in("id", userIds),
    supabase
      .from("assessment_certificates")
      .select(CERTIFICATE_COLUMNS)
      .in("attempt_id", attemptIds),
  ]);

  if (assessmentsRes.error) {
    console.error("listEvaluationRecapForAdmin (assessments) gagal:", assessmentsRes.error.code);
    throw toAssessmentError(assessmentsRes.error, "Data tes untuk rekap evaluasi gagal dimuat.");
  }
  if (usersRes.error) {
    console.error("listEvaluationRecapForAdmin (users) gagal:", usersRes.error.code);
    throw toAssessmentError(usersRes.error, "Data peserta untuk rekap evaluasi gagal dimuat.");
  }
  if (certificatesRes.error) {
    console.error(
      "listEvaluationRecapForAdmin (certificates) gagal:",
      certificatesRes.error.code,
    );
    throw toAssessmentError(
      certificatesRes.error,
      "Data sertifikat untuk rekap evaluasi gagal dimuat.",
    );
  }

  const titleByAssessment = new Map<string, string>();
  for (const row of (assessmentsRes.data ?? []) as Array<{ id: string; title: string }>) {
    titleByAssessment.set(row.id, row.title);
  }

  const nameByUser = new Map<string, string>();
  for (const row of (usersRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    nameByUser.set(row.id, row.full_name);
  }

  const certByAttempt = new Map<string, AssessmentCertificateDTO>();
  for (const row of (certificatesRes.data ?? []) as unknown as AssessmentCertificateRow[]) {
    certByAttempt.set(row.attempt_id, toAssessmentCertificateDTO(row));
  }

  return attempts.map((attempt) =>
    toAssessmentEvaluationRecapItemDTO(
      attempt,
      titleByAssessment.get(attempt.assessment_id) ?? "Tes Kompetensi",
      nameByUser.get(attempt.user_id) ?? "Pencari Kerja",
      certByAttempt.get(attempt.id) ?? null,
    ),
  );
}

export async function recalculateAssessmentResults(
  assessmentId: string,
  attemptId?: string | null,
): Promise<{ updatedCount: number }> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("recalculate_assessment_results", {
    p_assessment_id: assessmentId,
    p_attempt_id: attemptId ?? null,
  });

  if (error) {
    console.error("recalculateAssessmentResults gagal:", error.code);
    throw toAssessmentError(
      error,
      "Skor dan sertifikat hasil asesmen belum dapat diperbarui.",
    );
  }

  const updatedCount = typeof data === "number" && Number.isFinite(data) ? data : 0;
  return { updatedCount };
}

export async function updateAssessmentCertificateStatus(
  certificateId: string,
  input: UpdateCertificateStatusInput,
): Promise<AssessmentCertificateDTO> {
  const supabase = await createClient();

  const { error: rpcError } = await supabase.rpc("update_assessment_certificate_status", {
    p_certificate_id: certificateId,
    p_status: input.status,
    p_reason: input.reason ?? null,
  });

  if (rpcError) {
    console.error("updateAssessmentCertificateStatus gagal:", rpcError.code);
    throw toAssessmentError(rpcError, "Status sertifikat belum dapat diperbarui.");
  }

  const { data, error } = await supabase
    .from("assessment_certificates")
    .select(CERTIFICATE_COLUMNS)
    .eq("id", certificateId)
    .maybeSingle();

  if (error) {
    console.error("updateAssessmentCertificateStatus (read) gagal:", error.code);
    throw toAssessmentError(error, "Data sertifikat terbaru gagal dimuat.");
  }

  const row = data as unknown as AssessmentCertificateRow | null;
  if (!row) {
    throw new AppError("Sertifikat tidak ditemukan.", "NOT_FOUND", 404);
  }

  return toAssessmentCertificateDTO(row);
}

export async function listPublishedAssessmentsForCandidate(
  userId: string,
): Promise<CandidateAssessmentSummaryDTO[]> {
  const supabase = await createClient();

  const [publishedRes, attemptsRes, certificatesRes] = await Promise.all([
    supabase.rpc("list_published_assessments_for_candidate"),
    supabase
      .from("assessment_attempts")
      .select(ATTEMPT_COLUMNS)
      .eq("user_id", userId)
      .order("evaluated_at", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("assessment_certificates")
      .select(CERTIFICATE_COLUMNS)
      .eq("user_id", userId)
      .order("issued_at", { ascending: false }),
  ]);

  if (publishedRes.error) {
    console.error("listPublishedAssessmentsForCandidate gagal:", publishedRes.error.code);
    throw toAssessmentError(publishedRes.error, "Daftar asesmen terbit gagal dimuat.");
  }
  if (attemptsRes.error) {
    console.error("listPublishedAssessmentsForCandidate (attempts) gagal:", attemptsRes.error.code);
    throw toAssessmentError(attemptsRes.error, "Riwayat skor asesmen gagal dimuat.");
  }
  if (certificatesRes.error) {
    console.error(
      "listPublishedAssessmentsForCandidate (certificates) gagal:",
      certificatesRes.error.code,
    );
    throw toAssessmentError(certificatesRes.error, "Daftar sertifikat asesmen gagal dimuat.");
  }

  const publishedList = (Array.isArray(publishedRes.data)
    ? publishedRes.data
    : []) as Array<{
    id: string;
    title: string;
    category: string;
    skillTag: string | null;
    description: string;
    durationMinutes: number | null;
    passingScore: number;
    questionCount: number;
    updatedAt: string;
  }>;

  const certByAttempt = new Map<string, AssessmentCertificateDTO>();
  const activeCertByAssessment = new Map<string, AssessmentCertificateDTO>();
  for (const row of (certificatesRes.data ?? []) as unknown as AssessmentCertificateRow[]) {
    const dto = toAssessmentCertificateDTO(row);
    certByAttempt.set(row.attempt_id, dto);
    if (dto.status === "active" && !activeCertByAssessment.has(row.assessment_id)) {
      activeCertByAssessment.set(row.assessment_id, dto);
    }
  }

  const titleByAssessment = new Map<string, string>(
    publishedList.map((item) => [item.id, item.title]),
  );

  const latestAttemptByAssessment = new Map<string, CandidateAttemptSummaryDTO>();
  for (const row of (attemptsRes.data ?? []) as unknown as AssessmentAttemptRow[]) {
    if (latestAttemptByAssessment.has(row.assessment_id)) continue;
    const title = titleByAssessment.get(row.assessment_id) ?? "Tes Kompetensi";
    latestAttemptByAssessment.set(
      row.assessment_id,
      toCandidateAttemptSummaryDTO(row, title, certByAttempt.get(row.id) ?? null),
    );
  }

  return publishedList.map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    skillTag: item.skillTag,
    description: item.description,
    durationMinutes: item.durationMinutes,
    passingScore: item.passingScore,
    questionCount: item.questionCount,
    latestAttempt: latestAttemptByAssessment.get(item.id) ?? null,
    activeCertificate: activeCertByAssessment.get(item.id) ?? null,
    updatedAt: item.updatedAt,
  }));
}

export async function getPublishedAssessmentForCandidate(
  assessmentId: string,
): Promise<CandidateAssessmentDetailDTO> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_published_assessment_for_candidate", {
    p_assessment_id: assessmentId,
  });

  if (error) {
    console.error("getPublishedAssessmentForCandidate gagal:", error.code);
    throw toAssessmentError(error, "Detail asesmen kompetensi gagal dimuat.");
  }

  if (!data || typeof data !== "object") {
    throw new AppError("Tes kompetensi tidak ditemukan.", "NOT_FOUND", 404);
  }

  const raw = data as {
    id: string;
    title: string;
    category: string;
    skillTag: string | null;
    description: string;
    durationMinutes: number | null;
    passingScore: number;
    status: "draft" | "published" | "archived";
    updatedAt: string;
    questions?: CandidateAssessmentDetailDTO["questions"];
  };

  const questions = Array.isArray(raw.questions) ? raw.questions : [];
  return {
    id: raw.id,
    title: raw.title,
    category: raw.category,
    skillTag: raw.skillTag ?? null,
    description: raw.description,
    durationMinutes: raw.durationMinutes ?? null,
    passingScore: raw.passingScore,
    status: raw.status,
    questionCount: questions.length,
    questions,
    updatedAt: raw.updatedAt,
  };
}

export async function submitAssessmentAttempt(
  assessmentId: string,
  input: SubmitAssessmentAttemptInput,
): Promise<CandidateAttemptSummaryDTO> {
  const supabase = await createClient();

  const { data: attemptIdData, error: rpcError } = await supabase.rpc(
    "submit_assessment_attempt",
    {
      p_assessment_id: assessmentId,
      p_answers: input.answers,
    },
  );

  if (rpcError) {
    console.error("submitAssessmentAttempt gagal:", rpcError.code);
    throw toAssessmentError(rpcError, "Jawaban asesmen belum dapat diproses.");
  }

  const attemptId = typeof attemptIdData === "string" ? attemptIdData : null;
  if (!attemptId) {
    throw new AppError("Gagal menerima hasil penilaian asesmen.", "ASSESSMENT_OPERATION_FAILED", 500);
  }

  const [attemptRes, assessmentRes, certRes] = await Promise.all([
    supabase
      .from("assessment_attempts")
      .select(ATTEMPT_COLUMNS)
      .eq("id", attemptId)
      .maybeSingle(),
    supabase.from("assessments").select("id, title").eq("id", assessmentId).maybeSingle(),
    supabase
      .from("assessment_certificates")
      .select(CERTIFICATE_COLUMNS)
      .eq("attempt_id", attemptId)
      .maybeSingle(),
  ]);

  if (attemptRes.error || !attemptRes.data) {
    console.error("submitAssessmentAttempt (read attempt) gagal:", attemptRes.error?.code);
    throw toAssessmentError(attemptRes.error ?? {}, "Rekap skor asesmen gagal dimuat.");
  }
  if (certRes.error) {
    console.error("submitAssessmentAttempt (read cert) gagal:", certRes.error.code);
    throw toAssessmentError(certRes.error, "Status sertifikat gagal dimuat.");
  }

  const assessmentTitle =
    (assessmentRes.data as { title?: string } | null)?.title ?? "Tes Kompetensi";
  const certificate = certRes.data
    ? toAssessmentCertificateDTO(certRes.data as unknown as AssessmentCertificateRow)
    : null;

  return toCandidateAttemptSummaryDTO(
    attemptRes.data as unknown as AssessmentAttemptRow,
    assessmentTitle,
    certificate,
  );
}

export async function listCandidateResults(userId: string): Promise<{
  attempts: CandidateAttemptSummaryDTO[];
  certificates: AssessmentCertificateDTO[];
}> {
  const supabase = await createClient();

  const [attemptsRes, certificatesRes] = await Promise.all([
    supabase
      .from("assessment_attempts")
      .select(ATTEMPT_COLUMNS)
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("evaluated_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("assessment_certificates")
      .select(CERTIFICATE_COLUMNS)
      .eq("user_id", userId)
      .order("issued_at", { ascending: false })
      .limit(50),
  ]);

  if (attemptsRes.error) {
    console.error("listCandidateResults (attempts) gagal:", attemptsRes.error.code);
    throw toAssessmentError(attemptsRes.error, "Riwayat hasil asesmen gagal dimuat.");
  }
  if (certificatesRes.error) {
    console.error("listCandidateResults (certificates) gagal:", certificatesRes.error.code);
    throw toAssessmentError(certificatesRes.error, "Daftar sertifikat asesmen gagal dimuat.");
  }

  const attemptRows = (attemptsRes.data ?? []) as unknown as AssessmentAttemptRow[];
  const certRows = (certificatesRes.data ?? []) as unknown as AssessmentCertificateRow[];
  const certificates = certRows.map(toAssessmentCertificateDTO);

  const certByAttempt = new Map<string, AssessmentCertificateDTO>();
  for (const cert of certificates) {
    certByAttempt.set(cert.attemptId, cert);
  }

  const assessmentIds = [...new Set(attemptRows.map((a) => a.assessment_id))];
  const titleByAssessment = new Map<string, string>();
  if (assessmentIds.length > 0) {
    const { data: assessmentsData } = await supabase
      .from("assessments")
      .select("id, title")
      .in("id", assessmentIds);
    for (const row of (assessmentsData ?? []) as Array<{ id: string; title: string }>) {
      titleByAssessment.set(row.id, row.title);
    }
  }

  const attempts = attemptRows.map((row) => {
    const cert = certByAttempt.get(row.id) ?? null;
    const title =
      titleByAssessment.get(row.assessment_id) ??
      cert?.assessmentTitleSnapshot ??
      "Tes Kompetensi";
    return toCandidateAttemptSummaryDTO(row, title, cert);
  });

  return { attempts, certificates };
}
