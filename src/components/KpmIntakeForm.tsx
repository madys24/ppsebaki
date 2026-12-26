import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  CloudOff,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  RotateCcw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import {
  BANSOS_OPTIONS,
  DESA_BAKI_OPTIONS,
  JenisBansos,
  KABUPATEN_LOCKED,
  KECAMATAN_LOCKED,
  KLASTER_OPTIONS,
  KlasterUsaha,
  KpmRecord,
  PENDAMPING_OPTIONS,
  WorkspaceConfig,
} from '../types/kpm';
import {
  buildGoogleMapsUrl,
  formatGroupedNumber,
  formatRupiah,
  getBulanUsulanOptions,
  getCurrentBulanUsulan,
  getTotalPendapatanKeluarga,
  isValidWhatsappNumber,
  normalizeWhatsappNumber,
  parseNumericInput,
} from '../lib/formatters';
import { compressFieldPhoto } from '../lib/imageCompression';
import {
  PublicSubmissionPayload,
  PublicSubmissionReceipt,
} from '../lib/backendApi';
import { DrivePhotoPreview } from './DrivePhotoPreview';
import { ConfirmModal } from './ConfirmModal';

interface KpmIntakeFormProps {
  mode: 'public' | 'admin';
  defaultKabupaten?: string;
  defaultPendamping?: string;
  activeBulanUsulan?: string;
  config?: WorkspaceConfig;
  accessToken?: string | null;
  officerFallbackName?: string;
  editingRecord?: KpmRecord | null;
  onCancelEdit?: () => void;
  onSubmitPublic?: (
    payload: PublicSubmissionPayload
  ) => Promise<PublicSubmissionReceipt>;
  onSubmitAdminOnline?: (
    record: KpmRecord,
    photoBlob?: Blob,
    photoFileName?: string
  ) => Promise<void>;
  onSaveOfflineDraft?: (
    record: Omit<KpmRecord, 'rowIndex' | 'linkFotoDrive' | 'driveFileId'>,
    photoDataUrl?: string,
    photoFileName?: string
  ) => void;
  onOpenSetup?: () => void;
}

function createInitialState(
  defaultPendamping: string,
  defaultBulanUsulan: string,
  editing?: KpmRecord | null
): KpmRecord {
  if (editing) {
    return {
      ...editing,
      kabupatenKota: KABUPATEN_LOCKED,
      kecamatan: KECAMATAN_LOCKED,
      namaUsaha: editing.namaUsaha || '',
      noWhatsapp: editing.noWhatsapp || '',
    };
  }
  return {
    idData: '',
    tanggalInput: '',
    namaPendamping: defaultPendamping,
    bulanAktifUsulan: defaultBulanUsulan || getCurrentBulanUsulan(),
    nama: '',
    nik: '',
    noKk: '',
    noWhatsapp: '',
    usia: '',
    tahunKepesertaan: '',
    kabupatenKota: KABUPATEN_LOCKED,
    kecamatan: KECAMATAN_LOCKED,
    desaKelurahan: '',
    klasterUsaha: '',
    namaUsaha: '',
    produkUsaha: '',
    mulaiUsaha: '',
    pendapatanKotor: '',
    pendapatanBersih: '',
    pendapatanLuarUsaha: '',
    bansosDiterima: ['PKH'],
    geotagText: '',
    linkFotoDrive: '',
    driveFileId: '',
    keterangan: '',
    statusVerifikasi: 'Menunggu Verifikasi',
    catatanVerifikasi: '',
  };
}

export const KpmIntakeForm: React.FC<KpmIntakeFormProps> = ({
  mode,
  defaultKabupaten = '',
  defaultPendamping = '',
  activeBulanUsulan = '',
  config,
  accessToken = null,
  officerFallbackName = '',
  editingRecord = null,
  onCancelEdit,
  onSubmitPublic,
  onSubmitAdminOnline,
  onSaveOfflineDraft,
  onOpenSetup,
}) => {
  const effectivePendamping =
    config?.defaultPendamping || defaultPendamping || officerFallbackName || '';
  const effectiveBulanUsulan =
    activeBulanUsulan || config?.activeBulanUsulan || getCurrentBulanUsulan();

  const [form, setForm] = useState<KpmRecord>(() =>
    createInitialState(
      effectivePendamping,
      effectiveBulanUsulan,
      editingRecord
    )
  );
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoFileName, setPhotoFileName] = useState<string>('');
  const [photoSizeKb, setPhotoSizeKb] = useState<number | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [showCostHelper, setShowCostHelper] = useState(false);
  const [biayaUsahaInput, setBiayaUsahaInput] = useState<number | ''>('');

  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccessMsg, setSubmitSuccessMsg] = useState<string | null>(null);
  const [publicReceipt, setPublicReceipt] =
    useState<PublicSubmissionReceipt | null>(null);
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm((prev) => {
      if (editingRecord) {
        return {
          ...editingRecord,
          kabupatenKota: KABUPATEN_LOCKED,
          kecamatan: KECAMATAN_LOCKED,
          namaUsaha: editingRecord.namaUsaha || '',
          noWhatsapp: editingRecord.noWhatsapp || '',
        };
      }
      return {
        ...prev,
        namaPendamping: prev.namaPendamping || effectivePendamping,
        kabupatenKota: KABUPATEN_LOCKED,
        kecamatan: KECAMATAN_LOCKED,
        bulanAktifUsulan:
          mode === 'public'
            ? effectiveBulanUsulan
            : prev.bulanAktifUsulan || effectiveBulanUsulan,
      };
    });
  }, [
    editingRecord,
    effectivePendamping,
    defaultKabupaten,
    effectiveBulanUsulan,
    mode,
  ]);

  useEffect(() => {
    if (editingRecord) {
      setPhotoPreviewUrl(null);
      setPhotoBlob(null);
      setPhotoDataUrl(null);
      setPhotoFileName('');
      setPhotoSizeKb(null);
      setErrors([]);
      setSubmitSuccessMsg(null);
    }
  }, [editingRecord]);

  const bulanOptions = getBulanUsulanOptions();
  const activeKlaster = KLASTER_OPTIONS.find(
    (k) => k.value === form.klasterUsaha
  );
  const totalPendapatanKeluarga = getTotalPendapatanKeluarga(form);
  const mapsUrl = buildGoogleMapsUrl(form.geotagText);

  const updateField = <K extends keyof KpmRecord>(
    key: K,
    value: KpmRecord[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleBansos = (item: JenisBansos) => {
    setForm((prev) => {
      const exists = prev.bansosDiterima.includes(item);
      const next = exists
        ? prev.bansosDiterima.filter((b) => b !== item)
        : [...prev.bansosDiterima, item];
      return { ...prev, bansosDiterima: next };
    });
  };

  const handlePhotoSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCompressingPhoto(true);
    setErrors([]);
    try {
      const compressed = await compressFieldPhoto(file, 1280, 0.78);
      setPhotoBlob(compressed.blob);
      setPhotoDataUrl(compressed.dataUrl);
      setPhotoPreviewUrl(compressed.dataUrl);
      const cleanName = (form.nama || 'KPM')
        .replace(/[^a-zA-Z0-9]/g, '_')
        .slice(0, 24);
      const cleanNik = (form.nik || 'NONIK').slice(0, 16);
      setPhotoFileName(`KPM_${cleanNik}_${cleanName}_${Date.now()}.jpg`);
      setPhotoSizeKb(Math.round(compressed.blob.size / 1024));
    } catch (err: unknown) {
      setErrors([
        err instanceof Error ? err.message : 'Gagal memproses foto usaha.',
      ]);
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsError('Perangkat atau browser tidak mendukung GPS Geolocation.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        updateField('geotagText', `${lat}, ${lng}`);
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Izin lokasi ditolak. Aktifkan izin GPS pada browser HP Anda.'
          );
        } else if (err.TIMEOUT) {
          setGpsError(
            'Waktu pencarian GPS habis. Coba di area terbuka lalu tekan ulang.'
          );
        } else {
          setGpsError('Gagal mengambil titik lokasi. Anda dapat mengisi manual.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  const applyBiayaHelper = (omzetVal: number | '', biayaVal: number | '') => {
    setBiayaUsahaInput(biayaVal);
    if (omzetVal !== '' && biayaVal !== '') {
      const net = Math.max(0, Number(omzetVal) - Number(biayaVal));
      updateField('pendapatanBersih', net);
    }
  };

  const validateForm = (): string[] => {
    const errs: string[] = [];
    if (!form.namaPendamping.trim())
      errs.push('Nama Pendamping PKH wajib diisi.');
    if (!form.bulanAktifUsulan.trim())
      errs.push('Bulan Aktif Usulan wajib diisi.');
    if (!form.nama.trim()) errs.push('1. Nama KPM wajib diisi sesuai KTP.');
    if (!/^\d{16}$/.test(form.nik.trim())) {
      errs.push('2. NIK harus tepat 16 digit angka.');
    }
    if (!/^\d{16}$/.test(form.noKk.trim())) {
      errs.push('3. No. KK harus tepat 16 digit angka.');
    }
    if (!isValidWhatsappNumber(form.noWhatsapp)) {
      errs.push(
        'Nomor WhatsApp aktif wajib diisi dengan format yang benar (contoh: 081234567890).'
      );
    }
    const usiaNum = Number(form.usia);
    if (
      form.usia === '' ||
      Number.isNaN(usiaNum) ||
      usiaNum < 19 ||
      usiaNum > 64
    ) {
      errs.push('4. Usia harus berada pada rentang 19–64 tahun.');
    }
    const tahunNum = Number(form.tahunKepesertaan);
    const currentYear = new Date().getFullYear();
    if (
      form.tahunKepesertaan === '' ||
      Number.isNaN(tahunNum) ||
      tahunNum < 2007 ||
      tahunNum > currentYear
    ) {
      errs.push(
        `5. Tahun Kepesertaan Bansos harus valid (2007–${currentYear}).`
      );
    }
    if (!form.desaKelurahan.trim()) errs.push('8. Desa/Kelurahan wajib dipilih.');
    if (!form.klasterUsaha) errs.push('9. Klaster Usaha wajib dipilih.');
    if (!form.namaUsaha.trim())
      errs.push('Nama Usaha / Nama Merk wajib diisi.');
    if (!form.produkUsaha.trim()) errs.push('10. Produk Usaha wajib diisi.');
    if (!form.mulaiUsaha.trim())
      errs.push('11. Bulan & tahun mulai usaha wajib diisi.');
    if (form.pendapatanKotor === '' || Number(form.pendapatanKotor) < 0) {
      errs.push('12. Pendapatan Kotor (Omzet) wajib diisi.');
    }
    if (form.pendapatanBersih === '' || Number(form.pendapatanBersih) < 0) {
      errs.push('13. Pendapatan Bersih wajib diisi.');
    }
    if (
      form.pendapatanKotor !== '' &&
      form.pendapatanBersih !== '' &&
      Number(form.pendapatanBersih) > Number(form.pendapatanKotor)
    ) {
      errs.push(
        '13. Pendapatan Bersih tidak boleh lebih besar dari Pendapatan Kotor (Omzet).'
      );
    }
    if (
      form.pendapatanLuarUsaha === '' ||
      Number(form.pendapatanLuarUsaha) < 0
    ) {
      errs.push(
        '14. Pendapatan Keluarga di Luar Usaha wajib diisi (isi 0 jika tidak ada).'
      );
    }
    if (form.bansosDiterima.length === 0) {
      errs.push('15. Pilih minimal satu jenis Bansos yang diterima.');
    }
    return errs;
  };

  const resetBlankForm = () => {
    setForm(
      createInitialState(
        effectivePendamping,
        effectiveBulanUsulan,
        null
      )
    );
    setPhotoPreviewUrl(null);
    setPhotoBlob(null);
    setPhotoDataUrl(null);
    setPhotoFileName('');
    setPhotoSizeKb(null);
    setBiayaUsahaInput('');
    setGpsAccuracy(null);
    setErrors([]);
  };

  const prepareAdminRecord = (): KpmRecord => {
    const nowIso = new Date().toISOString();
    const idData =
      form.idData ||
      `KPM-${new Date().getFullYear()}${String(
        new Date().getMonth() + 1
      ).padStart(2, '0')}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

    return {
      ...form,
      idData,
      tanggalInput: form.tanggalInput || nowIso,
      nama: form.nama.trim(),
      nik: form.nik.trim(),
      noKk: form.noKk.trim(),
      noWhatsapp: normalizeWhatsappNumber(form.noWhatsapp),
      kabupatenKota: KABUPATEN_LOCKED,
      kecamatan: KECAMATAN_LOCKED,
      desaKelurahan: form.desaKelurahan.trim(),
      namaUsaha: form.namaUsaha.trim(),
      produkUsaha: form.produkUsaha.trim(),
      namaPendamping: form.namaPendamping.trim(),
      keterangan: form.keterangan.trim(),
    };
  };

  const executeAdminSubmit = async () => {
    if (!onSubmitAdminOnline) return;
    setSubmitting(true);
    setErrors([]);
    setSubmitSuccessMsg(null);
    try {
      const prepared = prepareAdminRecord();
      const generatedFileName =
        photoFileName ||
        `KPM_${prepared.nik}_${prepared.nama
          .replace(/[^a-zA-Z0-9]/g, '_')
          .slice(0, 20)}_${Date.now()}.jpg`;

      await onSubmitAdminOnline(
        prepared,
        photoBlob || undefined,
        photoBlob ? generatedFileName : undefined
      );

      setConfirmUpdateOpen(false);
      if (!editingRecord) {
        resetBlankForm();
      }
      setSubmitSuccessMsg(
        editingRecord
          ? `Data "${prepared.nama}" berhasil diperbarui di Google Sheets.`
          : `Usulan "${prepared.nama}" tersimpan ke Google Sheets${
              photoBlob ? ' & foto terunggah ke Google Drive' : ''
            }.`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setConfirmUpdateOpen(false);
      setErrors([
        err instanceof Error
          ? err.message
          : 'Gagal mengirim data ke Google Sheets/Drive.',
      ]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrimarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      setSubmitSuccessMsg(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (mode === 'public') {
      if (!onSubmitPublic) return;
      setSubmitting(true);
      setErrors([]);
      setSubmitSuccessMsg(null);
      try {
        const receipt = await onSubmitPublic({
          namaPendamping: form.namaPendamping.trim(),
          bulanAktifUsulan: form.bulanAktifUsulan.trim(),
          nama: form.nama.trim(),
          nik: form.nik.trim(),
          noKk: form.noKk.trim(),
          noWhatsapp: normalizeWhatsappNumber(form.noWhatsapp),
          usia: Number(form.usia),
          tahunKepesertaan: Number(form.tahunKepesertaan),
          kabupatenKota: KABUPATEN_LOCKED,
          kecamatan: KECAMATAN_LOCKED,
          desaKelurahan: form.desaKelurahan.trim(),
          klasterUsaha: form.klasterUsaha,
          namaUsaha: form.namaUsaha.trim(),
          produkUsaha: form.produkUsaha.trim(),
          mulaiUsaha: form.mulaiUsaha,
          pendapatanKotor: Number(form.pendapatanKotor),
          pendapatanBersih: Number(form.pendapatanBersih),
          pendapatanLuarUsaha: Number(form.pendapatanLuarUsaha),
          bansosDiterima: form.bansosDiterima,
          geotagText: form.geotagText.trim(),
          keterangan: form.keterangan.trim(),
          photoDataUrl: photoDataUrl || undefined,
        });
        setPublicReceipt(receipt);
        resetBlankForm();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err: unknown) {
        setErrors([
          err instanceof Error
            ? err.message
            : 'Gagal mengirim usulan. Periksa koneksi internet Anda atau simpan sebagai draft di HP.',
        ]);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Admin mode
    if (!config?.spreadsheetId) {
      setErrors([
        'Spreadsheet Google Sheets belum terhubung. Hubungkan terlebih dahulu pada tab Pengaturan Google.',
      ]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (editingRecord) {
      setConfirmUpdateOpen(true);
      return;
    }

    await executeAdminSubmit();
  };

  const handleSaveOffline = () => {
    if (!onSaveOfflineDraft) return;
    const validationErrors = validateForm();
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const prepared = prepareAdminRecord();
    onSaveOfflineDraft(
      {
        idData: prepared.idData,
        tanggalInput: prepared.tanggalInput,
        namaPendamping: prepared.namaPendamping,
        bulanAktifUsulan: prepared.bulanAktifUsulan,
        nama: prepared.nama,
        nik: prepared.nik,
        noKk: prepared.noKk,
        noWhatsapp: prepared.noWhatsapp,
        usia: prepared.usia,
        tahunKepesertaan: prepared.tahunKepesertaan,
        kabupatenKota: prepared.kabupatenKota,
        kecamatan: prepared.kecamatan,
        desaKelurahan: prepared.desaKelurahan,
        klasterUsaha: prepared.klasterUsaha,
        namaUsaha: prepared.namaUsaha,
        produkUsaha: prepared.produkUsaha,
        mulaiUsaha: prepared.mulaiUsaha,
        pendapatanKotor: prepared.pendapatanKotor,
        pendapatanBersih: prepared.pendapatanBersih,
        pendapatanLuarUsaha: prepared.pendapatanLuarUsaha,
        bansosDiterima: prepared.bansosDiterima,
        geotagText: prepared.geotagText,
        keterangan: prepared.keterangan,
        statusVerifikasi: prepared.statusVerifikasi,
        catatanVerifikasi: prepared.catatanVerifikasi,
      },
      photoDataUrl || undefined,
      photoFileName || undefined
    );
    resetBlankForm();
    setSubmitSuccessMsg(
      `Usulan "${prepared.nama}" disimpan sementara di perangkat ini. Tekan tombol "Kirim Draft" di atas saat koneksi internet stabil.`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReset = () => {
    if (editingRecord && onCancelEdit) {
      onCancelEdit();
    } else {
      resetBlankForm();
      setSubmitSuccessMsg(null);
    }
  };

  // Public Submission Receipt Screen
  if (mode === 'public' && publicReceipt) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 text-center space-y-5 max-w-2xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#0D6E52] flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">
            Usulan Graduasi Mandiri Berhasil Dikirim
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Terima kasih, data usulan pemberdayaan usaha Anda telah diterima dan akan direkap oleh Pendamping / Admin PKH.
          </p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-2 text-sm max-w-md mx-auto">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Nomor Registrasi</span>
            <span className="font-mono font-bold text-slate-900">
              {publicReceipt.idData}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Nama Pengurus KPM</span>
            <span className="font-semibold text-slate-900 text-right">
              {publicReceipt.nama}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Waktu Pengiriman</span>
            <span className="font-mono text-xs text-slate-700">
              {new Date(publicReceipt.tanggalInput).toLocaleString('id-ID')}
            </span>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setPublicReceipt(null)}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold transition-colors"
          >
            Kirim Usulan KPM Lainnya
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handlePrimarySubmit} className="space-y-6 pb-8">
      {/* Admin-only unconfigured warning */}
      {mode === 'admin' && !config?.spreadsheetId && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Database Google Sheets belum dipilih
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                Siapkan spreadsheet database sekali saja pada tab Pengaturan Google sebelum menyimpan langsung.
              </p>
            </div>
          </div>
          {onOpenSetup && (
            <button
              type="button"
              onClick={onOpenSetup}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Atur Google Sheets
            </button>
          )}
        </div>
      )}

      {/* Editing Banner (Admin) */}
      {mode === 'admin' && editingRecord && (
        <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-300">Mode Ubah Data Google Sheets</p>
            <p className="text-sm font-semibold truncate">
              {editingRecord.nama} · Baris #{editingRecord.rowIndex}
            </p>
          </div>
          {onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium whitespace-nowrap shrink-0"
            >
              Batal Ubah
            </button>
          )}
        </div>
      )}

      {/* Success / Validation Alerts */}
      {submitSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 text-emerald-950">
          <CheckCircle2 className="w-5 h-5 text-[#0D6E52] shrink-0 mt-0.5" />
          <div className="text-sm font-medium">{submitSuccessMsg}</div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 space-y-2 text-red-900">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Mohon periksa kembali isian berikut ({errors.length}):</span>
          </div>
          <ul className="list-disc pl-5 text-xs space-y-1">
            {errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Section A: Petugas & Periode */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            01. Nama Pendamping & Bulan Usulan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tuliskan nama Pendamping PKH Anda serta bulan pengusulan program pemberdayaan usaha
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Pendamping PKH <span className="text-red-600">*</span>
            </label>
            <select
              value={form.namaPendamping}
              onChange={(e) => updateField('namaPendamping', e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            >
              <option value="">-- Pilih Nama Pendamping PKH --</option>
              {PENDAMPING_OPTIONS.map((nama, idx) => (
                <option key={nama} value={nama}>
                  {idx + 1}. {nama}
                </option>
              ))}
              {form.namaPendamping &&
                !PENDAMPING_OPTIONS.includes(form.namaPendamping) && (
                  <option value={form.namaPendamping}>
                    {form.namaPendamping}
                  </option>
                )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Bulan Aktif Usulan <span className="text-red-600">*</span>
            </label>
            {mode === 'public' ? (
              <div>
                <input
                  type="text"
                  readOnly
                  value={form.bulanAktifUsulan}
                  className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800 cursor-default focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Periode usulan aktif sesuai bulan berjalan / ketetapan Admin.
                </p>
              </div>
            ) : (
              <select
                value={
                  bulanOptions.includes(form.bulanAktifUsulan)
                    ? form.bulanAktifUsulan
                    : '__custom'
                }
                onChange={(e) => {
                  if (e.target.value !== '__custom') {
                    updateField('bulanAktifUsulan', e.target.value);
                  }
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
              >
                {bulanOptions.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
                {!bulanOptions.includes(form.bulanAktifUsulan) && (
                  <option value="__custom">{form.bulanAktifUsulan}</option>
                )}
              </select>
            )}
          </div>
        </div>
      </section>

      {/* Section B: Identitas KPM & Wilayah */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            02. Identitas Pengurus KPM & Alamat
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Isi sesuai data KTP & Kartu Keluarga (Variabel 1–8 dan Bansos yang Diterima)
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              1. Nama Pengurus KPM Bansos (sesuai KTP){' '}
              <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={form.nama}
              onChange={(e) => updateField('nama', e.target.value)}
              placeholder="Contoh: Siti Aminah"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                2. NIK (sesuai KTP) <span className="text-red-600">*</span>
              </label>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  form.nik.length === 16
                    ? 'text-[#0D6E52] font-semibold'
                    : 'text-slate-500'
                }`}
              >
                {form.nik.length}/16 digit
              </span>
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={16}
              value={form.nik}
              onChange={(e) =>
                updateField('nik', e.target.value.replace(/\D/g, '').slice(0, 16))
              }
              placeholder="16 digit angka NIK"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                3. No. KK <span className="text-red-600">*</span>
              </label>
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  form.noKk.length === 16
                    ? 'text-[#0D6E52] font-semibold'
                    : 'text-slate-500'
                }`}
              >
                {form.noKk.length}/16 digit
              </span>
            </div>
            <input
              type="text"
              inputMode="numeric"
              maxLength={16}
              value={form.noKk}
              onChange={(e) =>
                updateField(
                  'noKk',
                  e.target.value.replace(/\D/g, '').slice(0, 16)
                )
              }
              placeholder="16 digit Nomor Kartu Keluarga"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              4. Usia Tahun Berjalan (19–64 tahun){' '}
              <span className="text-red-600">*</span>
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={19}
              max={64}
              value={form.usia}
              onChange={(e) =>
                updateField(
                  'usia',
                  e.target.value === '' ? '' : Number(e.target.value)
                )
              }
              placeholder="Contoh: 38"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
            {form.usia !== '' &&
              (Number(form.usia) < 19 || Number(form.usia) > 64) && (
                <p className="text-[11px] text-red-600 mt-1">
                  Usia peserta pemberdayaan usaha adalah 19–64 tahun.
                </p>
              )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              5. Tahun Pertama Kali Mendapat Bansos{' '}
              <span className="text-red-600">*</span>
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={2007}
              max={new Date().getFullYear()}
              value={form.tahunKepesertaan}
              onChange={(e) =>
                updateField(
                  'tahunKepesertaan',
                  e.target.value === '' ? '' : Number(e.target.value)
                )
              }
              placeholder="Contoh: 2018"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nomor WhatsApp Aktif <span className="text-red-600">*</span>
            </label>
            <div className="relative max-w-md">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                inputMode="tel"
                maxLength={16}
                value={form.noWhatsapp}
                onChange={(e) =>
                  updateField(
                    'noWhatsapp',
                    e.target.value.replace(/[^\d+]/g, '').slice(0, 16)
                  )
                }
                placeholder="Contoh: 081234567890"
                className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Digunakan Pendamping PKH untuk menghubungi Anda terkait verifikasi & tindak lanjut usulan.
            </p>
            {form.noWhatsapp && !isValidWhatsappNumber(form.noWhatsapp) && (
              <p className="text-[11px] text-red-600 mt-1">
                Masukkan nomor WhatsApp Indonesia yang valid (awalan 08 atau 628, 10–14 digit).
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              6. Kabupaten / Kota <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              readOnly
              value={KABUPATEN_LOCKED}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800 cursor-default focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Wilayah dikunci: Kab. Sukoharjo
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              7. Kecamatan <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              readOnly
              value={KECAMATAN_LOCKED}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold text-slate-800 cursor-default focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Wilayah dikunci: Kec. Baki
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              8. Desa / Kelurahan (Kec. Baki){' '}
              <span className="text-red-600">*</span>
            </label>
            <select
              value={form.desaKelurahan}
              onChange={(e) => updateField('desaKelurahan', e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            >
              <option value="">-- Pilih Desa di Kec. Baki --</option>
              {DESA_BAKI_OPTIONS.map((desa, idx) => (
                <option key={desa} value={desa}>
                  {idx + 1}. {desa}
                </option>
              ))}
              {form.desaKelurahan &&
                !DESA_BAKI_OPTIONS.includes(form.desaKelurahan) && (
                  <option value={form.desaKelurahan}>
                    {form.desaKelurahan}
                  </option>
                )}
            </select>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            15. Bansos yang Diterima Saat Ini (boleh pilih lebih dari satu){' '}
            <span className="text-red-600">*</span>
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            {BANSOS_OPTIONS.map((item) => {
              const selected = form.bansosDiterima.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleBansos(item)}
                  className={`min-h-[46px] px-3 py-2.5 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                    selected
                      ? 'bg-[#0D6E52] border-[#0D6E52] text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {selected && <Check className="w-4 h-4 shrink-0" />}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section C: Usaha & Ekonomi Keluarga */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            03. Profil Usaha & Pendapatan Bulanan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih bidang usaha, produk utama, dan perkiraan pendapatan rata-rata per bulan (Variabel 9–14)
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            9. Klaster Usaha <span className="text-red-600">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {KLASTER_OPTIONS.map((opt) => {
              const active = form.klasterUsaha === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    updateField('klasterUsaha', opt.value as KlasterUsaha)
                  }
                  className={`min-h-[60px] text-left px-3.5 py-2.5 rounded-xl border transition-colors ${
                    active
                      ? 'bg-emerald-50 border-[#0D6E52] text-emerald-950 ring-1 ring-[#0D6E52]'
                      : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{opt.value}</span>
                    {active && (
                      <CheckCircle2 className="w-4 h-4 text-[#0D6E52] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    Misal: {opt.contoh}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Usaha / Nama Merk <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={form.namaUsaha}
              onChange={(e) => updateField('namaUsaha', e.target.value)}
              placeholder="Contoh: Bakso Barokah, Toko Berkah, Jamur Mbak Siti"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
            <p className="text-[11px] text-slate-500 mt-1.5">
              Nama warung, toko, lapak, atau merek produk yang dijalankan.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              10. Produk Usaha (Jenis Produk/Jasa){' '}
              <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={form.produkUsaha}
              onChange={(e) => updateField('produkUsaha', e.target.value)}
              placeholder="Contoh: Bakso, Vermak Levis, Toko Kelontong"
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(
                activeKlaster?.produkSaran || [
                  'Bakso',
                  'Vermak Levis',
                  'Toko Kelontong',
                  'Budidaya Jamur',
                  'Anyaman Bambu',
                  'Salon',
                  'Ternak Kambing',
                ]
              ).map((saran) => (
                <button
                  key={saran}
                  type="button"
                  onClick={() => updateField('produkUsaha', saran)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 transition-colors"
                >
                  + {saran}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2 max-w-md">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              11. Bulan & Tahun Mulai Usaha{' '}
              <span className="text-red-600">*</span>
            </label>
            <input
              type="month"
              value={form.mulaiUsaha}
              max={`${new Date().getFullYear()}-${String(
                new Date().getMonth() + 1
              ).padStart(2, '0')}`}
              onChange={(e) => updateField('mulaiUsaha', e.target.value)}
              className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
            />
            <p className="text-[11px] text-slate-500 mt-1.5">
              Pilih bulan dan tahun kapan usaha pertama kali dijalankan.
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                12. Pendapatan Kotor (Omzet / bln){' '}
                <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatGroupedNumber(form.pendapatanKotor)}
                  onChange={(e) => {
                    const val = parseNumericInput(e.target.value);
                    updateField('pendapatanKotor', val);
                    if (showCostHelper && biayaUsahaInput !== '' && val !== '') {
                      updateField(
                        'pendapatanBersih',
                        Math.max(0, Number(val) - Number(biayaUsahaInput))
                      );
                    }
                  }}
                  placeholder="0"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Total penjualan rata-rata dalam 1 bulan
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  13. Pendapatan Bersih / bln{' '}
                  <span className="text-red-600">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowCostHelper((v) => !v)}
                  className="text-[11px] font-semibold text-[#0D6E52] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Calculator className="w-3 h-3" />
                  <span>{showCostHelper ? 'Tutup Kalkulator' : 'Hitung Biaya'}</span>
                </button>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatGroupedNumber(form.pendapatanBersih)}
                  onChange={(e) =>
                    updateField(
                      'pendapatanBersih',
                      parseNumericInput(e.target.value)
                    )
                  }
                  placeholder="0"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
                />
              </div>
              {showCostHelper ? (
                <div className="mt-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Total Biaya Bahan & Operasional / bln:
                  </label>
                  <div className="relative">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-500">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatGroupedNumber(biayaUsahaInput)}
                      onChange={(e) =>
                        applyBiayaHelper(
                          form.pendapatanKotor,
                          parseNumericInput(e.target.value)
                        )
                      }
                      placeholder="Biaya modal per bulan"
                      className="w-full min-h-[38px] pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono tabular-nums text-xs text-slate-900"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 mt-1">
                  Omzet dikurangi biaya usaha rata-rata 1 bulan
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                14. Pendapatan KK di Luar Usaha / bln{' '}
                <span className="text-red-600">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                  Rp
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatGroupedNumber(form.pendapatanLuarUsaha)}
                  onChange={(e) =>
                    updateField(
                      'pendapatanLuarUsaha',
                      parseNumericInput(e.target.value)
                    )
                  }
                  placeholder="0"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Penghasilan suami/istri/anak atau sumber lain dlm 1 KK
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">
              Estimasi Total Pendapatan Bersih Keluarga (Usaha + Luar Usaha)
            </span>
            <span className="text-base font-bold font-mono tabular-nums text-[#0D6E52]">
              {formatRupiah(totalPendapatanKeluarga)} / bulan
            </span>
          </div>
        </div>
      </section>

      {/* Section D: Bukti Lapangan */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            04. Foto Usaha, Lokasi GPS & Keterangan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ambil foto tempat/produk usaha dan titik lokasi GPS untuk memudahkan verifikasi
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700">
              Foto Usaha Anda
            </label>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelected}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelected}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={compressingPhoto}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Camera className="w-4 h-4 shrink-0" />
                <span>Ambil Foto</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                disabled={compressingPhoto}
                className="min-h-[48px] px-3 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>Pilih Galeri</span>
              </button>
            </div>

            {compressingPhoto && (
              <div className="h-40 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center gap-2 text-sm text-slate-600">
                <Loader2 className="w-4 h-4 animate-spin text-[#0D6E52]" />
                <span>Memperkecil ukuran foto...</span>
              </div>
            )}

            {!compressingPhoto && photoPreviewUrl && (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={photoPreviewUrl}
                  alt="Pratinjau foto usaha"
                  className="w-full h-52 object-cover"
                />
                <div className="px-3 py-2 bg-white border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600 truncate font-mono">
                    {photoFileName} {photoSizeKb ? `(${photoSizeKb} KB)` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoPreviewUrl(null);
                      setPhotoBlob(null);
                      setPhotoDataUrl(null);
                      setPhotoFileName('');
                      setPhotoSizeKb(null);
                    }}
                    className="min-h-[34px] px-2 text-red-600 hover:text-red-700 font-semibold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>
            )}

            {mode === 'admin' &&
              !compressingPhoto &&
              !photoPreviewUrl &&
              (form.driveFileId || form.linkFotoDrive) && (
                <DrivePhotoPreview
                  driveFileId={form.driveFileId}
                  linkFotoDrive={form.linkFotoDrive}
                  accessToken={accessToken}
                  alt={`Foto usaha ${form.nama}`}
                  className="w-full h-52"
                />
              )}
          </div>

          <div className="space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Geotag Lokasi Usaha (Koordinat GPS)
                </label>
                {gpsAccuracy !== null && (
                  <span className="text-[11px] font-mono tabular-nums text-[#0D6E52]">
                    Akurasi ±{gpsAccuracy}m
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={gpsLoading}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {gpsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Navigation className="w-4 h-4" />
                )}
                <span>
                  {gpsLoading
                    ? 'Mencari Lokasi GPS...'
                    : 'Ambil Lokasi GPS Sekarang'}
                </span>
              </button>

              {gpsError && <p className="text-xs text-red-600">{gpsError}</p>}

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={form.geotagText}
                    onChange={(e) => updateField('geotagText', e.target.value)}
                    placeholder="-7.747033, 110.355398"
                    className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl border border-slate-300 font-mono tabular-nums text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
                  />
                </div>
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <span>Peta</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kolom Keterangan
              </label>
              <textarea
                rows={4}
                value={form.keterangan}
                onChange={(e) => updateField('keterangan', e.target.value)}
                placeholder="Ceritakan kondisi usaha Anda, kebutuhan dukungan, atau catatan tambahan..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D6E52]/20 focus:border-[#0D6E52]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Form Action Footer */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleReset}
          disabled={submitting}
          className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-medium inline-flex items-center justify-center gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{editingRecord ? 'Batal Ubah' : 'Reset Form'}</span>
        </button>

        <div className="flex flex-col sm:flex-row gap-2.5">
          {!editingRecord && onSaveOfflineDraft && (
            <button
              type="button"
              onClick={handleSaveOffline}
              disabled={submitting}
              className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <CloudOff className="w-4 h-4" />
              <span>Simpan Draft di HP</span>
            </button>
          )}

          <button
            type="submit"
            disabled={submitting || compressingPhoto}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#0D6E52] hover:bg-[#09553F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'public' ? (
              <Send className="w-4 h-4" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>
              {submitting
                ? 'Mengirim...'
                : mode === 'public'
                ? 'Kirim Usulan Graduasi'
                : editingRecord
                ? 'Perbarui Data di Google Sheets'
                : 'Simpan ke Google Sheets & Drive'}
            </span>
          </button>
        </div>
      </div>

      {mode === 'admin' && (
        <ConfirmModal
          open={confirmUpdateOpen}
          title="Perbarui Data KPM di Google Sheets?"
          description={`Perubahan data untuk "${form.nama}" akan menimpa baris #${editingRecord?.rowIndex} pada Google Sheet "${config?.spreadsheetTitle}".`}
          details={[
            `NIK: ${form.nik}`,
            `Usaha: ${form.namaUsaha || '-'} (${form.produkUsaha})`,
            `Klaster: ${form.klasterUsaha}`,
            `Total Pendapatan Keluarga: ${formatRupiah(totalPendapatanKeluarga)}`,
            photoBlob
              ? 'Foto usaha baru akan diunggah ke Google Drive.'
              : 'Foto usaha existing tetap dipertahankan.',
          ]}
          confirmLabel="Simpan Perubahan"
          loading={submitting}
          onConfirm={executeAdminSubmit}
          onCancel={() => setConfirmUpdateOpen(false)}
        />
      )}
    </form>
  );
};
