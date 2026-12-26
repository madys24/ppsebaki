import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  Loader2,
  LogOut,
  MessageCircle,
  PlusCircle,
  RefreshCw,
  Share2,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  AllowedAccount,
  KABUPATEN_LOCKED,
  KECAMATAN_LOCKED,
  PENDAMPING_OPTIONS,
  StaffAccess,
  StaffRole,
  WorkspaceConfig,
} from '../types/kpm';
import {
  buildWhatsappUrl,
  extractSpreadsheetIdFromInput,
  getBulanUsulanOptions,
  getCurrentBulanUsulan,
} from '../lib/formatters';
import {
  createDatabaseSpreadsheet,
  ensureSheetHeaders,
  inspectSpreadsheet,
} from '../lib/googleSheets';
import { ensurePhotoFolder } from '../lib/googleDrive';
import { ServerPendingSubmission } from '../lib/backendApi';
import { ConfirmModal } from './ConfirmModal';
import { AccountsPanel } from './AccountsPanel';

interface GoogleSetupPanelProps {
  user: User | null;
  staffAccess: StaffAccess | null;
  accessToken: string | null;
  config: WorkspaceConfig;
  pendingSubmissions: ServerPendingSubmission[];
  syncingPending: boolean;
  allowedAccounts: AllowedAccount[];
  loadingAccounts: boolean;
  onAddAccount: (account: {
    email: string;
    displayName: string;
    role: StaffRole;
    namaPendamping: string;
  }) => Promise<void>;
  onDeleteAccount: (email: string) => Promise<void>;
  onConfigChange: (next: WorkspaceConfig) => Promise<void>;
  onSyncPendingSubmissions: () => Promise<void>;
  onDeleteServerSubmission: (idData: string) => Promise<void>;
  onRefreshData: () => Promise<void>;
  onLogout: () => Promise<void>;
  onRequireReauth: () => Promise<void>;
}

export const GoogleSetupPanel: React.FC<GoogleSetupPanelProps> = ({
  user,
  staffAccess,
  accessToken,
  config,
  pendingSubmissions,
  syncingPending,
  allowedAccounts,
  loadingAccounts,
  onAddAccount,
  onDeleteAccount,
  onConfigChange,
  onSyncPendingSubmissions,
  onDeleteServerSubmission,
  onRefreshData,
  onLogout,
  onRequireReauth,
}) => {
  const isAdmin = staffAccess?.role === 'admin';
  const [sheetUrlInput, setSheetUrlInput] = useState(config.spreadsheetId || '');
  const [availableTabs, setAvailableTabs] = useState<
    { sheetId: number; title: string }[]
  >([]);
  const [pendingMeta, setPendingMeta] = useState<{
    spreadsheetId: string;
    title: string;
  } | null>(null);
  const [selectedTab, setSelectedTab] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmHeaderModal, setConfirmHeaderModal] = useState<{
    open: boolean;
    spreadsheetId: string;
    title: string;
    sheetName: string;
    sheetId: number;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [defaultPendampingDraft, setDefaultPendampingDraft] = useState(
    config.defaultPendamping || ''
  );
  const [activeBulanDraft, setActiveBulanDraft] = useState(
    config.activeBulanUsulan || ''
  );
  const bulanOptions = getBulanUsulanOptions();
  const currentMonthLabel = getCurrentBulanUsulan();

  const publicShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';

  const handleCopyShareUrl = async () => {
    if (!publicShareUrl) return;
    try {
      await navigator.clipboard.writeText(publicShareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCreateNewDatabase = async () => {
    if (!accessToken) {
      await onRequireReauth();
      return;
    }
    setBusyAction('create');
    setFeedback(null);
    try {
      const folder = await ensurePhotoFolder(accessToken, config.driveFolderId);
      const sheet = await createDatabaseSpreadsheet(accessToken);
      const next: WorkspaceConfig = {
        ...config,
        spreadsheetId: sheet.spreadsheetId,
        spreadsheetTitle: sheet.title,
        sheetName: sheet.sheetName,
        driveFolderId: folder.id,
        driveFolderName: folder.name,
      };
      await onConfigChange(next);
      setSheetUrlInput(sheet.spreadsheetId);
      setPendingMeta(null);
      setAvailableTabs([]);
      setFeedback({
        type: 'success',
        message: `Database "${sheet.title}" dan folder Drive "${folder.name}" siap digunakan.`,
      });
      await onRefreshData();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membuat spreadsheet baru.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setBusyAction(null);
    }
  };

  const handleInspectExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) {
      await onRequireReauth();
      return;
    }
    const id = extractSpreadsheetIdFromInput(sheetUrlInput);
    if (!id) {
      setFeedback({
        type: 'error',
        message: 'Masukkan tautan atau ID Google Spreadsheet yang valid.',
      });
      return;
    }
    setBusyAction('inspect');
    setFeedback(null);
    try {
      const meta = await inspectSpreadsheet(accessToken, id);
      if (meta.sheets.length === 0) {
        throw new Error('Spreadsheet tidak memiliki lembar kerja (sheet).');
      }
      setPendingMeta({ spreadsheetId: meta.spreadsheetId, title: meta.title });
      setAvailableTabs(meta.sheets);
      const preferred =
        meta.sheets.find((s) => s.title === 'Data KPM') || meta.sheets[0];
      setSelectedTab(preferred.title);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal membaca Google Spreadsheet. Pastikan Anda memiliki akses edit.';
      setFeedback({ type: 'error', message: msg });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmConnectTab = async () => {
    if (!accessToken || !pendingMeta || !selectedTab) return;
    const chosen = availableTabs.find((t) => t.title === selectedTab);
    if (!chosen) return;
    setConfirmHeaderModal({
      open: true,
      spreadsheetId: pendingMeta.spreadsheetId,
      title: pendingMeta.title,
      sheetName: chosen.title,
      sheetId: chosen.sheetId,
    });
  };

  const executeConnectTab = async () => {
    if (!accessToken || !confirmHeaderModal) return;
    setBusyAction('connect');
    setFeedback(null);
    try {
      const folder = await ensurePhotoFolder(accessToken, config.driveFolderId);
      await ensureSheetHeaders(
        accessToken,
        confirmHeaderModal.spreadsheetId,
        confirmHeaderModal.sheetName,
        confirmHeaderModal.sheetId
      );
      const next: WorkspaceConfig = {
        ...config,
        spreadsheetId: confirmHeaderModal.spreadsheetId,
        spreadsheetTitle: confirmHeaderModal.title,
        sheetName: confirmHeaderModal.sheetName,
        driveFolderId: folder.id,
        driveFolderName: folder.name,
      };
      await onConfigChange(next);
      setConfirmHeaderModal(null);
      setPendingMeta(null);
      setAvailableTabs([]);
      setFeedback({
        type: 'success',
        message: `Terhubung ke "${next.spreadsheetTitle}" (Tab: ${next.sheetName}).`,
      });
      await onRefreshData();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghubungkan spreadsheet.';
      setFeedback({ type: 'error', message: msg });
      setConfirmHeaderModal(null);
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnsureDriveFolder = async () => {
    if (!accessToken) {
      await onRequireReauth();
      return;
    }
    setBusyAction('folder');
    setFeedback(null);
    try {
      const folder = await ensurePhotoFolder(accessToken, config.driveFolderId);
      await onConfigChange({
        ...config,
        driveFolderId: folder.id,
        driveFolderName: folder.name,
      });
      setFeedback({
        type: 'success',
        message: `Folder Google Drive "${folder.name}" terverifikasi aktif.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal mengakses Google Drive.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePublicDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('defaults');
    setFeedback(null);
    try {
      await onConfigChange({
        ...config,
        defaultPendamping: defaultPendampingDraft.trim(),
        defaultKabupaten: KABUPATEN_LOCKED,
        activeBulanUsulan: activeBulanDraft.trim(),
      });
      setFeedback({
        type: 'success',
        message: 'Isian bawaan untuk formulir KPM berhasil disimpan.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Share2 className="w-4 h-4 text-[#0D6E52]" />
              <span>Tautan Formulir Pengusulan Mandiri untuk KPM</span>
            </div>
            <p className="text-xs text-slate-500">
              Bagikan tautan ini ke grup WhatsApp KPM agar KPM dapat langsung mengisi usulan tanpa login Google.
            </p>
            <p className="text-xs font-mono text-slate-700 truncate bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 mt-1">
              {publicShareUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyShareUrl}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {copiedLink ? 'Tautan Disalin!' : 'Salin Tautan KPM'}
          </button>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Akun Pendamping Aktif
              </h2>
              <p className="text-xs text-slate-500">
                Anda masuk dengan akses Pendamping PKH untuk melihat hasil entrian KPM.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Nama Akun</span>
              <span className="font-semibold text-slate-900 text-right">
                {staffAccess?.displayName || user?.displayName || '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Email Google</span>
              <span className="font-mono text-xs text-slate-800 text-right break-all">
                {staffAccess?.email || user?.email || '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Peran</span>
              <span className="font-semibold text-[#0D6E52]">Pendamping PKH</span>
            </div>
            {staffAccess?.namaPendamping && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Nama Pendamping</span>
                <span className="font-medium text-slate-900 text-right">
                  {staffAccess.namaPendamping}
                </span>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Pengaturan tautan Google Sheets, folder Google Drive, dan penambahan akun petugas hanya dapat dikelola oleh Admin.
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar dari Portal</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Share Link Card for KPM Self-Submission */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Share2 className="w-4 h-4 text-[#0D6E52]" />
            <span>Tautan Formulir Pengusulan Mandiri untuk KPM</span>
          </div>
          <p className="text-xs text-slate-500">
            Bagikan tautan ini ke grup WhatsApp KPM. KPM dapat langsung mengisi tanpa perlu login Google.
          </p>
          <p className="text-xs font-mono text-slate-700 truncate bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 mt-1">
            {publicShareUrl}
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopyShareUrl}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          {copiedLink ? 'Tautan Disalin!' : 'Salin Tautan KPM'}
        </button>
      </section>

      {/* Incoming KPM Submissions Pending Sync */}
      {pendingSubmissions.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-amber-950">
                Usulan Mandiri KPM Masuk ({pendingSubmissions.length} belum masuk Google Sheets)
              </h3>
              <p className="text-sm text-amber-900 mt-1">
                Kirim usulan yang telah diisi KPM ke Google Sheets dan unggah fotonya ke Google Drive Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={onSyncPendingSubmissions}
              disabled={syncingPending || !config.spreadsheetId}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {syncingPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>
                {syncingPending ? 'Menyinkronkan...' : 'Sinkronkan Semua ke Google'}
              </span>
            </button>
          </div>
          <ul className="divide-y divide-amber-200/70 bg-white/80 rounded-xl border border-amber-200">
            {pendingSubmissions.map((item) => {
              const waHref = item.noWhatsapp
                ? buildWhatsappUrl(item.noWhatsapp, item.nama)
                : null;
              return (
                <li
                  key={item.idData}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {item.nama} · {item.namaUsaha ? `${item.namaUsaha} (${item.produkUsaha})` : item.produkUsaha}
                    </p>
                    <p className="text-xs text-slate-600 font-mono tabular-nums">
                      {item.nik} · Desa {item.desaKelurahan} ·{' '}
                      {item.noWhatsapp ? `WA ${item.noWhatsapp} · ` : ''}
                      {item.photoFileName ? 'Dengan Foto' : 'Tanpa Foto'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {waHref && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#0D6E52] text-xs font-semibold inline-flex items-center gap-1"
                        title="Hubungi via WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">WA</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteServerSubmission(item.idData)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-red-700 rounded-lg"
                      title="Hapus usulan masuk"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Google Sheets Connection */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Database Google Sheets (Admin)
              </h2>
              <p className="text-xs text-slate-500">
                Menyimpan seluruh 28 kolom rekapitulasi KPM PKH (termasuk WhatsApp)
              </p>
            </div>
          </div>

          {config.spreadsheetId ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div>
                <p className="text-xs text-slate-500">Spreadsheet Terhubung</p>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">
                  {config.spreadsheetTitle || 'Database KPM PKH'}
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Tab aktif:{' '}
                  <span className="font-medium text-slate-900">
                    {config.sheetName}
                  </span>{' '}
                  · ID:{' '}
                  <span className="font-mono text-[11px]">
                    {config.spreadsheetId.slice(0, 14)}...
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1.5"
                >
                  <span>Buka Google Sheet</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={onRefreshData}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Segarkan Data</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
              Belum ada Google Sheet yang terhubung. Buat spreadsheet baru otomatis atau hubungkan tautan spreadsheet yang sudah ada.
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 space-y-4">
            <button
              type="button"
              onClick={handleCreateNewDatabase}
              disabled={busyAction !== null}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {busyAction === 'create' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PlusCircle className="w-4 h-4" />
              )}
              <span>
                {busyAction === 'create'
                  ? 'Membuat Spreadsheet & Folder...'
                  : 'Buat Spreadsheet Database Baru Otomatis'}
              </span>
            </button>

            <form onSubmit={handleInspectExisting} className="space-y-2.5">
              <label className="block text-xs font-medium text-slate-700">
                Atau hubungkan ke Google Sheet yang sudah ada (Tempel URL / ID)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={sheetUrlInput}
                  onChange={(e) => setSheetUrlInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
                />
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {busyAction === 'inspect' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  <span>Periksa Sheet</span>
                </button>
              </div>
            </form>

            {pendingMeta && availableTabs.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-800">
                  Ditemukan: {pendingMeta.title}
                </p>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    Pilih Tab Lembar Kerja
                  </label>
                  <select
                    value={selectedTab}
                    onChange={(e) => setSelectedTab(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                  >
                    {availableTabs.map((tab) => (
                      <option key={tab.sheetId} value={tab.title}>
                        {tab.title}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmConnectTab}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold"
                >
                  Gunakan Tab Ini sebagai Database
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Google Drive + Public Form Defaults */}
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center shrink-0">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Penyimpanan Foto Google Drive
                </h2>
                <p className="text-xs text-slate-500">
                  Foto usaha KPM otomatis diunggah ke folder khusus ini
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">Folder Foto Usaha</p>
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {config.driveFolderName || 'Foto Usaha KPM PKH Graduasi'}
                </p>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  {config.driveFolderId
                    ? `ID: ${config.driveFolderId.slice(0, 14)}...`
                    : 'Akan dibuat otomatis saat sinkronisasi foto pertama'}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                {config.driveFolderId ? (
                  <a
                    href={`https://drive.google.com/drive/folders/${config.driveFolderId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1.5"
                  >
                    <span>Buka Folder</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleEnsureDriveFolder}
                    disabled={busyAction !== null}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1.5"
                  >
                    <span>Siapkan Folder</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Isian Bawaan Formulir KPM & Akun Admin
                </h2>
                <p className="text-xs text-slate-500">
                  Membantu KPM agar wilayah & nama pendamping terisi otomatis saat membuka formulir
                </p>
              </div>
            </div>

            <form onSubmit={handleSavePublicDefaults} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nama Pendamping Bawaan
                  </label>
                  <select
                    value={defaultPendampingDraft}
                    onChange={(e) => setDefaultPendampingDraft(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
                  >
                    <option value="">-- KPM Memilih Sendiri --</option>
                    {PENDAMPING_OPTIONS.map((nama, idx) => (
                      <option key={nama} value={nama}>
                        {idx + 1}. {nama}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Wilayah Terkunci
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`${KABUPATEN_LOCKED} · Kec. ${KECAMATAN_LOCKED}`}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-700 cursor-default focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Bulan Aktif Usulan yang Dibuka untuk KPM
                  </label>
                  <select
                    value={activeBulanDraft}
                    onChange={(e) => setActiveBulanDraft(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
                  >
                    <option value="">
                      Otomatis Bulan Berjalan ({currentMonthLabel})
                    </option>
                    {bulanOptions.map((b) => (
                      <option key={b} value={b}>
                        Buka Khusus Bulan: {b}
                      </option>
                    ))}
                    {activeBulanDraft &&
                      !bulanOptions.includes(activeBulanDraft) && (
                        <option value={activeBulanDraft}>
                          Buka Khusus Bulan: {activeBulanDraft}
                        </option>
                      )}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Periode yang tampil dan tercatat otomatis pada formulir pengusulan mandiri KPM.
                  </p>
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                {busyAction === 'defaults' ? 'Menyimpan...' : 'Simpan Pengaturan Formulir'}
              </button>
            </form>

            {user && (
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Akun Admin Aktif</p>
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {user.displayName || user.email} · {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Staff Accounts Management (Admin & Pendamping) */}
      <AccountsPanel
        accounts={allowedAccounts}
        loading={loadingAccounts}
        onAddAccount={onAddAccount}
        onDeleteAccount={onDeleteAccount}
      />

      <ConfirmModal
        open={Boolean(confirmHeaderModal?.open)}
        title="Hubungkan Spreadsheet Database?"
        description={`Aplikasi akan terhubung ke "${confirmHeaderModal?.title}" pada tab "${confirmHeaderModal?.sheetName}". Jika baris judul (A1:AB1) masih kosong, sistem akan menambahkan 28 kolom standar pendataan KPM PKH Graduasi.`}
        details={[
          `Spreadsheet: ${confirmHeaderModal?.title}`,
          `Tab: ${confirmHeaderModal?.sheetName}`,
          'Baris data yang sudah ada tidak akan ditimpa.',
        ]}
        confirmLabel="Hubungkan Spreadsheet"
        loading={busyAction === 'connect'}
        onConfirm={executeConnectTab}
        onCancel={() => setConfirmHeaderModal(null)}
      />
    </div>
  );
};
