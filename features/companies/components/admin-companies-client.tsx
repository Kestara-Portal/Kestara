"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DeleteCompanyModal } from "./delete-company-modal";
import type { CompanyWithJobCount } from "../service";
import type { AdminMembership } from "../membership-types";
import { apiRequest } from "@/lib/client/api";

// The partner directory is read from GET /api/companies. No sample rows: an
// empty response means no company has registered yet.

type FilterTab = "all" | "active" | "deleted";

const MEMBERSHIP_STATUS_META: Record<
  AdminMembership["status"],
  { label: string; className: string }
> = {
  pending: {
    label: "Menunggu verifikasi",
    className: "bg-amber-50 text-amber-800 border-amber-200/80",
  },
  verified: {
    label: "Terverifikasi",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  revoked: {
    label: "Dicabut",
    className: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

const membershipDateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : membershipDateFormatter.format(date);
}

export default function AdminCompaniesPage() {
  const [companies, setCompanies] = useState<CompanyWithJobCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null,
  );

  // State untuk modal konfirmasi penghapusan
  const [selectedCompany, setSelectedCompany] = useState<CompanyWithJobCount | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Membership perusahaan: menunggu verifikasi, terverifikasi, atau dicabut.
  const [memberships, setMemberships] = useState<AdminMembership[]>([]);
  const [membershipsLoading, setMembershipsLoading] = useState(true);
  const [membershipsError, setMembershipsError] = useState("");
  const [membershipBusyId, setMembershipBusyId] = useState<string | null>(null);

  const loadCompanies = useCallback(async () => {
    try {
      const res = await fetch("/api/companies", { cache: "no-store" });
      const json = await res.json().catch(() => null);

      if (!res.ok) {
        setCompanies([]);
        setErrorMessage(json?.error?.message ?? "Daftar perusahaan gagal dimuat dari server.");
        return;
      }

      const rows = Array.isArray(json?.data) ? (json.data as CompanyWithJobCount[]) : [];
      setCompanies(rows);
      setErrorMessage("");
    } catch {
      setCompanies([]);
      setErrorMessage("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
    }
  }, []);

  const loadMemberships = useCallback(async () => {
    const result = await apiRequest<{ memberships: AdminMembership[] }>(
      "/api/admin/company-memberships",
      { method: "GET" },
    );

    if (!result.ok) {
      setMemberships([]);
      setMembershipsError(result.message);
      return;
    }

    setMemberships(result.data.memberships);
    setMembershipsError("");
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    setErrorMessage("");
    await Promise.all([loadCompanies(), loadMemberships()]);
    setRefreshing(false);
  }

  async function handleMembershipAction(
    membershipId: string,
    action: "verify" | "revoke",
  ) {
    setMembershipBusyId(membershipId);
    setFeedback(null);

    const result = await apiRequest<{ membershipId: string; status: string }>(
      `/api/admin/company-memberships/${membershipId}`,
      { method: "PATCH", body: { action } },
    );

    if (!result.ok) {
      setMembershipBusyId(null);
      setFeedback({ type: "error", message: result.message });
      return;
    }

    setFeedback({
      type: "success",
      message:
        action === "verify"
          ? "Membership perusahaan berhasil diverifikasi. Rekruter sekarang dapat memublikasikan lowongan."
          : "Akses membership perusahaan dicabut.",
    });
    await loadMemberships();
    setMembershipBusyId(null);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      await Promise.all([loadCompanies(), loadMemberships()]);
      if (!cancelled) {
        setLoading(false);
        setMembershipsLoading(false);
      }
    }

    void loadInitial();

    return () => {
      cancelled = true;
    };
  }, [loadCompanies, loadMemberships]);

  // Filter & Search computation
  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      const matchSearch =
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.industry && c.industry.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (c.location && c.location.toLowerCase().includes(searchQuery.toLowerCase()));

      if (!matchSearch) return false;

      if (activeTab === "active") return c.status === "active";
      if (activeTab === "deleted") return c.status === "deleted";
      return true;
    });
  }, [companies, searchQuery, activeTab]);

  // Statistik metrics ringkas
  const stats = useMemo(() => {
    const total = companies.length;
    const active = companies.filter((c) => c.status === "active").length;
    const deleted = companies.filter((c) => c.status === "deleted").length;
    const totalActiveJobs = companies
      .filter((c) => c.status === "active")
      .reduce((sum, c) => sum + (c.activeJobsCount || 0), 0);

    return { total, active, deleted, totalActiveJobs };
  }, [companies]);

  function handleOpenDeleteModal(company: CompanyWithJobCount) {
    setSelectedCompany(company);
    setIsModalOpen(true);
  }

  function handleCloseModal() {
    setIsModalOpen(false);
    setSelectedCompany(null);
  }

  function handleDeletionSuccess(message: string) {
    if (selectedCompany) {
      setCompanies((prev) =>
        prev.map((c) =>
          c.id === selectedCompany.id
            ? { ...c, status: "deleted", activeJobsCount: 0 }
            : c,
        ),
      );
    }
    setFeedback({ type: "success", message });
    setTimeout(() => setFeedback(null), 6000);
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-8 sm:py-12 px-4 sm:px-6 lg:px-8 font-sans antialiased text-slate-900">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Modern Clean Header (Anti-Slop, No AI Boilerplate) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div className="space-y-1">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
              <Link href="/" className="hover:text-brand transition-colors">
                Dashboard
              </Link>
              <span className="text-slate-300">/</span>
              <span className="text-slate-600 font-semibold">Mitra Perusahaan</span>
            </nav>
            <div className="flex items-center gap-3 pt-0.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Mitra Perusahaan
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 border border-slate-200/60 tabular-nums">
                {stats.total} terdaftar
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Kelola direktori mitra kerja sama dan ketersediaan lowongan aktif.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 active:bg-slate-100 border border-slate-200 rounded-xl transition-all shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <svg
                className={`w-3.5 h-3.5 text-slate-500 ${refreshing ? "animate-spin" : ""}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
              <span>{refreshing ? "Memperbarui..." : "Segarkan"}</span>
            </button>
          </div>
        </div>

        {/* Stat Metric Cards - Minimalist & Sleek */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-4.5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
            <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Total Mitra</span>
            <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{stats.total}</div>
          </div>

          <div className="bg-white p-4.5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
            <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Mitra Aktif</span>
            <div className="text-2xl font-bold tracking-tight text-brand tabular-nums">{stats.active}</div>
          </div>

          <div className="bg-white p-4.5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
            <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Lowongan Aktif</span>
            <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">{stats.totalActiveJobs}</div>
          </div>

          <div className="bg-white p-4.5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
            <span className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">Dinonaktifkan</span>
            <div className="text-2xl font-bold tracking-tight text-slate-400 tabular-nums">{stats.deleted}</div>
          </div>
        </div>

        {/* Floating Feedback Toast */}
        {feedback && (
          <div
            className={`p-4 rounded-2xl border flex items-center justify-between gap-4 shadow-lg animate-in fade-in slide-in-from-top-2 duration-300 ${feedback.type === "success"
                ? "bg-emerald-50/90 border-emerald-200 text-emerald-900"
                : "bg-rose-50/90 border-rose-200 text-rose-900"
              }`}
          >
            <div className="flex items-center gap-3 text-sm font-medium">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${feedback.type === "success"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-rose-100 text-rose-700"
                  }`}
              >
                {feedback.type === "success" ? (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="6" />
                  </svg>
                )}
              </div>
              <span className="leading-snug">{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        )}

        {/* Verifikasi membership perusahaan */}
        <section
          aria-labelledby="membership-heading"
          className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden"
        >
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h2 id="membership-heading" className="text-base font-bold tracking-tight text-slate-900">
                Verifikasi membership perusahaan
              </h2>
              <p className="max-w-2xl text-xs text-slate-500">
                Rekruter hanya dapat memublikasikan lowongan untuk perusahaan yang
                membership-nya terverifikasi. Permintaan baru berstatus menunggu sampai
                ditinjau di sini.
              </p>
            </div>
            <span className="inline-flex items-center self-start rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums sm:self-auto">
              {memberships.filter((membership) => membership.status === "pending").length} menunggu
            </span>
          </div>

          {membershipsLoading ? (
            <div className="py-10 text-center space-y-3" role="status">
              <div
                className="w-8 h-8 border-3 border-brand/20 border-t-brand rounded-full animate-spin mx-auto"
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-slate-500">Memuat membership perusahaan...</p>
            </div>
          ) : membershipsError ? (
            <div className="px-6 py-10 text-center" role="alert">
              <p className="text-sm font-bold text-slate-900">Membership gagal dimuat</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">{membershipsError}</p>
              <button
                type="button"
                onClick={() => {
                  setMembershipsLoading(true);
                  void loadMemberships().then(() => setMembershipsLoading(false));
                }}
                className="mt-4 min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Coba lagi
              </button>
            </div>
          ) : memberships.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-bold text-slate-900">Belum ada membership perusahaan</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
                Membership muncul di sini setelah rekruter mendaftarkan profil perusahaan.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {memberships.map((membership) => {
                const statusMeta = MEMBERSHIP_STATUS_META[membership.status];
                const busy = membershipBusyId !== null;
                const isBusyRow = membershipBusyId === membership.id;

                return (
                  <li
                    key={membership.id}
                    className="p-5 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold tracking-tight text-slate-900">
                        {membership.companyName}
                      </p>
                      <p className="text-xs text-slate-600">
                        {membership.recruiterName} · diajukan {formatDateTime(membership.createdAt)}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {membership.status !== "verified" ? (
                        <button
                          type="button"
                          disabled={busy}
                          aria-busy={isBusyRow}
                          onClick={() => void handleMembershipAction(membership.id, "verify")}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        >
                          {isBusyRow ? "Memproses..." : "Verifikasi"}
                        </button>
                      ) : null}
                      {membership.status !== "revoked" ? (
                        <button
                          type="button"
                          disabled={busy}
                          aria-busy={isBusyRow}
                          onClick={() => void handleMembershipAction(membership.id, "revoke")}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                        >
                          Cabut akses
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Main Content Card Container */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">

          {/* Controls Toolbar: Search & Filter Tabs */}
          <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">

            {/* Filter Tabs */}
            <div className="inline-flex p-1 bg-slate-100/80 rounded-2xl self-start">
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === "all"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                  }`}
              >
                Semua ({stats.total})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("active")}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === "active"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                  }`}
              >
                Aktif ({stats.active})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("deleted")}
                className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${activeTab === "deleted"
                    ? "bg-white text-rose-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-700"
                  }`}
              >
                Dihapus ({stats.deleted})
              </button>
            </div>

            {/* Search Input Box */}
            <div className="relative w-full sm:w-72">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, industri, kota..."
                className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Hapus kata kunci pencarian"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="6" />
                  </svg>
                </button>
              )}
            </div>

          </div>

          {/* Table Area */}
          {loading ? (
            <div className="py-20 text-center space-y-3" role="status">
              <div className="w-8 h-8 border-3 border-brand/20 border-t-brand rounded-full animate-spin mx-auto" aria-hidden="true" />
              <p className="text-xs font-medium text-slate-500">Memuat data mitra perusahaan...</p>
            </div>
          ) : errorMessage ? (
            <div className="px-6 py-16 text-center" role="alert">
              <p className="text-sm font-bold text-slate-900">Data mitra gagal dimuat</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="mt-4 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Coba lagi
              </button>
            </div>
          ) : companies.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-bold text-slate-900">Belum ada perusahaan terdaftar</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
                Direktori akan terisi setelah rekruter atau administrator mendaftarkan
                profil perusahaan.
              </p>
            </div>
          ) : filteredCompanies.length === 0 ? (
            <div className="py-16 text-center space-y-3 max-w-sm mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect width="18" height="18" x="3" y="3" rx="2" />
                  <path d="M3 9h18" />
                  <path d="M9 21V9" />
                </svg>
              </div>
              <p className="text-sm font-bold text-slate-700">Tidak ada perusahaan ditemukan</p>
              <p className="text-xs text-slate-400">
                Coba sesuaikan kata kunci pencarian Anda atau ubah filter tab di atas.
              </p>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-xs font-semibold text-brand hover:underline pt-1 cursor-pointer"
                >
                  Reset Pencarian
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/60 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-4 px-6">Perusahaan</th>
                    <th className="py-4 px-6">Bidang & Domisili</th>
                    <th className="py-4 px-6">Lowongan Aktif</th>
                    <th className="py-4 px-6">Status Akun</th>
                    <th className="py-4 px-6 text-right">Aksi Moderasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredCompanies.map((company) => {
                    const isDeleted = company.status === "deleted";
                    // Initial logo letter
                    const initials = company.name
                      .replace(/^PT\s+|^CV\s+/i, "")
                      .trim()
                      .substring(0, 2)
                      .toUpperCase();

                    return (
                      <tr
                        key={company.id}
                        className={`group transition-colors ${isDeleted
                            ? "bg-slate-50/40 text-slate-400"
                            : "hover:bg-slate-50/70 text-slate-700"
                          }`}
                      >
                        {/* Nama Perusahaan & Avatar */}
                        <td className="py-4.5 px-6">
                          <div className="flex items-center gap-3.5">
                            <div
                              className={`w-11 h-11 rounded-2xl font-bold flex items-center justify-center shrink-0 text-sm tracking-wider shadow-xs border ${isDeleted
                                  ? "bg-slate-100 text-slate-400 border-slate-200"
                                  : "bg-linear-to-br from-brand-soft to-brand-soft-strong text-brand border-brand/20"
                                }`}
                            >
                              {initials}
                            </div>
                            <div className="space-y-0.5">
                              <p className={`font-semibold tracking-tight ${isDeleted ? "text-slate-500 line-through" : "text-slate-900"}`}>
                                {company.name}
                              </p>
                              {company.website ? (
                                <a
                                  href={company.website}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs text-brand hover:underline inline-flex items-center gap-1 font-medium"
                                >
                                  <span>Kunjungi Situs</span>
                                  <svg className="w-3 h-3 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M7 17 17 7" />
                                    <path d="M7 7h10v10" />
                                  </svg>
                                </a>
                              ) : (
                                <span className="text-[11px] text-slate-400 italic">Situs tidak dicantumkan</span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Bidang & Domisili */}
                        <td className="py-4.5 px-6">
                          <div className="space-y-1">
                            <p className="font-medium text-slate-800 text-xs sm:text-sm">
                              {company.industry || "-"}
                            </p>
                            <p className="text-xs text-slate-400 inline-flex items-center gap-1">
                              <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                                <circle cx="12" cy="10" r="3" />
                              </svg>
                              <span>{company.location || "-"}</span>
                            </p>
                          </div>
                        </td>

                        {/* Lowongan Kerja */}
                        <td className="py-4.5 px-6">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold border ${isDeleted
                                ? "bg-slate-100 text-slate-400 border-slate-200"
                                : company.activeJobsCount > 0
                                  ? "bg-amber-50 text-amber-800 border-amber-200/80"
                                  : "bg-slate-50 text-slate-600 border-slate-200/70"
                              }`}
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <rect width="20" height="14" x="2" y="7" rx="2" ry="2" />
                              <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                            </svg>
                            <span>
                              {company.activeJobsCount} aktif / {company.totalJobsCount} total
                            </span>
                          </span>
                        </td>

                        {/* Status Badge */}
                        <td className="py-4.5 px-6">
                          {isDeleted ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Nonaktif (Soft Delete)
                            </span>
                          ) : company.status === "active" ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Ditangguhkan
                            </span>
                          )}
                        </td>

                        {/* Tombol Aksi Hapus */}
                        <td className="py-4.5 px-6 text-right">
                          {isDeleted ? (
                            <span className="text-xs text-slate-400 font-medium italic">
                              Telah Dihapus
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenDeleteModal(company)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200/80 hover:border-rose-600 rounded-xl transition-all duration-200 shadow-2xs hover:shadow-sm cursor-pointer"
                            >
                              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 6h18" />
                                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                              </svg>
                              <span>Hapus Perusahaan</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

        </div>

      </div>

      {/* Pop-up Dialog Konfirmasi Hapus Perusahaan */}
      {selectedCompany && (
        <DeleteCompanyModal
          isOpen={isModalOpen}
          companyId={selectedCompany.id}
          companyName={selectedCompany.name}
          activeJobsCount={selectedCompany.activeJobsCount}
          onClose={handleCloseModal}
          onSuccess={handleDeletionSuccess}
        />
      )}
    </div>
  );
}
