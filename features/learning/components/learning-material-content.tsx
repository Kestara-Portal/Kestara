import { contentTypeLabel, durationLabel, toSafeEmbedUrl, type LearningMaterialDetail } from "../dto";

/**
 * Isi materi: teks biasa untuk artikel/modul, dan video lewat iframe hanya bila
 * tautannya berasal dari host yang dikenal (lihat toSafeEmbedUrl). Tautan lain
 * ditampilkan sebagai tautan keluar, bukan disisipkan mentah ke iframe.
 */
export function LearningMaterialContent({ material }: { material: LearningMaterialDetail }) {
  const embedUrl = toSafeEmbedUrl(material.mediaUrl);

  return (
    <div className="space-y-6">
      {material.contentType === "video" ? (
        <section aria-label="Video materi" className="space-y-3">
          {embedUrl ? (
            <div className="aspect-video w-full overflow-hidden rounded-[14px] border border-line bg-black">
              <iframe
                src={embedUrl}
                title={`Video: ${material.title}`}
                loading="lazy"
                allow="accelerometer; clipboard-write; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="h-full w-full"
              />
            </div>
          ) : (
            <div className="rounded-[14px] border border-line bg-white p-5">
              <p className="text-sm text-muted">
                Video ini dibuka di situs sumbernya karena host-nya tidak dapat disisipkan di
                halaman ini.
              </p>
              {material.mediaUrl ? (
                <a
                  href={material.mediaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-2 hover:text-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  Buka video di tab baru
                </a>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {material.contentBody ? (
        <div className="space-y-4">
          {material.contentBody
            .split(/\n{2,}/)
            .map((paragraph) => paragraph.trim())
            .filter((paragraph) => paragraph.length > 0)
            .map((paragraph, index) => (
              <p
                key={index}
                className="whitespace-pre-line text-[0.9375rem] leading-7 text-foreground"
              >
                {paragraph}
              </p>
            ))}
        </div>
      ) : null}

      {material.contentType !== "video" && !material.contentBody ? (
        <p className="rounded-[10px] border border-dashed border-control-border bg-white px-4 py-3 text-sm text-muted">
          Isi materi ini belum tersedia. Hubungi admin bila materi seharusnya sudah lengkap.
        </p>
      ) : null}

      <p className="text-xs text-muted">
        {contentTypeLabel(material.contentType)} · {durationLabel(material.estimatedMinutes)}
      </p>
    </div>
  );
}
