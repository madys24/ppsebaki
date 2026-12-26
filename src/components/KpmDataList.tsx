import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  KLASTER_OPTIONS,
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
import { ConfirmModal } from './ConfirmModal';
import { StatusIndicator } from './StatusIndicator';

interface KpmDataListProps {
  records: KpmRecord[];
  loading: boolean;
  error: string | null;
  config: WorkspaceConfig;
  accessToken: string | null;
  isAdmin?: boolean;
  viewingSource?: 'sheets' | 'cloud';
  onRefresh: () => Promise<void>;
  onCreateNew: () => void;
  onEditRecord: (record: KpmRecord) => void;
  onDeleteRecord: (record: KpmRecord, alsoDeleteDrivePhoto: boolean) => Promise<void>;
  onOpenVerify: (record: KpmRecord) => void;
  onOpenSetup: () => void;
}

export const KpmDataList: React.FC<KpmDataListProps> = ({
  records,
  loading,
  error,
  config,
  accessToken,
  isAdmin = true,
  viewingSource = 'sheets',
  onRefresh,
  onCreateNew,
  onEditRecord,
  onDeleteRecord,
  onOpenVerify,
  onOpenSetup,
}) => {
  const [search, setSearch] = useState('');
  const [klasterFilter, setKlasterFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedRecord, setSelectedRecord] = useState<KpmRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KpmRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (klasterFilter !== 'ALL' && rec.klasterUsaha !== klasterFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && rec.statusVerifikasi !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.nama.toLowerCase().includes(q) ||
        rec.nik.includes(q) ||
        (rec.noWhatsapp || '').includes(q) ||
        rec.desaKelurahan.toLowerCase().includes(q) ||
        rec.kecamatan.toLowerCase().includes(q) ||
        rec.produkUsaha.toLowerCase().includes(q) ||
        rec.namaUsaha.toLowerCase().includes(q) ||
        rec.namaPendamping.toLowerCase().includes(q)
      );
    });
  }, [records, search, klasterFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = records.length;
    const layak = records.filter(
      (r) => r.statusVerifikasi === 'Layak Graduasi' || r.statusVerifikasi === 'Terverifikasi Lapangan'
    ).length;
    const menunggu = records.filter(
      (r) => r.statusVerifikasi === 'Menunggu Verifikasi'
    ).length;
    const avgNet =
      total > 0
        ? Math.round(
            records.reduce(
              (acc, r) => acc + Number(r.pendapatanBersih || 0),
              0
            ) / total
          )
        : 0;
    return { total, layak, menunggu, avgNet };
  }, [records]);

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Nama Pendamping',
      'Bulan Aktif Usulan',
      'Nama',
      'NIK',
      'No KK',
      'No WhatsApp',
      'Usia',
      'Tahun Kepesertaan',
      'Kabupaten/Kota',
      'Kecamatan',
      'Desa/Kelurahan',
      'Klaster Usaha',
      'Nama Usaha / Merk',
      'Produk Usaha',
      'Mulai Usaha',
      'Pendapatan Kotor',
      'Pendapatan Bersih',
      'Pendapatan Luar Usaha',
      'Total Pendapatan Keluarga',
      'Bansos Diterima',
      'Geotag',
      'Link Foto Drive',
      'Keterangan',
      'Status Verifikasi',
      'Catatan Verifikasi',
    ];
    const esc = (v: unknown) => {
      const s = String(v ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = filtered.map((r) => [
      r.idData,
      r.namaPendamping,
      r.bulanAktifUsulan,
      r.nama,
      `'${r.nik}`,
      `'${r.noKk}`,
      r.noWhatsapp ? `'${r.noWhatsapp}` : '',
      r.usia,
      r.tahunKepesertaan,
      r.kabupatenKota,
      r.kecamatan,
      r.desaKelurahan,
      r.klasterUsaha,
      r.namaUsaha,
      r.produkUsaha,
      formatMulaiUsaha(r.mulaiUsaha),
      r.pendapatanKotor,
      r.pendapatanBersih,
      r.pendapatanLuarUsaha,
      getTotalPendapatanKeluarga(r),
      r.bansosDiterima.join(', '),
      r.geotagText,
      r.linkFotoDrive,
      r.keterangan,
      r.statusVerifikasi,
      r.catatanVerifikasi,
    ]);
    const csv =
      '\uFEFF' +
      [headers.map(esc).join(','), ...rows.map((row) => row.map(esc).join(','))].join(
        '\n'
      );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KPM_PKH_Graduasi_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteRecord(deleteTarget, Boolean(deleteTarget.driveFileId));
      if (selectedRecord?.idData === deleteTarget.idData) {
        setSelectedRecord(null);
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (!config.spreadsheetId && records.length === 0 && isAdmin && !loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center mx-auto">
          <FileSpreadsheet className="w-6 h-6" />
        </div>
        <div className="max-w-md mx-auto space-y-1.5">
          <h2 className="text-lg font-semibold text-slate-900">
            Hubungkan Google Sheets Terlebih Dahulu
          </h2>
          <p className="text-sm text-slate-600">
            Data KPM PKH dibaca langsung secara real-time dari Google Spreadsheet Anda. Buat spreadsheet baru otomatis atau hubungkan spreadsheet yang sudah ada.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSetup}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          <span>Atur Koneksi Google Sheets</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {viewingSource === 'cloud' && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl px-4 py-3 text-xs sm:text-sm text-emerald-950">
          Menampilkan rekap langsung dari penyimpanan cloud ({records.length} usulan KPM).
          {!isAdmin &&
            ' Jika Anda memerlukan akses edit Google Sheets langsung, minta Admin membagikan file spreadsheet ke email Google Anda.'}
        </div>
      )}
      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500 font-medium">Total Usulan KPM</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500 font-medium">Terverifikasi / Layak</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0D6E52] mt-1">
            {stats.layak}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500 font-medium">Menunggu Verifikasi</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {stats.menunggu}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-xs text-slate-500 font-medium">Rata-rata Bersih Usaha</p>
          <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 mt-1 truncate">
            {formatRupiah(stats.avgNet)}
          </p>
        </div>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama KPM, NIK, WhatsApp, desa, nama usaha, produk, atau pendamping..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex gap-2">
            <select
              value={klasterFilter}
              onChange={(e) => setKlasterFilter(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-800"
            >
              <option value="ALL">Semua Klaster</option>
              {KLASTER_OPTIONS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.value}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-800"
            >
              <option value="ALL">Semua Status</option>
              {STATUS_VERIFIKASI_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-sm text-red-900">
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && records.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="p-4 animate-pulse flex items-center justify-between gap-4">
              <div className="space-y-2 flex-1">
                <div className="h-4 bg-slate-200 rounded w-48" />
                <div className="h-3 bg-slate-100 rounded w-72" />
              </div>
              <div className="h-4 bg-slate-200 rounded w-24" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">
            {records.length === 0
              ? 'Belum ada data KPM yang tercatat'
              : 'Tidak ada data yang sesuai filter pencarian'}
          </p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {records.length === 0
              ? 'Mulai input data KPM PKH langsung di lokasi usaha untuk menyimpan ke Google Sheets dan Google Drive.'
              : 'Coba ubah kata kunci pencarian atau pilih filter klaster lainnya.'}
          </p>
          {records.length === 0 && isAdmin && (
            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Input KPM Pertama</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile List View (< lg) */}
          <div className="lg:hidden bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
            {filtered.map((rec) => {
              const totalKel = getTotalPendapatanKeluarga(rec);
              const evalCheck = evaluateFieldVerification(rec);
              return (
                <button
                  key={`${rec.idData}-${rec.rowIndex}`}
                  type="button"
                  onClick={() => setSelectedRecord(rec)}
                  className="w-full text-left p-4 hover:bg-slate-50 active:bg-slate-100 transition-colors flex items-center justify-between gap-3 min-h-[72px]"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {rec.nama}
                      </p>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                        {formatRupiah(totalKel)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 truncate">
                      {rec.namaUsaha ? `${rec.namaUsaha} (${rec.produkUsaha || '-'})` : rec.produkUsaha || '-'} · {rec.klasterUsaha || '-'} · {rec.desaKelurahan}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 pt-0.5">
                      <StatusIndicator status={rec.statusVerifikasi} compact />
                      {rec.noWhatsapp && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-700">
                            {rec.noWhatsapp}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {evalCheck.passedCount}/{evalCheck.totalCount} syarat
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Desktop High-Density Table View (lg:) */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Nama KPM & NIK</th>
                    <th className="py-3 px-4">Wilayah</th>
                    <th className="py-3 px-4">Klaster & Produk</th>
                    <th className="py-3 px-4 text-right">Omzet / Bln</th>
                    <th className="py-3 px-4 text-right">Total Keluarga</th>
                    <th className="py-3 px-4">Status Verifikasi</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((rec) => (
                    <tr
                      key={`${rec.idData}-${rec.rowIndex}`}
                      onClick={() => setSelectedRecord(rec)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{rec.nama}</p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {rec.nik} · {rec.usia} thn · {rec.bansosDiterima.join(', ')}
                        </p>
                        {rec.noWhatsapp && (
                          <p className="text-xs text-[#0D6E52] font-mono tabular-nums mt-0.5">
                            WA: {rec.noWhatsapp}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-900">{rec.desaKelurahan}</p>
                        <p className="text-xs text-slate-500">
                          {rec.kecamatan} · {rec.kabupatenKota}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">
                          {rec.namaUsaha || rec.produkUsaha}
                        </p>
                        <p className="text-xs text-slate-500">
                          {rec.namaUsaha ? `${rec.produkUsaha} · ` : ''}
                          {rec.klasterUsaha}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatRupiah(rec.pendapatanKotor)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatRupiah(getTotalPendapatanKeluarga(rec))}
                      </td>
                      <td className="py-3 px-4">
                        <StatusIndicator status={rec.statusVerifikasi} compact />
                      </td>
                      <td
                        className="py-3 px-4 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {rec.noWhatsapp && buildWhatsappUrl(rec.noWhatsapp, rec.nama) && (
                            <a
                              href={buildWhatsappUrl(rec.noWhatsapp, rec.nama)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-lg text-[#0D6E52] hover:bg-emerald-50"
                              title="Hubungi WhatsApp"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenVerify(rec)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0D6E52] hover:bg-emerald-50"
                          >
                            {isAdmin && rec.rowIndex ? 'Verifikasi' : 'Detail'}
                          </button>
                          {isAdmin && rec.rowIndex && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditRecord(rec)}
                                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                                title="Ubah data"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(rec)}
                                className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50"
                                title="Hapus baris"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Detail Slide-Over / Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-2xl max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3 shrink-0" />
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 truncate">
                  {selectedRecord.nama}
                </h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  NIK {selectedRecord.nik} · KK {selectedRecord.noKk}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-400 hover:text-slate-800 rounded-xl"
                aria-label="Tutup detail"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <StatusIndicator status={selectedRecord.statusVerifikasi} />
                <span className="text-xs text-slate-500">
                  Pendamping: <strong className="text-slate-800">{selectedRecord.namaPendamping}</strong> · {selectedRecord.bulanAktifUsulan}
                </span>
              </div>

              <DrivePhotoPreview
                driveFileId={selectedRecord.driveFileId}
                linkFotoDrive={selectedRecord.linkFotoDrive}
                fallbackPhotoDataUrl={selectedRecord.photoDataUrl}
                accessToken={accessToken}
                alt={`Foto usaha ${selectedRecord.nama}`}
                className="w-full h-56"
              />

              {selectedRecord.noWhatsapp && (
                <div className="flex items-center justify-between gap-3 bg-emerald-50/60 border border-emerald-200 rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageCircle className="w-4 h-4 text-[#0D6E52] shrink-0" />
                    <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                      {selectedRecord.noWhatsapp}
                    </span>
                  </div>
                  {buildWhatsappUrl(selectedRecord.noWhatsapp, selectedRecord.nama) && (
                    <a
                      href={buildWhatsappUrl(selectedRecord.noWhatsapp, selectedRecord.nama)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0D6E52] hover:bg-[#09553F] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <span>Hubungi WA</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div>
                  <p className="text-[11px] text-slate-500">Usia / Kepesertaan</p>
                  <p className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {selectedRecord.usia} thn · Sejak {selectedRecord.tahunKepesertaan}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Bansos Diterima</p>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {selectedRecord.bansosDiterima.join(', ') || '-'}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="text-[11px] text-slate-500">Mulai Usaha</p>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {formatMulaiUsaha(selectedRecord.mulaiUsaha)}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-3 pt-2 border-t border-slate-200">
                  <p className="text-[11px] text-slate-500">Alamat Wilayah</p>
                  <p className="font-medium text-slate-900 mt-0.5">
                    Desa {selectedRecord.desaKelurahan}, Kec. {selectedRecord.kecamatan}, {selectedRecord.kabupatenKota}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-slate-200 rounded-xl p-4">
                <div>
                  <p className="text-xs text-slate-500">Nama Usaha / Merk & Produk</p>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {selectedRecord.namaUsaha || selectedRecord.produkUsaha}
                  </p>
                  <p className="text-xs text-slate-600">
                    {selectedRecord.namaUsaha ? `${selectedRecord.produkUsaha} · ` : ''}
                    {selectedRecord.klasterUsaha}
                  </p>
                </div>
                <div className="space-y-1 font-mono tabular-nums text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Omzet / bln:</span>
                    <span className="font-semibold text-slate-900">
                      {formatRupiah(selectedRecord.pendapatanKotor)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Bersih Usaha / bln:</span>
                    <span className="font-semibold text-slate-900">
                      {formatRupiah(selectedRecord.pendapatanBersih)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-sans">Luar Usaha / bln:</span>
                    <span className="font-semibold text-slate-900">
                      {formatRupiah(selectedRecord.pendapatanLuarUsaha)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-100">
                    <span className="text-slate-700 font-sans font-semibold">Total Keluarga:</span>
                    <span className="font-bold text-[#0D6E52]">
                      {formatRupiah(getTotalPendapatanKeluarga(selectedRecord))}
                    </span>
                  </div>
                </div>
              </div>

              {selectedRecord.geotagText && (
                <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin className="w-4 h-4 text-[#0D6E52] shrink-0" />
                    <span className="font-mono text-xs text-slate-800 truncate">
                      {selectedRecord.geotagText}
                    </span>
                  </div>
                  {buildGoogleMapsUrl(selectedRecord.geotagText) && (
                    <a
                      href={buildGoogleMapsUrl(selectedRecord.geotagText)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 shrink-0"
                    >
                      <span>Buka Maps</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              {(selectedRecord.keterangan || selectedRecord.catatanVerifikasi) && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  {selectedRecord.keterangan && (
                    <div>
                      <p className="text-xs font-semibold text-slate-700">Keterangan Lapangan</p>
                      <p className="text-sm text-slate-600 mt-0.5">{selectedRecord.keterangan}</p>
                    </div>
                  )}
                  {selectedRecord.catatanVerifikasi && (
                    <div>
                      <p className="text-xs font-semibold text-slate-700">Catatan Verifikasi</p>
                      <p className="text-sm text-slate-600 mt-0.5">{selectedRecord.catatanVerifikasi}</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              {isAdmin && selectedRecord.rowIndex ? (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selectedRecord)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold"
                >
                  Tutup
                </button>
              )}

              <div className="flex items-center gap-2">
                {isAdmin && selectedRecord.rowIndex && (
                  <button
                    type="button"
                    onClick={() => {
                      const rec = selectedRecord;
                      setSelectedRecord(null);
                      onEditRecord(rec);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>Ubah</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const rec = selectedRecord;
                    setSelectedRecord(null);
                    onOpenVerify(rec);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-xs sm:text-sm font-semibold"
                >
                  {isAdmin && selectedRecord.rowIndex
                    ? 'Verifikasi Lapangan'
                    : 'Lihat Kelengkapan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Hapus Data KPM dari Google Sheets?"
        description={`Baris data #${deleteTarget?.rowIndex} atas nama "${deleteTarget?.nama}" akan dihapus permanen dari Google Sheets${
          deleteTarget?.driveFileId ? ' beserta file foto usahanya di Google Drive' : ''
        }.`}
        details={[
          `Nama KPM: ${deleteTarget?.nama}`,
          `NIK: ${deleteTarget?.nik}`,
          `Usaha / Produk: ${deleteTarget?.namaUsaha ? `${deleteTarget.namaUsaha} (${deleteTarget.produkUsaha})` : deleteTarget?.produkUsaha}`,
        ]}
        confirmLabel="Ya, Hapus Permanen"
        loading={deleting}
        onConfirm={executeDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
