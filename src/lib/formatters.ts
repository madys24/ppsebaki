import { KpmRecord } from '../types/kpm';

const BULAN_INDONESIA = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function getCurrentBulanUsulan(): string {
  const now = new Date();
  return `${BULAN_INDONESIA[now.getMonth()]} ${now.getFullYear()}`;
}

export function getBulanUsulanOptions(): string[] {
  const now = new Date();
  const options: string[] = [];
  for (let offset = -2; offset <= 3; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    options.push(`${BULAN_INDONESIA[d.getMonth()]} ${d.getFullYear()}`);
  }
  return options;
}

export function formatRupiah(value: number | '' | undefined | null): string {
  if (value === '' || value === undefined || value === null || Number.isNaN(Number(value))) {
    return 'Rp 0';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function parseNumericInput(raw: string): number | '' {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits);
}

export function formatGroupedNumber(value: number | ''): string {
  if (value === '' || Number.isNaN(Number(value))) return '';
  return new Intl.NumberFormat('id-ID').format(Number(value));
}

export function formatMulaiUsaha(value: string): string {
  if (!value) return '-';
  const match = value.match(/^(\d{4})-(\d{2})$/);
  if (match) {
    const year = match[1];
    const monthIdx = Number(match[2]) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${BULAN_INDONESIA[monthIdx]} ${year}`;
    }
  }
  return value;
}

export function getTotalPendapatanKeluarga(record: Pick<KpmRecord, 'pendapatanBersih' | 'pendapatanLuarUsaha'>): number {
  const bersih = Number(record.pendapatanBersih || 0);
  const luar = Number(record.pendapatanLuarUsaha || 0);
  return bersih + luar;
}

export interface VerificationCheckItem {
  label: string;
  passed: boolean;
  detail: string;
}

export function evaluateFieldVerification(record: KpmRecord): {
  items: VerificationCheckItem[];
  passedCount: number;
  totalCount: number;
  isComplete: boolean;
} {
  const nikOk = /^\d{16}$/.test(record.nik.trim());
  const kkOk = /^\d{16}$/.test(record.noKk.trim());
  const waOk = isValidWhatsappNumber(record.noWhatsapp || '');
  const usiaNum = Number(record.usia);
  const usiaOk = !Number.isNaN(usiaNum) && usiaNum >= 19 && usiaNum <= 64;
  const kotor = Number(record.pendapatanKotor || 0);
  const bersih = Number(record.pendapatanBersih || 0);
  const financeOk = kotor > 0 && bersih >= 0 && bersih <= kotor;
  const photoOk = Boolean(record.driveFileId || record.linkFotoDrive || record.photoDataUrl);
  const geotagOk = /-?\d+\.\d+,\s*-?\d+\.\d+/.test(record.geotagText);

  const items: VerificationCheckItem[] = [
    {
      label: 'NIK 16 Digit',
      passed: nikOk,
      detail: nikOk ? record.nik : 'Harus 16 digit angka sesuai KTP',
    },
    {
      label: 'No. KK 16 Digit',
      passed: kkOk,
      detail: kkOk ? record.noKk : 'Harus 16 digit angka sesuai KK',
    },
    {
      label: 'No. WhatsApp Aktif',
      passed: waOk,
      detail: waOk
        ? normalizeWhatsappNumber(record.noWhatsapp || '')
        : 'Belum diisi atau format nomor belum valid',
    },
    {
      label: 'Usia Produktif (19–64 thn)',
      passed: usiaOk,
      detail: record.usia ? `${record.usia} tahun` : 'Belum diisi',
    },
    {
      label: 'Konsistensi Omzet & Bersih',
      passed: financeOk,
      detail: financeOk
        ? `Bersih ${formatRupiah(bersih)} <= Omzet ${formatRupiah(kotor)}`
        : 'Pastikan omzet > 0 dan bersih <= omzet',
    },
    {
      label: 'Foto Usaha',
      passed: photoOk,
      detail: photoOk ? 'Foto usaha tersimpan' : 'Belum ada foto usaha',
    },
    {
      label: 'Geotag Lokasi GPS',
      passed: geotagOk,
      detail: geotagOk ? record.geotagText : 'Koordinat GPS belum diambil',
    },
  ];

  const passedCount = items.filter((i) => i.passed).length;
  return {
    items,
    passedCount,
    totalCount: items.length,
    isComplete: passedCount === items.length,
  };
}

export function normalizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits.slice(0, 15);
  if (digits.startsWith('0')) return digits.slice(0, 15);
  if (digits.startsWith('8')) return `0${digits}`.slice(0, 15);
  return digits.slice(0, 15);
}

export function isValidWhatsappNumber(raw: string): boolean {
  const normalized = normalizeWhatsappNumber(raw);
  return /^(0|62)8\d{7,12}$/.test(normalized);
}

export function buildWhatsappUrl(phone: string, namaKpm?: string): string | null {
  const normalized = normalizeWhatsappNumber(phone);
  if (!/^(0|62)8\d{7,12}$/.test(normalized)) return null;
  const intl = normalized.startsWith('0') ? `62${normalized.slice(1)}` : normalized;
  const message = namaKpm
    ? `Halo Ibu/Bapak ${namaKpm}, kami dari Tim Pendamping PKH Kec. Baki ingin menindaklanjuti usulan program pemberdayaan usaha Anda.`
    : 'Halo, kami dari Tim Pendamping PKH Kec. Baki ingin menindaklanjuti usulan program pemberdayaan usaha Anda.';
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

export function extractCoordinates(geotagText: string): { lat: number; lng: number } | null {
  const match = geotagText.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
  return { lat, lng };
}

export function buildGoogleMapsUrl(geotagText: string): string | null {
  const coords = extractCoordinates(geotagText);
  if (!coords) return null;
  return `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`;
}

export function extractSpreadsheetIdFromInput(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  return trimmed;
}
