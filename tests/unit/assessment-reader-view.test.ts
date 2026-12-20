import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  AssessmentReaderClient,
  type CandidateAssessmentDetailDTO,
} from "@/features/assessments";

const assessmentFixture: CandidateAssessmentDetailDTO = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Asesmen Dasar Komunikasi Kerja",
  category: "Komunikasi",
  skillTag: "Presentasi",
  description: "Mengukur kemampuan menyusun ringkasan dan laporan kerja yang jelas.",
  durationMinutes: 20,
  passingScore: 70,
  questionCount: 2,
  questions: [
    {
      id: "q-1",
      prompt: "Apa tujuan utama menyertakan ringkasan eksekutif di awal laporan?",
      questionType: "multiple_choice",
      points: 10,
      sortOrder: 1,
      options: [
        { id: "o-1", label: "Membantu pembaca memahami inti hasil dengan cepat", sortOrder: 1 },
        { id: "o-2", label: "Memperbanyak jumlah halaman dokumen", sortOrder: 2 },
      ],
    },
    {
      id: "q-2",
      prompt: "Bagaimana cara menyampaikan hambatan proyek secara konstruktif?",
      questionType: "multiple_choice",
      points: 15,
      sortOrder: 2,
      options: [
        { id: "o-3", label: "Menjelaskan akar masalah dan opsi tindak lanjut", sortOrder: 1 },
        { id: "o-4", label: "Menghindari komunikasi sampai akhir sprint", sortOrder: 2 },
      ],
    },
  ],
};

describe("AssessmentReaderClient", () => {
  it("renders instructions, question prompts, and options without exposing answer keys", () => {
    const html = renderToStaticMarkup(
      createElement(AssessmentReaderClient, { assessment: assessmentFixture }),
    );

    expect(html).toContain("Instruksi Pengerjaan");
    expect(html).toContain("2 soal");
    expect(html).toContain("± 20 menit");
    expect(html).toContain("Skor min. 70");
    expect(html).toContain(assessmentFixture.questions[0].prompt);
    expect(html).toContain(assessmentFixture.questions[0].options[0].label);
    expect(html).toContain(assessmentFixture.questions[0].options[1].label);

    expect(html).not.toContain("Kunci");
    expect(html).not.toContain("Pembahasan");
    expect(html).not.toContain("isCorrect");
  });
});
