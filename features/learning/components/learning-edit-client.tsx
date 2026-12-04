"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Alert } from "@/components/ui/alert";

import type { LearningMaterialDetail } from "../dto";
import { LearningMaterialForm } from "./learning-material-form";

export function LearningEditClient({ material }: { material: LearningMaterialDetail }) {
  const router = useRouter();
  const [saved, setSaved] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      {saved ? <Alert tone="success">{saved}</Alert> : null}
      <LearningMaterialForm
        mode="edit"
        material={material}
        onSuccess={(message) => {
          setSaved(message);
          router.push("/admin/learning");
          router.refresh();
        }}
      />
    </div>
  );
}
