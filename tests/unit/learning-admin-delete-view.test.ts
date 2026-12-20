import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  values: [] as unknown[],
  setters: [] as ReturnType<typeof vi.fn>[],
  buttons: [] as { label: string; onClick?: () => void }[],
  deleteAction: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: vi.fn(() => {
      const value = state.values.shift();
      const setter = vi.fn();
      state.setters.push(setter);
      return [value, setter];
    }),
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: state.refresh }),
}));

vi.mock("@/features/learning/actions", () => ({
  deleteTrainingMaterialAction: state.deleteAction,
  setTrainingMaterialPublishedAction: vi.fn(),
}));

vi.mock("@/components/ui/button", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/button")>();
  return {
    ...actual,
    Button: ({
      children,
      onClick,
      type,
      disabled,
    }: {
      children: string;
      onClick?: () => void;
      type?: "button" | "submit" | "reset";
      disabled?: boolean;
    }) => {
      state.buttons.push({ label: children, onClick });
      return createElement("button", { type, disabled }, children);
    },
  };
});

import { LearningAdminClient } from "@/features/learning/components/learning-admin-client";
import type { LearningMaterialSummary } from "@/features/learning/dto";

const material: LearningMaterialSummary = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Materi yang tidak lagi relevan",
  summary: "Ringkasan materi yang perlu diarsipkan.",
  contentType: "article",
  category: "Karier",
  skillTag: null,
  estimatedMinutes: null,
  isPublished: true,
  createdAt: "2026-12-05T03:00:00Z",
  updatedAt: "2026-12-05T03:00:00Z",
};

function renderAdminWithConfirmation() {
  state.values = [false, null, null, material, false, null];
  state.setters = [];
  state.buttons = [];

  return renderToStaticMarkup(
    createElement(LearningAdminClient, { materials: [material] }),
  );
}

beforeEach(() => {
  state.deleteAction.mockReset();
  state.refresh.mockReset();
  state.setters = [];
  state.buttons = [];
});

describe("LearningAdminClient soft-delete confirmation", () => {
  it("renders a delete-module action and an explicit history-preserving confirmation", () => {
    const markup = renderAdminWithConfirmation();

    expect(markup).toContain("Hapus Modul");
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain(material.title);
    expect(markup).toContain("Riwayat belajar pengguna tetap tersimpan");
    expect(markup).toContain("Batal");
    expect(markup).toContain("Ya, Hapus Modul");
  });

  it("runs the archive action only after the confirmation button is invoked", async () => {
    state.deleteAction.mockResolvedValue({
      ok: true,
      message: "Modul berhasil diarsipkan.",
      fieldErrors: {},
    });
    renderAdminWithConfirmation();

    const confirmButton = state.buttons.find((button) => button.label === "Ya, Hapus Modul");
    expect(confirmButton?.onClick).toBeTypeOf("function");
    await confirmButton?.onClick?.();

    expect(state.deleteAction).toHaveBeenCalledWith(material.id);
    expect(state.refresh).toHaveBeenCalledOnce();
    expect(state.setters[3]).toHaveBeenCalledWith(null);
  });
});
