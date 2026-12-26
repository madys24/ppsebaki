export type KlasterUsaha =
  | 'Makanan & Minuman'
  | 'Kerajinan & Jahit'
  | 'Jasa & Perdagangan'
  | 'Pertanian'
  | 'Peternakan';

export type JenisBansos = 'PKH' | 'Sembako' | 'ATENSI';

export type StatusVerifikasi =
  | 'Menunggu Verifikasi'
  | 'Terverifikasi Lapangan'
  | 'Perlu Perbaikan'
  | 'Layak Graduasi';

export interface GeotagLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
  capturedAt?: string;
}

export interface KpmRecord {
  idData: string;
  rowIndex?: number; // 1-based row number in Google Sheet
  tanggalInput: string;
  namaPendamping: string;
  bulanAktifUsulan: string; // e.g. "Desember 2026"
  nama: string;
  nik: string;
  noKk: string;
  noWhatsapp: string;
  usia: number | '';
  tahunKepesertaan: number | '';
  kabupatenKota: string;
  kecamatan: string;
  desaKelurahan: string;
  klasterUsaha: KlasterUsaha | '';
  namaUsaha: string;
  produkUsaha: string;
  mulaiUsaha: string; // e.g. "2023-05" or "Mei 2023"
  pendapatanKotor: number | '';
  pendapatanBersih: number | '';
  pendapatanLuarUsaha: number | '';
  bansosDiterima: JenisBansos[];
  geotagText: string; // "lat, lng" or empty
  linkFotoDrive: string;
  driveFileId: string;
  photoDataUrl?: string; // inline fallback preview for cloud-stored unsynced entries
  keterangan: string;
  statusVerifikasi: StatusVerifikasi;
  catatanVerifikasi: string;
}

export type StaffRole = 'admin' | 'pendamping';

export interface AllowedAccount {
  email: string;
  displayName: string;
  role: StaffRole;
  namaPendamping: string;
  addedBy: string;
  createdAt?: string;
}

export interface StaffAccess {
  email: string;
  role: StaffRole;
  displayName: string;
  namaPendamping: string;
  isPrimaryAdmin: boolean;
}

export interface PendingOfflineSubmission {
  localId: string;
  createdAt: string;
  record: Omit<KpmRecord, 'rowIndex' | 'linkFotoDrive' | 'driveFileId' | 'photoDataUrl'>;
  photoDataUrl?: string;
  photoFileName?: string;
}

export interface WorkspaceConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  driveFolderId: string;
  driveFolderName: string;
  defaultPendamping: string;
  defaultKabupaten: string;
  activeBulanUsulan: string;
}

export const KLASTER_OPTIONS: {
  value: KlasterUsaha;
  contoh: string;
  produkSaran: string[];
}[] = [
  {
    value: 'Makanan & Minuman',
    contoh: 'Bakso, sate, jus, es kelapa, kue',
    produkSaran: ['Bakso', 'Sate', 'Jus Buah', 'Es Kelapa', 'Kue Basah', 'Warung Makan'],
  },
  {
    value: 'Kerajinan & Jahit',
    contoh: 'Anyaman bambu, batako, jahit pakaian',
    produkSaran: ['Anyaman Bambu', 'Vermak Levis', 'Jahit Pakaian', 'Batako', 'Kerajinan Tangan'],
  },
  {
    value: 'Jasa & Perdagangan',
    contoh: 'Toko Kelontong, Jual Ikan, Salon',
    produkSaran: ['Toko Kelontong', 'Jual Ikan', 'Salon', 'Laundry', 'Bengkel Motor'],
  },
  {
    value: 'Pertanian',
    contoh: 'Sayur mayur, tanaman hias, palawija',
    produkSaran: ['Budidaya Jamur', 'Sayur Mayur', 'Tanaman Hias', 'Palawija', 'Hidroponik'],
  },
  {
    value: 'Peternakan',
    contoh: 'Ternak kambing, sapi, budidaya lele',
    produkSaran: ['Ternak Kambing', 'Ternak Sapi', 'Budidaya Lele', 'Ternak Ayam Kampung', 'Bebek Petelur'],
  },
];

export const BANSOS_OPTIONS: JenisBansos[] = ['PKH', 'Sembako', 'ATENSI'];

export const STATUS_VERIFIKASI_OPTIONS: StatusVerifikasi[] = [
  'Menunggu Verifikasi',
  'Terverifikasi Lapangan',
  'Perlu Perbaikan',
  'Layak Graduasi',
];

export const PENDAMPING_OPTIONS: string[] = [
  'Arief Darmawan',
  'Raden Ajeng Ardina H.K.W',
  'Muhammad Ady Susanto',
  'Dessy Christina Dewi',
  'Weny Ambarwati',
  'Triyoga Susilowati',
];

export const KABUPATEN_LOCKED = 'Kab. Sukoharjo';
export const KECAMATAN_LOCKED = 'Baki';

export const DESA_BAKI_OPTIONS: string[] = [
  'Bakipandeyan',
  'Bentakan',
  'Duwet',
  'Gedongan',
  'Gentan',
  'Jetis',
  'Kadilangu',
  'Kudu',
  'Mancasan',
  'Menuran',
  'Ngrombo',
  'Purbayan',
  'Siwal',
  'Waru',
];


