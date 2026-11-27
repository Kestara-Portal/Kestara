import Link from "next/link";

export const metadata = {
  title: "Halaman tidak ditemukan",
};

/**
 * Boundary for `notFound()` calls. The job detail page answers an unknown id
 * with a real 404 from the proxy (a streamed page cannot set that status), so
 * this boundary covers the remaining cases, such as a vacancy that disappears
 * between the proxy check and the render.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-xs font-bold uppercase tracking-wider text-[#176B62]">Kestara</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-sm text-slate-600">
        Alamat yang Anda buka tidak tersedia. Periksa kembali tautannya, atau mulai dari daftar
        lowongan.
      </p>
      <Link
        href="/lowongan"
        className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-[#176B62] px-5 text-sm font-semibold text-white transition hover:bg-[#12554e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#176B62]"
      >
        Lihat daftar lowongan
      </Link>
    </main>
  );
}
