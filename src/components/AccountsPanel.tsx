import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AllowedAccount,
  PENDAMPING_OPTIONS,
  StaffRole,
} from '../types/kpm';
import { PRIMARY_ADMIN_EMAIL } from '../lib/backendApi';
import { ConfirmModal } from './ConfirmModal';

interface AccountsPanelProps {
  accounts: AllowedAccount[];
  loading: boolean;
  onAddAccount: (account: {
    email: string;
    displayName: string;
    role: StaffRole;
    namaPendamping: string;
  }) => Promise<void>;
  onDeleteAccount: (email: string) => Promise<void>;
}

const EMAIL_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;

export const AccountsPanel: React.FC<AccountsPanelProps> = ({
  accounts,
  loading,
  onAddAccount,
  onDeleteAccount,
}) => {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<StaffRole>('pendamping');
  const [namaPendamping, setNamaPendamping] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AllowedAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = (displayName.trim() || namaPendamping.trim()).slice(0, 120);

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setFeedback({
        type: 'error',
        message: 'Masukkan alamat email akun Google yang valid.',
      });
      return;
    }
    if (cleanEmail === PRIMARY_ADMIN_EMAIL) {
      setFeedback({
        type: 'error',
        message: 'Email ini sudah terdaftar sebagai Admin Utama.',
      });
      return;
    }
    if (!cleanName) {
      setFeedback({
        type: 'error',
        message: 'Nama lengkap atau pilihan nama pendamping wajib diisi.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      await onAddAccount({
        email: cleanEmail,
        displayName: cleanName,
        role,
        namaPendamping: namaPendamping.trim(),
      });
      setEmail('');
      setDisplayName('');
      setNamaPendamping('');
      setRole('pendamping');
      setFeedback({
        type: 'success',
        message: `Akun "${cleanEmail}" berhasil ditambahkan sebagai ${
          role === 'admin' ? 'Admin' : 'Pendamping'
        }. Akun tersebut sekarang dapat masuk ke Portal Admin untuk membuka hasil entrian KPM.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal menyimpan akun petugas.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await onDeleteAccount(deleteTarget.email);
      setFeedback({
        type: 'success',
        message: `Akses akun "${deleteTarget.email}" telah dicabut.`,
      });
      setDeleteTarget(null);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal menghapus akun petugas.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSelectPendamping = (val: string) => {
    setNamaPendamping(val);
    if (val && !displayName.trim()) {
      setDisplayName(val);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
          <Users className="w-5 h-5" />
        </div>
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-slate-900">
            Akun Admin & Pendamping PKH
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Daftarkan akun Google petugas agar dapat masuk ke Portal Admin dan membuka seluruh hasil entrian KPM.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Add Account Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Akun Google <span className="text-red-600">*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contoh: pendamping@gmail.com"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 font-mono placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Peran Akses <span className="text-red-600">*</span>
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            >
              <option value="pendamping">
                Pendamping — Lihat hasil entrian KPM & kontak WA
              </option>
              <option value="admin">
                Admin — Kelola penuh data, pengaturan & akun
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kaitkan Nama Pendamping PKH (Opsional)
            </label>
            <select
              value={namaPendamping}
              onChange={(e) => handleSelectPendamping(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            >
              <option value="">-- Tidak Dikaitkan / Semua --</option>
              {PENDAMPING_OPTIONS.map((nama, idx) => (
                <option key={nama} value={nama}>
                  {idx + 1}. {nama}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Tampilan Akun <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Contoh: Arief Darmawan"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-600 leading-relaxed max-w-xl">
            Akun <strong>Pendamping</strong> dapat langsung melihat seluruh entrian KPM & menghubungi WhatsApp tanpa login Google Sheets. Jika ingin mengedit file Google Sheets langsung, bagikan akses edit file spreadsheet ke email tersebut.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            <span>{submitting ? 'Menyimpan...' : 'Tambah Akun'}</span>
          </button>
        </div>
      </form>

      {/* Registered Accounts List */}
      <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
        {/* Primary Admin Row */}
        <div className="px-4 py-3.5 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0D6E52] shrink-0" />
              <p className="text-sm font-semibold text-slate-900 truncate">
                Admin Utama
              </p>
            </div>
            <p className="text-xs font-mono text-slate-600 truncate mt-0.5">
              {PRIMARY_ADMIN_EMAIL}
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0D6E52] whitespace-nowrap shrink-0">
            Dilindungi
          </span>
        </div>

        {loading && accounts.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#0D6E52]" />
            <span>Memuat daftar akun...</span>
          </div>
        ) : accounts.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-slate-500">
            Belum ada akun Admin atau Pendamping tambahan. Tambahkan email Google di atas agar petugas lain dapat membuka hasil entrian KPM.
          </div>
        ) : (
          accounts.map((acc) => (
            <div
              key={acc.email}
              className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {acc.displayName}
                </p>
                <p className="text-xs text-slate-600 truncate mt-0.5">
                  <span className="font-mono">{acc.email}</span>
                  <span aria-hidden="true"> · </span>
                  <span
                    className={
                      acc.role === 'admin'
                        ? 'font-semibold text-[#0D6E52]'
                        : 'font-semibold text-slate-800'
                    }
                  >
                    {acc.role === 'admin' ? 'Admin' : 'Pendamping'}
                  </span>
                  {acc.namaPendamping && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>PKH: {acc.namaPendamping}</span>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(acc)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 hover:border-red-200 hover:bg-red-50 text-xs font-semibold text-slate-600 hover:text-red-700 inline-flex items-center gap-1.5 shrink-0 transition-colors"
                title="Cabut akses akun"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Hapus</span>
              </button>
            </div>
          ))
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Cabut Akses Akun Petugas?"
        description={`Akun "${deleteTarget?.email}" tidak akan bisa lagi masuk ke Portal Admin untuk membuka hasil entrian KPM.`}
        details={[
          `Nama: ${deleteTarget?.displayName || '-'}`,
          `Peran: ${deleteTarget?.role === 'admin' ? 'Admin' : 'Pendamping'}`,
        ]}
        confirmLabel="Ya, Cabut Akses"
        loading={deleting}
        onConfirm={executeDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
};
