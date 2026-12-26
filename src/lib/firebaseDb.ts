import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AllowedAccount,
  KABUPATEN_LOCKED,
  KECAMATAN_LOCKED,
  StaffAccess,
  StaffRole,
  WorkspaceConfig,
} from '../types/kpm';
import { normalizeWhatsappNumber } from './formatters';
import { app, auth } from './googleAuth';
import type {
  PublicConfigResponse,
  PublicSubmissionPayload,
  PublicSubmissionReceipt,
  ServerPendingSubmission,
} from './backendApi';

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = {
  spreadsheetId: '',
  spreadsheetTitle: '',
  sheetName: '',
  driveFolderId: '',
  driveFolderName: 'Foto Usaha KPM PKH Graduasi',
  defaultPendamping: '',
  defaultKabupaten: KABUPATEN_LOCKED,
  activeBulanUsulan: '',
};

function generateSubmissionId(): string {
  const now = new Date();
  const yyyymm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X');
  return `KPM-${yyyymm}-${rand}`;
}

export async function fetchPublicConfigFirestore(): Promise<PublicConfigResponse> {
  const path = 'publicConfig/active';
  try {
    const snap = await getDoc(doc(db, 'publicConfig', 'active'));
    if (!snap.exists()) {
      return {
        defaultKabupaten: KABUPATEN_LOCKED,
        defaultPendamping: '',
        activeBulanUsulan: '',
      };
    }
    const data = snap.data();
    return {
      defaultKabupaten: KABUPATEN_LOCKED,
      defaultPendamping: String(data.defaultPendamping || ''),
      activeBulanUsulan: String(data.activeBulanUsulan || ''),
    };
  } catch {
    return {
      defaultKabupaten: KABUPATEN_LOCKED,
      defaultPendamping: '',
      activeBulanUsulan: '',
    };
  }
}

export async function submitKpmPublicFirestore(
  payload: PublicSubmissionPayload
): Promise<PublicSubmissionReceipt> {
  const idData = generateSubmissionId();
  const path = `submissions/${idData}`;
  const tanggalInput = new Date().toISOString();

  let activeBulan = payload.bulanAktifUsulan.trim();
  try {
    const publicCfg = await fetchPublicConfigFirestore();
    if (publicCfg.activeBulanUsulan) {
      activeBulan = publicCfg.activeBulanUsulan;
    }
  } catch {
    // fallback to payload active month
  }

  const photoDataUrl = payload.photoDataUrl ? payload.photoDataUrl.trim() : '';
  const photoFileName = photoDataUrl ? `${idData}_${Date.now()}.jpg` : '';

  const docPayload = {
    idData,
    tanggalInput,
    namaPendamping: payload.namaPendamping.trim().slice(0, 120),
    bulanAktifUsulan: activeBulan.slice(0, 40),
    nama: payload.nama.trim().slice(0, 120),
    nik: payload.nik.replace(/\D/g, '').slice(0, 16),
    noKk: payload.noKk.replace(/\D/g, '').slice(0, 16),
    noWhatsapp: normalizeWhatsappNumber(payload.noWhatsapp || ''),
    usia: Math.trunc(Number(payload.usia)),
    tahunKepesertaan: Math.trunc(Number(payload.tahunKepesertaan)),
    kabupatenKota: KABUPATEN_LOCKED,
    kecamatan: KECAMATAN_LOCKED,
    desaKelurahan: payload.desaKelurahan.trim().slice(0, 100),
    klasterUsaha: payload.klasterUsaha.trim().slice(0, 60),
    namaUsaha: payload.namaUsaha.trim().slice(0, 120),
    produkUsaha: payload.produkUsaha.trim().slice(0, 120),
    mulaiUsaha: payload.mulaiUsaha.trim().slice(0, 20),
    pendapatanKotor: Number(payload.pendapatanKotor),
    pendapatanBersih: Number(payload.pendapatanBersih),
    pendapatanLuarUsaha: Number(payload.pendapatanLuarUsaha),
    bansosDiterima: payload.bansosDiterima.slice(0, 3),
    geotagText: payload.geotagText.trim().slice(0, 60),
    keterangan: payload.keterangan.trim().slice(0, 1000),
    photoDataUrl,
    photoFileName,
    syncStatus: 'pending',
    syncedAt: '',
    driveFileId: '',
    linkFotoDrive: '',
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'submissions', idData), docPayload);
    return {
      idData,
      tanggalInput,
      nama: docPayload.nama,
      message: 'Usulan graduasi mandiri Anda berhasil dikirim.',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAdminConfigFirestore(): Promise<WorkspaceConfig> {
  const path = 'adminConfig/workspace';
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'workspace'));
    if (!snap.exists()) {
      return { ...DEFAULT_WORKSPACE_CONFIG };
    }
    const data = snap.data();
    return {
      spreadsheetId: String(data.spreadsheetId || ''),
      spreadsheetTitle: String(data.spreadsheetTitle || ''),
      sheetName: String(data.sheetName || ''),
      driveFolderId: String(data.driveFolderId || ''),
      driveFolderName: String(
        data.driveFolderName || 'Foto Usaha KPM PKH Graduasi'
      ),
      defaultPendamping: String(data.defaultPendamping || ''),
      defaultKabupaten: KABUPATEN_LOCKED,
      activeBulanUsulan: String(data.activeBulanUsulan || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdminConfigFirestore(
  config: WorkspaceConfig
): Promise<WorkspaceConfig> {
  const path = 'adminConfig/workspace';
  const normalized: WorkspaceConfig = {
    spreadsheetId: config.spreadsheetId.trim().slice(0, 120),
    spreadsheetTitle: config.spreadsheetTitle.trim().slice(0, 160),
    sheetName: config.sheetName.trim().slice(0, 100),
    driveFolderId: config.driveFolderId.trim().slice(0, 120),
    driveFolderName: (
      config.driveFolderName.trim() || 'Foto Usaha KPM PKH Graduasi'
    ).slice(0, 120),
    defaultPendamping: config.defaultPendamping.trim().slice(0, 120),
    defaultKabupaten: KABUPATEN_LOCKED,
    activeBulanUsulan: config.activeBulanUsulan.trim().slice(0, 40),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'adminConfig', 'workspace'), {
      ...normalized,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'publicConfig', 'active'), {
      defaultKabupaten: KABUPATEN_LOCKED,
      defaultPendamping: normalized.defaultPendamping,
      activeBulanUsulan: normalized.activeBulanUsulan,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAdminSubmissionsFirestore(): Promise<
  ServerPendingSubmission[]
> {
  const path = 'submissions';
  try {
    const q = query(
      collection(db, 'submissions'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        idData: String(data.idData || d.id),
        tanggalInput: String(data.tanggalInput || ''),
        namaPendamping: String(data.namaPendamping || ''),
        bulanAktifUsulan: String(data.bulanAktifUsulan || ''),
        nama: String(data.nama || ''),
        nik: String(data.nik || ''),
        noKk: String(data.noKk || ''),
        noWhatsapp: String(data.noWhatsapp || ''),
        usia: Number(data.usia || 0),
        tahunKepesertaan: Number(data.tahunKepesertaan || 0),
        kabupatenKota: String(data.kabupatenKota || KABUPATEN_LOCKED),
        kecamatan: String(data.kecamatan || KECAMATAN_LOCKED),
        desaKelurahan: String(data.desaKelurahan || ''),
        klasterUsaha: String(data.klasterUsaha || ''),
        namaUsaha: String(data.namaUsaha || ''),
        produkUsaha: String(data.produkUsaha || ''),
        mulaiUsaha: String(data.mulaiUsaha || ''),
        pendapatanKotor: Number(data.pendapatanKotor || 0),
        pendapatanBersih: Number(data.pendapatanBersih || 0),
        pendapatanLuarUsaha: Number(data.pendapatanLuarUsaha || 0),
        bansosDiterima: Array.isArray(data.bansosDiterima)
          ? data.bansosDiterima.map(String)
          : [],
        geotagText: String(data.geotagText || ''),
        keterangan: String(data.keterangan || ''),
        photoFileName: String(data.photoFileName || ''),
        photoDataUrl: String(data.photoDataUrl || ''),
        syncStatus: data.syncStatus === 'synced' ? 'synced' : 'pending',
        syncedAt: String(data.syncedAt || ''),
        driveFileId: String(data.driveFileId || ''),
        linkFotoDrive: String(data.linkFotoDrive || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markServerSubmissionSyncedFirestore(
  idData: string,
  driveFileId: string,
  linkFotoDrive: string
): Promise<void> {
  const path = `submissions/${idData}`;
  try {
    await updateDoc(doc(db, 'submissions', idData), {
      syncStatus: 'synced',
      syncedAt: new Date().toISOString(),
      driveFileId: driveFileId.trim().slice(0, 160),
      linkFotoDrive: linkFotoDrive.trim().slice(0, 300),
      photoDataUrl: '',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteServerSubmissionFirestore(
  idData: string
): Promise<void> {
  const path = `submissions/${idData}`;
  try {
    await deleteDoc(doc(db, 'submissions', idData));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const PRIMARY_ADMIN_EMAIL = 'androsendy@gmail.com';

export async function fetchMyStaffAccessFirestore(
  rawEmail: string,
  fallbackDisplayName = ''
): Promise<StaffAccess | null> {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return null;

  if (email === PRIMARY_ADMIN_EMAIL) {
    return {
      email,
      role: 'admin',
      displayName: fallbackDisplayName || 'Admin Utama',
      namaPendamping: '',
      isPrimaryAdmin: true,
    };
  }

  const path = `allowedAccounts/${email}`;
  try {
    const snap = await getDoc(doc(db, 'allowedAccounts', email));
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    const role: StaffRole = data.role === 'admin' ? 'admin' : 'pendamping';
    return {
      email,
      role,
      displayName: String(data.displayName || fallbackDisplayName || email),
      namaPendamping: String(data.namaPendamping || ''),
      isPrimaryAdmin: false,
    };
  } catch {
    return null;
  }
}

export async function fetchAllowedAccountsFirestore(): Promise<AllowedAccount[]> {
  const path = 'allowedAccounts';
  try {
    const q = query(
      collection(db, 'allowedAccounts'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAtRaw = data.createdAt;
      let createdAtStr = '';
      if (
        createdAtRaw &&
        typeof createdAtRaw === 'object' &&
        'toDate' in createdAtRaw &&
        typeof createdAtRaw.toDate === 'function'
      ) {
        createdAtStr = createdAtRaw.toDate().toISOString();
      }
      return {
        email: String(data.email || d.id),
        displayName: String(data.displayName || ''),
        role: data.role === 'admin' ? 'admin' : 'pendamping',
        namaPendamping: String(data.namaPendamping || ''),
        addedBy: String(data.addedBy || ''),
        createdAt: createdAtStr,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertAllowedAccountFirestore(
  account: {
    email: string;
    displayName: string;
    role: StaffRole;
    namaPendamping: string;
  },
  addedByEmail: string
): Promise<AllowedAccount> {
  const email = account.email.trim().toLowerCase();
  const displayName = account.displayName.trim().slice(0, 120);
  const namaPendamping = account.namaPendamping.trim().slice(0, 120);
  const addedBy = addedByEmail.trim().toLowerCase();
  const path = `allowedAccounts/${email}`;

  try {
    const ref = doc(db, 'allowedAccounts', email);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const prev = existingSnap.data();
      await updateDoc(ref, {
        email,
        displayName,
        role: account.role,
        namaPendamping,
        addedBy: String(prev.addedBy || addedBy),
        createdAt: prev.createdAt,
      });
    } else {
      await setDoc(ref, {
        email,
        displayName,
        role: account.role,
        namaPendamping,
        addedBy,
        createdAt: serverTimestamp(),
      });
    }
    return {
      email,
      displayName,
      role: account.role,
      namaPendamping,
      addedBy,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAllowedAccountFirestore(
  rawEmail: string
): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  if (email === PRIMARY_ADMIN_EMAIL) {
    throw new Error('Akun Admin Utama tidak dapat dihapus.');
  }
  const path = `allowedAccounts/${email}`;
  try {
    await deleteDoc(doc(db, 'allowedAccounts', email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
