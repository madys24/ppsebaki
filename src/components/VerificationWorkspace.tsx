import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  XCircle,
} from 'lucide-react';
import {
  KpmRecord,
  STATUS_VERIFIKASI_OPTIONS,
  StatusVerifikasi,
  WorkspaceConfig,
} from '../types/kpm';
import {
  buildGoogleMapsUrl,
  buildWhatsappUrl,
  evaluateFieldVerification,
  formatMulaiUsaha,
  formatRupiah,
  getTotalPendapatanKeluarga,
} from '../lib/formatters';
import { DrivePhotoPreview } from './DrivePhotoPreview';
import { StatusIndicator } from './StatusIndicator';
import { ConfirmModal } from './ConfirmModal';

interface VerificationWorkspaceProps {
  records: KpmRecord[];
  config: WorkspaceConfig;
  accessToken: string | null;
  isAdmin?: boolean;
  focusedRecordId: string | null;
  onSelectRecordId: (id: string | null) => void;
  onUpdateVerification: (
    record: KpmRecord,
    nextStatus: StatusVerifikasi,
    catatan: string
  ) => Promise<void>;
  onOpenSetup: () => void;
}

export const VerificationWorkspace: React.FC<VerificationWorkspaceProps> = ({
  records,
  config,
  accessToken,
  isAdmin = true,
  focusedRecordId,
  onSelectRecordId,
  onUpdateVerification,
  onOpenSetup,
}) => {
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'PENDING' | 'VERIFIED'>('ALL');
  const [statusChoice, setStatusChoice] = useState<StatusVerifikasi>('Terverifikasi Lapangan');
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  const filteredQueue = useMemo(() => {
    if (queueFilter === 'PENDING') {
      return records.filter(
        (r) =>
          r.statusVerifikasi === 'Menunggu Verifikasi' ||
          r.statusVerifikasi === 'Perlu Perbaikan'
      );
    }
    if (queueFilter === 'VERIFIED') {
      return records.filter(
        (r) =>
          r.statusVerifikasi === 'Terverifikasi Lapangan' ||
          r.statusVerifikasi === 'Layak Graduasi'
      );
    }
    return records;
  }, [records, queueFilter]);

  const activeRecord = useMemo(() => {
    if (focusedRecordId) {
      const match = records.find((r) => r.idData === focusedRecordId);
      if (match) return match;
    }
    return filteredQueue[0] || records[0] || null;
  }, [focusedRecordId, records, filteredQueue]);

  useEffect(() => {
    if (activeRecord) {
      setStatusChoice(activeRecord.statusVerifikasi);
      setCatatan(activeRecord.catatanVerifikasi || '');
      setSavedFeedback(null);
    }
  }, [activeRecord?.idData, activeRecord?.rowIndex]);

  const executeSaveVerification = async () => {
    if (!activeRecord) return;
    setSaving(true);
    try {
      await onUpdateVerification(activeRecord, statusChoice, catatan.trim());
      setConfirmOpen(false);
      setSavedFeedback(
        `Status verifikasi "${activeRecord.nama}" diperbarui menjadi "${statusChoice}" di Google Sheets.`
      );
    } finally {
      setSaving(false);
    }
  };

  if (!config.spreadsheetId && records.length === 0 && isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <p className="text-base font-semibold text-slate-900">
          Spreadsheet belum terhubung
        </p>
        <p className="text-sm text-slate-500">
          Hubungkan Google Sheets untuk mulai memverifikasi usulan KPM PKH.
        </p>
        <button
          type="button"
          onClick={onOpenSetup}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D6E52] text-white text-sm font-semibold"
        >
          Atur Koneksi Google Sheets
        </button>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <ClipboardCheck className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="text-base font-semibold text-slate-900">
          Belum ada data untuk diverifikasi
        </p>
        <p className="text-sm text-slate-500">
          Data KPM yang diinput petugas lapangan akan muncul di antrean verifikasi ini.
        </p>
      </div>
    );
  }

  const evalCheck = activeRecord ? evaluateFieldVerification(activeRecord) : null;
  const mapsUrl = activeRecord ? buildGoogleMapsUrl(activeRecord.geotagText) : null;

  return (
    <div className="space-y-4">
      {/* Filter Segmented Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {(
            [
              { id: 'ALL', label: `Semua (${records.length})` },
              {
                id: 'PENDING',
                label: `Antrean (${
                  records.filter(
                    (r) =>
                      r.statusVerifikasi === 'Menunggu Verifikasi' ||
                      r.statusVerifikasi === 'Perlu Perbaikan'
                  ).length
                })`,
              },
              {
                id: 'VERIFIED',
                label: `Selesai (${
                  records.filter(
                    (r) =>
                      r.statusVerifikasi === 'Terverifikasi Lapangan' ||
                      r.statusVerifikasi === 'Layak Graduasi'
                  ).length
                })`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setQueueFilter(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                queueFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Queue Selector */}
      <div className="lg:hidden">
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          Pilih KPM untuk Diverifikasi
        </label>
        <select
          value={activeRecord?.idData || ''}
          onChange={(e) => onSelectRecordId(e.target.value)}
          className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
        >
          {filteredQueue.map((rec) => (
            <option key={rec.idData} value={rec.idData}>
              {rec.nama} — {rec.desaKelurahan} ({rec.statusVerifikasi})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Left Queue List */}
        <aside className="hidden lg:block lg:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden max-h-[75vh] overflow-y-auto divide-y divide-slate-100">
          {filteredQueue.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Tidak ada data pada filter ini.
            </div>
          ) : (
            filteredQueue.map((rec) => {
              const selected = activeRecord?.idData === rec.idData;
              const check = evaluateFieldVerification(rec);
              return (
                <button
                  key={`${rec.idData}-${rec.rowIndex}`}
                  type="button"
                  onClick={() => onSelectRecordId(rec.idData)}
                  className={`w-full text-left p-4 transition-colors ${
                    selected
                      ? 'bg-emerald-50/70'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {rec.nama}
                    </p>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      {check.passedCount}/{check.totalCount}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 truncate">
                    {rec.namaUsaha ? `${rec.namaUsaha} (${rec.produkUsaha})` : rec.produkUsaha} · {rec.desaKelurahan}
                  </p>
                  <div className="mt-2">
                    <StatusIndicator status={rec.statusVerifikasi} compact />
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Verification Workbench Main Area */}
        {activeRecord && evalCheck && (
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6">
            {savedFeedback && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-sm text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0D6E52] shrink-0" />
                <span>{savedFeedback}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {activeRecord.nama}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                  NIK {activeRecord.nik} · No. KK {activeRecord.noKk} · Usia {activeRecord.usia} thn
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Desa {activeRecord.desaKelurahan}, Kec. {activeRecord.kecamatan}, {activeRecord.kabupatenKota} · Pendamping: {activeRecord.namaPendamping}
                </p>
                {activeRecord.noWhatsapp && (
                  <div className="mt-2 inline-flex items-center gap-2">
                    <span className="text-xs font-mono tabular-nums font-semibold text-slate-800">
                      WA: {activeRecord.noWhatsapp}
                    </span>
                    {buildWhatsappUrl(activeRecord.noWhatsapp, activeRecord.nama) && (
                      <a
                        href={buildWhatsappUrl(activeRecord.noWhatsapp, activeRecord.nama)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#0D6E52] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Hubungi WA</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
              <StatusIndicator status={activeRecord.statusVerifikasi} />
            </div>

            {/* Photo & Geotag Evidence */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">
                  Foto Lapangan
                </p>
                <DrivePhotoPreview
                  driveFileId={activeRecord.driveFileId}
                  linkFotoDrive={activeRecord.linkFotoDrive}
                  fallbackPhotoDataUrl={activeRecord.photoDataUrl}
                  accessToken={accessToken}
                  alt={`Foto usaha ${activeRecord.nama}`}
                  className="w-full h-52"
                />
                {activeRecord.geotagText && (
                  <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-4 h-4 text-[#0D6E52] shrink-0" />
                      <span className="text-xs font-mono text-slate-800 truncate">
                        {activeRecord.geotagText}
                      </span>
                    </div>
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[#0D6E52] hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        <span>Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Automatic Field Verification Checklist */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-700">
                    Pemeriksaan Kelengkapan Otomatis
                  </p>
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#0D6E52]">
                    {evalCheck.passedCount}/{evalCheck.totalCount} terpenuhi
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {evalCheck.items.map((item) => (
                    <li
                      key={item.label}
                      className="px-3.5 py-2.5 flex items-start justify-between gap-3 bg-white"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.detail}
                        </p>
                      </div>
                      {item.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#0D6E52] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Economic Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div>
                <p className="text-[11px] text-slate-500">Usaha, Produk & Mulai</p>
                <p className="text-xs font-semibold text-slate-900 mt-0.5">
                  {activeRecord.namaUsaha || activeRecord.produkUsaha}
                </p>
                {activeRecord.namaUsaha && (
                  <p className="text-[11px] text-slate-600">
                    {activeRecord.produkUsaha}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">
                  Sejak {formatMulaiUsaha(activeRecord.mulaiUsaha)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Omzet / Bulan</p>
                <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatRupiah(activeRecord.pendapatanKotor)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Bersih Usaha</p>
                <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatRupiah(activeRecord.pendapatanBersih)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Total Keluarga</p>
                <p className="text-sm font-bold font-mono tabular-nums text-[#0D6E52] mt-0.5">
                  {formatRupiah(getTotalPendapatanKeluarga(activeRecord))}
                </p>
              </div>
            </div>

            {activeRecord.keterangan && (
              <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <span className="font-semibold text-slate-900">Keterangan Lapangan: </span>
                {activeRecord.keterangan}
              </div>
            )}

            {/* Verification Decision Form (Admin with Google Sheets Row) */}
            {isAdmin && activeRecord.rowIndex ? (
              <div className="pt-3 border-t border-slate-200 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Keputusan Verifikasi Lapangan
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STATUS_VERIFIKASI_OPTIONS.map((st) => {
                    const active = statusChoice === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusChoice(st)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#0D6E52] border-[#0D6E52] text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Catatan Verifikator
                  </label>
                  <textarea
                    rows={3}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Tuliskan hasil pengecekan langsung di lokasi usaha atau alasan perbaikan..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    disabled={saving}
                    className="w-full sm:w-auto min-h-[48px] px-6 py-2.5 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ClipboardCheck className="w-4 h-4" />
                    )}
                    <span>Simpan Hasil Verifikasi</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-3 border-t border-slate-200 text-xs text-slate-500">
                {!isAdmin
                  ? 'Mode baca untuk akun Pendamping. Perubahan status verifikasi di Google Sheets dilakukan oleh Admin.'
                  : 'Data ini masih berada di antrean cloud. Sinkronkan ke Google Sheets terlebih dahulu untuk memperbarui status verifikasi.'}
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="Simpan Status Verifikasi ke Google Sheets?"
        description={`Status verifikasi untuk "${activeRecord?.nama}" (Baris #${activeRecord?.rowIndex}) akan diperbarui langsung pada Google Sheet "${config.spreadsheetTitle}".`}
        details={[
          `Status Baru: ${statusChoice}`,
          `Catatan: ${catatan.trim() || '(Tidak ada catatan)'}`,
        ]}
        confirmLabel="Simpan Verifikasi"
        loading={saving}
        onConfirm={executeSaveVerification}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
