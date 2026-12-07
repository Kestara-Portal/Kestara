/** Tanggal untuk tampilan forum, dengan zona waktu tetap supaya server dan client sama. */
export function formatForumDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

/**
 * Label suntingan. Mengembalikan null bila postingan belum pernah diedit, supaya
 * UI tidak menampilkan tanda "diedit" pada isi yang belum berubah.
 */
export function formatForumEditedLabel(iso: string | null): string | null {
  if (!iso) return null;
  const date = formatForumDate(iso);
  return date ? `diedit ${date}` : "diedit";
}