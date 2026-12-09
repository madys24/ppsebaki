import { KpmRecord, WorkspaceConfig } from '../types/kpm';

export interface PublicConfigResponse {
  defaultKabupaten: string;
  defaultPendamping: string;
  activeBulanUsulan: string;
}

export interface PublicSubmissionPayload {
  namaPendamping: string;
  bulanAktifUsulan: string;
  nama: string;
  nik: string;
  noKk: string;
  usia: number;
  tahunKepesertaan: number;
  kabupatenKota: string;
  kecamatan: string;
  desaKelurahan: string;
  klasterUsaha: string;
  namaUsaha: string;
  produkUsaha: string;
  mulaiUsaha: string;
  pendapatanKotor: number;
  pendapatanBersih: number;
  pendapatanLuarUsaha: number;
  bansosDiterima: string[];
  geotagText: string;
  keterangan: string;
  photoDataUrl?: string;
}

export interface PublicSubmissionReceipt {
  idData: string;
  tanggalInput: string;
  nama: string;
  message: string;
}

export interface ServerPendingSubmission {
  idData: string;
  tanggalInput: string;
  namaPendamping: string;
  bulanAktifUsulan: string;
  nama: string;
  nik: string;
  noKk: string;
  usia: number;
  tahunKepesertaan: number;
  kabupatenKota: string;
  kecamatan: string;
  desaKelurahan: string;
  klasterUsaha: string;
  namaUsaha?: string;
  produkUsaha: string;
  mulaiUsaha: string;
  pendapatanKotor: number;
  pendapatanBersih: number;
  pendapatanLuarUsaha: number;
  bansosDiterima: string[];
  geotagText: string;
  keterangan: string;
  photoFileName: string;
  syncStatus: 'pending' | 'synced';
  syncedAt: string;
  driveFileId: string;
  linkFotoDrive: string;
}

export async function fetchPublicConfig(): Promise<PublicConfigResponse> {
  const res = await fetch('/api/public/config');
  if (!res.ok) {
    return {
      defaultKabupaten: '',
      defaultPendamping: '',
      activeBulanUsulan: '',
    };
  }
  return res.json();
}

export async function submitKpmPublic(
  payload: PublicSubmissionPayload
): Promise<PublicSubmissionReceipt> {
  const res = await fetch('/api/public/submissions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mengirim usulan mandiri.');
  }
  return data;
}

export async function fetchAdminConfig(
  accessToken: string
): Promise<WorkspaceConfig> {
  const res = await fetch('/api/admin/config', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat konfigurasi admin.');
  }
  return data;
}

export async function saveAdminConfig(
  accessToken: string,
  config: WorkspaceConfig
): Promise<WorkspaceConfig> {
  const res = await fetch('/api/admin/config', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(config),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menyimpan konfigurasi admin.');
  }
  return data;
}

export async function fetchAdminSubmissions(
  accessToken: string
): Promise<ServerPendingSubmission[]> {
  const res = await fetch('/api/admin/submissions', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat antrean usulan KPM.');
  }
  return data;
}

export async function fetchAdminUploadBlob(
  accessToken: string,
  fileName: string
): Promise<Blob> {
  const res = await fetch(
    `/api/admin/uploads/${encodeURIComponent(fileName)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error('Gagal mengunduh file foto dari server.');
  }
  return res.blob();
}

export async function markServerSubmissionSynced(
  accessToken: string,
  idData: string,
  driveFileId: string,
  linkFotoDrive: string
): Promise<void> {
  const res = await fetch(
    `/api/admin/submissions/${encodeURIComponent(idData)}/synced`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ driveFileId, linkFotoDrive }),
    }
  );
  if (!res.ok) {
    throw new Error('Gagal memperbarui status sinkronisasi usulan.');
  }
}

export async function deleteServerSubmission(
  accessToken: string,
  idData: string
): Promise<void> {
  const res = await fetch(
    `/api/admin/submissions/${encodeURIComponent(idData)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error('Gagal menghapus usulan dari server.');
  }
}

export function serverSubmissionToKpmRecord(
  sub: ServerPendingSubmission
): KpmRecord {
  return {
    idData: sub.idData,
    tanggalInput: sub.tanggalInput,
    namaPendamping: sub.namaPendamping,
    bulanAktifUsulan: sub.bulanAktifUsulan,
    nama: sub.nama,
    nik: sub.nik,
    noKk: sub.noKk,
    usia: sub.usia,
    tahunKepesertaan: sub.tahunKepesertaan,
    kabupatenKota: sub.kabupatenKota,
    kecamatan: sub.kecamatan,
    desaKelurahan: sub.desaKelurahan,
    klasterUsaha: sub.klasterUsaha as KpmRecord['klasterUsaha'],
    namaUsaha: sub.namaUsaha || '',
    produkUsaha: sub.produkUsaha,
    mulaiUsaha: sub.mulaiUsaha,
    pendapatanKotor: sub.pendapatanKotor,
    pendapatanBersih: sub.pendapatanBersih,
    pendapatanLuarUsaha: sub.pendapatanLuarUsaha,
    bansosDiterima: sub.bansosDiterima as KpmRecord['bansosDiterima'],
    geotagText: sub.geotagText,
    linkFotoDrive: sub.linkFotoDrive,
    driveFileId: sub.driveFileId,
    keterangan: sub.keterangan,
    statusVerifikasi: 'Menunggu Verifikasi',
    catatanVerifikasi: '',
  };
}
