import { AllowedAccount, KpmRecord, StaffAccess, StaffRole, WorkspaceConfig } from '../types/kpm';
import { dataUrlToBlob } from './imageCompression';
import {
  deleteAllowedAccountFirestore,
  deleteServerSubmissionFirestore,
  fetchAdminConfigFirestore,
  fetchAdminSubmissionsFirestore,
  fetchAllowedAccountsFirestore,
  fetchMyStaffAccessFirestore,
  fetchPublicConfigFirestore,
  markServerSubmissionSyncedFirestore,
  PRIMARY_ADMIN_EMAIL,
  saveAdminConfigFirestore,
  submitKpmPublicFirestore,
  upsertAllowedAccountFirestore,
} from './firebaseDb';

export { PRIMARY_ADMIN_EMAIL };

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
  noWhatsapp: string;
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
  noWhatsapp?: string;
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
  photoDataUrl?: string;
  syncStatus: 'pending' | 'synced';
  syncedAt: string;
  driveFileId: string;
  linkFotoDrive: string;
}

export async function fetchPublicConfig(): Promise<PublicConfigResponse> {
  return await fetchPublicConfigFirestore();
}

export async function submitKpmPublic(
  payload: PublicSubmissionPayload
): Promise<PublicSubmissionReceipt> {
  return await submitKpmPublicFirestore(payload);
}

export async function fetchAdminConfig(
  _accessToken: string
): Promise<WorkspaceConfig> {
  return await fetchAdminConfigFirestore();
}

export async function saveAdminConfig(
  _accessToken: string,
  config: WorkspaceConfig
): Promise<WorkspaceConfig> {
  return await saveAdminConfigFirestore(config);
}

export async function fetchAdminSubmissions(
  _accessToken: string
): Promise<ServerPendingSubmission[]> {
  return await fetchAdminSubmissionsFirestore();
}

export async function fetchAdminUploadBlob(
  _accessToken: string,
  fileName: string,
  photoDataUrl?: string
): Promise<Blob> {
  if (photoDataUrl && photoDataUrl.startsWith('data:image/')) {
    return dataUrlToBlob(photoDataUrl);
  }
  const res = await fetch(
    `/api/admin/uploads/${encodeURIComponent(fileName)}`,
    {
      headers: { Authorization: `Bearer ${_accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error('Gagal mengunduh file foto.');
  }
  return res.blob();
}

export async function markServerSubmissionSynced(
  _accessToken: string,
  idData: string,
  driveFileId: string,
  linkFotoDrive: string
): Promise<void> {
  await markServerSubmissionSyncedFirestore(idData, driveFileId, linkFotoDrive);
}

export async function deleteServerSubmission(
  _accessToken: string,
  idData: string
): Promise<void> {
  await deleteServerSubmissionFirestore(idData);
}

export async function fetchMyStaffAccess(
  email: string,
  displayName = ''
): Promise<StaffAccess | null> {
  return await fetchMyStaffAccessFirestore(email, displayName);
}

export async function fetchAllowedAccounts(): Promise<AllowedAccount[]> {
  return await fetchAllowedAccountsFirestore();
}

export async function upsertAllowedAccount(
  account: {
    email: string;
    displayName: string;
    role: StaffRole;
    namaPendamping: string;
  },
  addedByEmail: string
): Promise<AllowedAccount> {
  return await upsertAllowedAccountFirestore(account, addedByEmail);
}

export async function deleteAllowedAccount(email: string): Promise<void> {
  await deleteAllowedAccountFirestore(email);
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
    noWhatsapp: sub.noWhatsapp || '',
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
    photoDataUrl: sub.photoDataUrl || '',
    keterangan: sub.keterangan,
    statusVerifikasi: 'Menunggu Verifikasi',
    catatanVerifikasi: '',
  };
}
