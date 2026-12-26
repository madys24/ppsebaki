import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  Database,
  FilePlus2,
  FolderSync,
  Lock,
  RefreshCw,
} from 'lucide-react';
import {
  AllowedAccount,
  KpmRecord,
  PendingOfflineSubmission,
  StaffAccess,
  StaffRole,
  StatusVerifikasi,
  WorkspaceConfig,
} from './types/kpm';
import {
  formatGoogleAuthError,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/googleAuth';
import {
  appendKpmRecord,
  deleteKpmRow,
  fetchKpmRecords,
  inspectSpreadsheet,
  updateKpmRecord,
} from './lib/googleSheets';
import {
  deleteDriveFile,
  ensurePhotoFolder,
  GoogleApiError,
  uploadBusinessPhoto,
} from './lib/googleDrive';
import {
  deleteAllowedAccount,
  deleteServerSubmission,
  fetchAdminConfig,
  fetchAdminSubmissions,
  fetchAdminUploadBlob,
  fetchAllowedAccounts,
  fetchMyStaffAccess,
  fetchPublicConfig,
  markServerSubmissionSynced,
  PublicSubmissionPayload,
  saveAdminConfig,
  ServerPendingSubmission,
  serverSubmissionToKpmRecord,
  submitKpmPublic,
  upsertAllowedAccount,
} from './lib/backendApi';
import { loadOfflineQueue, saveOfflineQueue } from './lib/storage';
import { GoogleSignInGate } from './components/GoogleSignInGate';
import { KpmIntakeForm } from './components/KpmIntakeForm';
import { KpmDataList } from './components/KpmDataList';
import { VerificationWorkspace } from './components/VerificationWorkspace';
import { GoogleSetupPanel } from './components/GoogleSetupPanel';

type AppMode = 'public' | 'admin';
type AdminTab = 'data' | 'verifikasi' | 'input' | 'sinkron';

const EMPTY_CONFIG: WorkspaceConfig = {
  spreadsheetId: '',
  spreadsheetTitle: '',
  sheetName: '',
  driveFolderId: '',
  driveFolderName: 'Foto Usaha KPM PKH Graduasi',
  defaultPendamping: '',
  defaultKabupaten: '',
  activeBulanUsulan: '',
};

export default function App() {
  const [appMode, setAppMode] = useState<AppMode>(() =>
    typeof window !== 'undefined' && window.location.hash === '#admin'
      ? 'admin'
      : 'public'
  );
  const [adminTab, setAdminTab] = useState<AdminTab>('data');

  // Public KPM state (no login required)
  const [publicDefaults, setPublicDefaults] = useState({
    defaultKabupaten: '',
    defaultPendamping: '',
    activeBulanUsulan: '',
  });
  const [offlineQueue, setOfflineQueue] = useState<PendingOfflineSubmission[]>(
    () => loadOfflineQueue()
  );
  const [sendingOffline, setSendingOffline] = useState(false);
  const [offlineSyncMsg, setOfflineSyncMsg] = useState<string | null>(null);
  const [showPanduan, setShowPanduan] = useState(false);

  // Admin auth & Workspace state
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(
    null
  );

  const [config, setConfig] = useState<WorkspaceConfig>(EMPTY_CONFIG);
  const [staffAccess, setStaffAccess] = useState<StaffAccess | null>(null);
  const [allowedAccounts, setAllowedAccounts] = useState<AllowedAccount[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState<boolean>(false);
  const [viewingSource, setViewingSource] = useState<'sheets' | 'cloud'>('sheets');

  const [records, setRecords] = useState<KpmRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState<boolean>(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);

  const [serverSubmissions, setServerSubmissions] = useState<
    ServerPendingSubmission[]
  >([]);
  const [syncingPending, setSyncingPending] = useState<boolean>(false);
  const [autoSyncFeedback, setAutoSyncFeedback] = useState<string | null>(null);

  const [editingRecord, setEditingRecord] = useState<KpmRecord | null>(null);
  const [focusedVerifyId, setFocusedVerifyId] = useState<string | null>(null);

  const autoSyncTriggeredRef = useRef<boolean>(false);
  const isAdmin = staffAccess?.role === 'admin';

  // Sync URL hash <-> mode
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#admin') {
        setAppMode('admin');
      } else {
        setAppMode('public');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const switchMode = (nextMode: AppMode) => {
    setAppMode(nextMode);
    if (typeof window !== 'undefined') {
      if (nextMode === 'admin') {
        window.location.hash = 'admin';
      } else {
        window.history.replaceState(
          null,
          '',
          window.location.pathname + window.location.search
        );
      }
    }
  };

  // Load public defaults once
  useEffect(() => {
    fetchPublicConfig().then(setPublicDefaults);
  }, []);

  // Firebase Auth listener for Admin Portal
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedUser, token) => {
        setUser(signedUser);
        setAccessToken(token);
        setNeedsAuth(false);
      },
      (signedUser) => {
        setUser(signedUser);
        setAccessToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const verifyStaffSession = useCallback(
    async (signedUser: User): Promise<StaffAccess | null> => {
      const email = (signedUser.email || '').trim().toLowerCase();
      const access = await fetchMyStaffAccess(
        email,
        signedUser.displayName || ''
      );
      if (!access) {
        return null;
      }
      setStaffAccess(access);
      return access;
    },
    []
  );

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    setUnauthorizedDomain(null);
    try {
      const res = await googleSignIn();
      if (res) {
        const access = await verifyStaffSession(res.user);
        if (!access) {
          const email = (res.user.email || '').trim().toLowerCase();
          await logout().catch(() => {});
          setUser(null);
          setAccessToken(null);
          setStaffAccess(null);
          setNeedsAuth(true);
          setAuthError(
            `Akses ditolak. Akun Google (${email}) belum didaftarkan oleh Admin sebagai Admin atau Pendamping.`
          );
          return;
        }
        const loadedConfig = await fetchAdminConfig(res.accessToken);
        setConfig(loadedConfig);
        setUser(res.user);
        setAccessToken(res.accessToken);
        setNeedsAuth(false);
        setAdminTab('data');
        autoSyncTriggeredRef.current = false;
      }
    } catch (err: unknown) {
      await logout().catch(() => {});
      setUser(null);
      setAccessToken(null);
      setStaffAccess(null);
      setNeedsAuth(true);
      const formatted = formatGoogleAuthError(err);
      setAuthError(formatted.message);
      setUnauthorizedDomain(formatted.unauthorizedDomain || null);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
    setStaffAccess(null);
    setAllowedAccounts([]);
    setNeedsAuth(true);
    setRecords([]);
    setServerSubmissions([]);
    setConfig(EMPTY_CONFIG);
    setViewingSource('sheets');
    autoSyncTriggeredRef.current = false;
  };

  const handleConfigChange = useCallback(
    async (next: WorkspaceConfig) => {
      const token = getAccessToken() || accessToken;
      if (!token) throw new Error('Sesi admin tidak tersedia.');
      const saved = await saveAdminConfig(token, next);
      setConfig(saved);
      setPublicDefaults({
        defaultKabupaten: saved.defaultKabupaten,
        defaultPendamping: saved.defaultPendamping,
        activeBulanUsulan: saved.activeBulanUsulan,
      });
    },
    [accessToken]
  );

  const handleApiError = useCallback((err: unknown): never => {
    if (err instanceof GoogleApiError && err.status === 401) {
      setAccessToken(null);
      setNeedsAuth(true);
      setAuthError('Sesi Google Anda berakhir. Masuk kembali untuk melanjutkan.');
    }
    throw err;
  }, []);

  const refreshAdminAll = useCallback(async () => {
    const token = getAccessToken() || accessToken;
    if (!token || !user) return;

    setLoadingRecords(true);
    setRecordsError(null);
    try {
      let currentAccess = staffAccess;
      if (!currentAccess) {
        currentAccess = await verifyStaffSession(user);
        if (!currentAccess) {
          const email = (user.email || '').trim().toLowerCase();
          await logout().catch(() => {});
          setUser(null);
          setAccessToken(null);
          setNeedsAuth(true);
          setAuthError(
            `Akses ditolak. Akun Google (${email}) belum didaftarkan oleh Admin sebagai Admin atau Pendamping.`
          );
          return;
        }
      }

      const [cfg, subs] = await Promise.all([
        fetchAdminConfig(token),
        fetchAdminSubmissions(token),
      ]);
      setConfig(cfg);
      setServerSubmissions(subs);

      if (currentAccess.role === 'admin') {
        setLoadingAccounts(true);
        fetchAllowedAccounts()
          .then(setAllowedAccounts)
          .catch(() => {})
          .finally(() => setLoadingAccounts(false));
      }

      if (cfg.spreadsheetId && cfg.sheetName) {
        try {
          const list = await fetchKpmRecords(
            token,
            cfg.spreadsheetId,
            cfg.sheetName
          );
          setRecords(list.slice().reverse());
          setViewingSource('sheets');
        } catch (sheetErr: unknown) {
          if (sheetErr instanceof GoogleApiError && sheetErr.status === 401) {
            throw sheetErr;
          }
          // Fall back cleanly to Firestore cloud submissions so Pendamping can still view entries
          // even when the Admin's Google Sheet is not shared with them yet.
          setRecords(subs.map(serverSubmissionToKpmRecord));
          setViewingSource('cloud');
          if (currentAccess.role === 'admin') {
            setRecordsError(
              sheetErr instanceof Error
                ? `Gagal membaca Google Sheets (${sheetErr.message}). Menampilkan data dari penyimpanan cloud.`
                : 'Gagal membaca Google Sheets. Menampilkan data dari penyimpanan cloud.'
            );
          }
        }
      } else {
        setRecords(subs.map(serverSubmissionToKpmRecord));
        setViewingSource('cloud');
      }
    } catch (err: unknown) {
      if (err instanceof GoogleApiError && err.status === 401) {
        setAccessToken(null);
        setNeedsAuth(true);
        setAuthError('Sesi Google berakhir. Silakan masuk kembali.');
      } else {
        setRecordsError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat data rekap.'
        );
      }
    } finally {
      setLoadingRecords(false);
    }
  }, [accessToken, user, staffAccess, verifyStaffSession]);

  useEffect(() => {
    if (appMode === 'admin' && !needsAuth && accessToken && user) {
      refreshAdminAll();
    }
  }, [appMode, needsAuth, accessToken, user, refreshAdminAll]);

  const pendingServerSubmissions = useMemo(
    () => serverSubmissions.filter((s) => s.syncStatus === 'pending'),
    [serverSubmissions]
  );

  const syncPendingToGoogle = useCallback(async () => {
    const token = getAccessToken() || accessToken;
    if (!token || !config.spreadsheetId || !config.sheetName) return;
    if (pendingServerSubmissions.length === 0) return;

    setSyncingPending(true);
    setAutoSyncFeedback(null);
    let syncedCount = 0;

    try {
      let currentFolderId = config.driveFolderId;

      for (const sub of pendingServerSubmissions) {
        let driveFileId = '';
        let linkFotoDrive = '';

        if (sub.photoDataUrl || sub.photoFileName) {
          const folder = await ensurePhotoFolder(token, currentFolderId);
          if (folder.id !== currentFolderId) {
            currentFolderId = folder.id;
            await handleConfigChange({
              ...config,
              driveFolderId: folder.id,
              driveFolderName: folder.name,
            });
          }
          const targetFileName = sub.photoFileName || `${sub.idData}.jpg`;
          const blob = await fetchAdminUploadBlob(
            token,
            targetFileName,
            sub.photoDataUrl
          );
          const uploaded = await uploadBusinessPhoto(
            token,
            folder.id,
            blob,
            targetFileName
          );
          driveFileId = uploaded.fileId;
          linkFotoDrive = uploaded.webViewLink;
        }

        const record = serverSubmissionToKpmRecord(sub);
        record.driveFileId = driveFileId;
        record.linkFotoDrive = linkFotoDrive;

        await appendKpmRecord(
          token,
          config.spreadsheetId,
          config.sheetName,
          record
        );

        await markServerSubmissionSynced(
          token,
          sub.idData,
          driveFileId,
          linkFotoDrive
        );
        syncedCount += 1;
      }

      if (syncedCount > 0) {
        setAutoSyncFeedback(
          `${syncedCount} usulan mandiri KPM berhasil disinkronkan ke Google Sheets & Google Drive.`
        );
        await refreshAdminAll();
      }
    } catch (err: unknown) {
      setRecordsError(
        err instanceof Error
          ? err.message
          : 'Sebagian data gagal disinkronkan ke Google Sheets/Drive.'
      );
    } finally {
      setSyncingPending(false);
    }
  }, [
    accessToken,
    config,
    pendingServerSubmissions,
    handleConfigChange,
    refreshAdminAll,
  ]);

  // Auto-sync incoming KPM self-submissions when Admin opens portal with configured sheet
  useEffect(() => {
    if (
      appMode === 'admin' &&
      !needsAuth &&
      accessToken &&
      isAdmin &&
      config.spreadsheetId &&
      config.sheetName &&
      pendingServerSubmissions.length > 0 &&
      !syncingPending &&
      !autoSyncTriggeredRef.current
    ) {
      autoSyncTriggeredRef.current = true;
      syncPendingToGoogle();
    }
  }, [
    appMode,
    needsAuth,
    accessToken,
    isAdmin,
    config.spreadsheetId,
    config.sheetName,
    pendingServerSubmissions.length,
    syncingPending,
    syncPendingToGoogle,
  ]);

  // Public KPM submission handlers
  const handlePublicSubmit = async (payload: PublicSubmissionPayload) => {
    return await submitKpmPublic(payload);
  };

  const handleSaveOfflineDraft = (
    record: Omit<KpmRecord, 'rowIndex' | 'linkFotoDrive' | 'driveFileId'>,
    photoDataUrl?: string,
    photoFileName?: string
  ) => {
    const item: PendingOfflineSubmission = {
      localId: `LOCAL-${Date.now()}`,
      createdAt: new Date().toISOString(),
      record,
      photoDataUrl,
      photoFileName,
    };
    const nextQueue = [...offlineQueue, item];
    setOfflineQueue(nextQueue);
    saveOfflineQueue(nextQueue);
  };

  const handleSendPublicOfflineDrafts = async () => {
    if (offlineQueue.length === 0) return;
    setSendingOffline(true);
    setOfflineSyncMsg(null);
    let sent = 0;
    const remaining = [...offlineQueue];

    try {
      for (const item of offlineQueue) {
        await submitKpmPublic({
          namaPendamping: item.record.namaPendamping,
          bulanAktifUsulan: item.record.bulanAktifUsulan,
          nama: item.record.nama,
          nik: item.record.nik,
          noKk: item.record.noKk,
          noWhatsapp: item.record.noWhatsapp || '',
          usia: Number(item.record.usia),
          tahunKepesertaan: Number(item.record.tahunKepesertaan),
          kabupatenKota: item.record.kabupatenKota,
          kecamatan: item.record.kecamatan,
          desaKelurahan: item.record.desaKelurahan,
          klasterUsaha: item.record.klasterUsaha,
          namaUsaha: item.record.namaUsaha || '',
          produkUsaha: item.record.produkUsaha,
          mulaiUsaha: item.record.mulaiUsaha,
          pendapatanKotor: Number(item.record.pendapatanKotor),
          pendapatanBersih: Number(item.record.pendapatanBersih),
          pendapatanLuarUsaha: Number(item.record.pendapatanLuarUsaha),
          bansosDiterima: item.record.bansosDiterima,
          geotagText: item.record.geotagText,
          keterangan: item.record.keterangan,
          photoDataUrl: item.photoDataUrl,
        });
        sent += 1;
        const idx = remaining.findIndex((r) => r.localId === item.localId);
        if (idx !== -1) {
          remaining.splice(idx, 1);
          setOfflineQueue([...remaining]);
          saveOfflineQueue([...remaining]);
        }
      }
      setOfflineSyncMsg(`${sent} draft usulan berhasil dikirim.`);
    } catch (err: unknown) {
      setOfflineSyncMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim draft. Pastikan koneksi internet aktif.'
      );
    } finally {
      setSendingOffline(false);
    }
  };

  // Admin direct Sheet operations
  const handleAdminSubmitOnline = async (
    record: KpmRecord,
    photoBlob?: Blob,
    photoFileName?: string
  ) => {
    const token = getAccessToken() || accessToken;
    if (!token) {
      setNeedsAuth(true);
      throw new Error('Silakan masuk kembali sebagai Admin.');
    }

    try {
      let nextRecord = { ...record };
      let updatedConfig = config;

      if (photoBlob && photoFileName) {
        const folder = await ensurePhotoFolder(token, config.driveFolderId);
        if (folder.id !== config.driveFolderId) {
          updatedConfig = {
            ...config,
            driveFolderId: folder.id,
            driveFolderName: folder.name,
          };
          await handleConfigChange(updatedConfig);
        }
        const uploaded = await uploadBusinessPhoto(
          token,
          folder.id,
          photoBlob,
          photoFileName
        );
        nextRecord = {
          ...nextRecord,
          driveFileId: uploaded.fileId,
          linkFotoDrive: uploaded.webViewLink,
        };
      }

      if (editingRecord && editingRecord.rowIndex) {
        await updateKpmRecord(
          token,
          updatedConfig.spreadsheetId,
          updatedConfig.sheetName,
          { ...nextRecord, rowIndex: editingRecord.rowIndex }
        );
        setEditingRecord(null);
      } else {
        await appendKpmRecord(
          token,
          updatedConfig.spreadsheetId,
          updatedConfig.sheetName,
          nextRecord
        );
      }

      await refreshAdminAll();
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleUpdateVerification = async (
    record: KpmRecord,
    nextStatus: StatusVerifikasi,
    catatan: string
  ) => {
    const token = getAccessToken() || accessToken;
    if (!token) {
      setNeedsAuth(true);
      throw new Error('Sesi habis. Silakan masuk kembali.');
    }
    try {
      await updateKpmRecord(token, config.spreadsheetId, config.sheetName, {
        ...record,
        statusVerifikasi: nextStatus,
        catatanVerifikasi: catatan,
      });
      await refreshAdminAll();
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteRecord = async (
    record: KpmRecord,
    alsoDeleteDrivePhoto: boolean
  ) => {
    const token = getAccessToken() || accessToken;
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    if (!record.rowIndex) return;

    try {
      const meta = await inspectSpreadsheet(token, config.spreadsheetId);
      const sheetObj = meta.sheets.find((s) => s.title === config.sheetName);
      if (!sheetObj) {
        throw new Error(`Tab "${config.sheetName}" tidak ditemukan.`);
      }
      await deleteKpmRow(
        token,
        config.spreadsheetId,
        sheetObj.sheetId,
        record.rowIndex
      );
      if (alsoDeleteDrivePhoto && record.driveFileId) {
        await deleteDriveFile(token, record.driveFileId).catch(() => {});
      }
      await refreshAdminAll();
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleDeleteServerSubmission = async (idData: string) => {
    const token = getAccessToken() || accessToken;
    if (!token) return;
    await deleteServerSubmission(token, idData);
    await refreshAdminAll();
  };

  const handleAddAllowedAccount = async (account: {
    email: string;
    displayName: string;
    role: StaffRole;
    namaPendamping: string;
  }) => {
    const actorEmail = user?.email || '';
    if (!actorEmail) throw new Error('Sesi akun tidak ditemukan.');
    await upsertAllowedAccount(account, actorEmail);
    const updated = await fetchAllowedAccounts();
    setAllowedAccounts(updated);
  };

  const handleDeleteAllowedAccount = async (email: string) => {
    await deleteAllowedAccount(email);
    const updated = await fetchAllowedAccounts();
    setAllowedAccounts(updated);
  };

  // =========================================================================
  // VIEW 1: PUBLIC KPM SELF-SUBMISSION PORTAL (Zero Google Login Required)
  // =========================================================================
  if (appMode === 'public') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {/* Clean 3-zone Top Bar on Desktop, compact 52px on Mobile */}
        <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              Graduasi KPM PKH
            </span>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => setShowPanduan((v) => !v)}
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                {showPanduan ? 'Tutup Panduan' : 'Panduan Pengisian'}
              </button>
              <a
                href="#formulir-kpm"
                className="text-[#0D6E52] font-semibold whitespace-nowrap shrink-0"
              >
                Formulir Mandiri
              </a>
            </nav>

            <button
              type="button"
              onClick={() => switchMode('admin')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span>Portal Admin</span>
            </button>
          </div>
        </header>

        <main
          id="formulir-kpm"
          className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6"
        >
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#0D6E52]">
              Pengusulan Mandiri Program Pemberdayaan Usaha
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              Formulir Usulan Graduasi KPM PKH
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              Silakan isi data diri sesuai KTP/KK, informasi usaha yang dijalankan, serta foto dan lokasi usaha Anda. Data akan langsung diteruskan ke tim Pendamping / Admin PKH untuk direkap dan diverifikasi.
            </p>
            <button
              type="button"
              onClick={() => setShowPanduan((v) => !v)}
              className="md:hidden text-xs font-semibold text-[#0D6E52] hover:underline pt-1"
            >
              {showPanduan ? 'Sembunyikan panduan pengisian' : 'Lihat panduan pengisian singkat'}
            </button>
          </div>

          {showPanduan && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-600">
              <div>
                <p className="font-semibold text-slate-900 mb-1">
                  1. Siapkan KTP & KK
                </p>
                <p>Pastikan NIK dan No. KK diisi tepat 16 digit sesuai dokumen asli.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 mb-1">
                  2. Hitung Omzet & Bersih
                </p>
                <p>Omzet adalah total penjualan sebulan. Pendapatan bersih adalah sisa setelah dikurangi modal/biaya.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 mb-1">
                  3. Foto & GPS di Tempat Usaha
                </p>
                <p>Gunakan tombol Ambil Foto dan Ambil Lokasi GPS saat Anda berada di lokasi usaha.</p>
              </div>
            </div>
          )}

          {/* Offline Draft Banner for KPM */}
          {(offlineQueue.length > 0 || offlineSyncMsg) && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-amber-950">
                {offlineQueue.length > 0 ? (
                  <>
                    <p className="font-semibold">
                      Ada {offlineQueue.length} draft usulan tersimpan di HP Anda
                    </p>
                    <p className="text-xs text-amber-900 mt-0.5">
                      Tekan tombol di kanan untuk mengirimkan draft saat internet lancar.
                    </p>
                  </>
                ) : (
                  <p className="font-medium text-emerald-900">{offlineSyncMsg}</p>
                )}
              </div>
              {offlineQueue.length > 0 && (
                <button
                  type="button"
                  onClick={handleSendPublicOfflineDrafts}
                  disabled={sendingOffline}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>
                    {sendingOffline ? 'Mengirim Draft...' : 'Kirim Draft Sekarang'}
                  </span>
                </button>
              )}
            </div>
          )}

          <KpmIntakeForm
            mode="public"
            defaultKabupaten={publicDefaults.defaultKabupaten}
            defaultPendamping={publicDefaults.defaultPendamping}
            activeBulanUsulan={publicDefaults.activeBulanUsulan}
            onSubmitPublic={handlePublicSubmit}
            onSaveOfflineDraft={handleSaveOfflineDraft}
          />
        </main>

        <footer className="border-t border-slate-200 bg-white py-5 px-4 sm:px-6 text-xs text-slate-500">
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
            <span>Pendataan Mandiri Graduasi Program Pemberdayaan Usaha KPM PKH</span>
            <button
              type="button"
              onClick={() => switchMode('admin')}
              className="text-slate-600 hover:text-slate-900 font-medium underline underline-offset-4"
            >
              Masuk Portal Admin & Rekap
            </button>
          </div>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: ADMIN PORTAL (Google Sign-In + Google Sheets & Drive Settings)
  // =========================================================================
  if (needsAuth || !accessToken) {
    return (
      <GoogleSignInGate
        isLoggingIn={isLoggingIn}
        error={authError}
        unauthorizedDomain={unauthorizedDomain}
        onLogin={handleLogin}
        onBackToPublic={() => switchMode('public')}
      />
    );
  }

  const adminTitleMap: Record<AdminTab, string> = {
    data: 'Rekap Data KPM',
    verifikasi: isAdmin ? 'Verifikasi Lapangan' : 'Detail & Kelengkapan',
    input: editingRecord ? 'Ubah Data KPM' : 'Input Data (Admin)',
    sinkron: isAdmin ? 'Pengaturan Google & Akun' : 'Akun & Tautan',
  };

  const visibleTabs = isAdmin
    ? ([
        { id: 'data', label: `Rekap Data (${records.length})` },
        { id: 'verifikasi', label: 'Verifikasi' },
        { id: 'input', label: 'Input Admin' },
        {
          id: 'sinkron',
          label:
            pendingServerSubmissions.length > 0
              ? `Pengaturan (${pendingServerSubmissions.length})`
              : 'Pengaturan & Akun',
        },
      ] as const)
    : ([
        { id: 'data', label: `Rekap Data (${records.length})` },
        { id: 'verifikasi', label: 'Kelengkapan' },
        { id: 'sinkron', label: 'Akun' },
      ] as const);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Desktop Admin Top Bar (Strict 3-zone contract) */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setAdminTab('data')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {isAdmin ? 'Admin Graduasi PKH' : 'Portal Pendamping PKH'}
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium">
            {visibleTabs.map((nav) => {
              const active = adminTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setAdminTab(nav.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#0D6E52] text-[#0D6E52] font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => switchMode('public')}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Halaman KPM</span>
          </button>
        </div>
      </header>

      {/* Mobile Admin Top Bar (<= 52px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => switchMode('public')}
          className="min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>KPM</span>
        </button>
        <span className="text-sm font-bold text-slate-900 truncate">
          {adminTitleMap[adminTab]}
        </span>
        <button
          type="button"
          onClick={refreshAdminAll}
          disabled={loadingRecords}
          className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loadingRecords ? 'animate-spin' : ''}`}
          />
        </button>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-24 md:pb-12 space-y-5">
        <div className="hidden md:flex items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {adminTitleMap[adminTab]}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              {adminTab === 'data' &&
                'Rekapitulasi usulan graduasi KPM PKH yang tersimpan di Google Sheets.'}
              {adminTab === 'verifikasi' &&
                'Periksa foto usaha di Google Drive, lokasi geotag, dan tetapkan kelayakan graduasi.'}
              {adminTab === 'input' &&
                'Input atau ubah baris data KPM secara langsung ke Google Sheets.'}
              {adminTab === 'sinkron' &&
                (isAdmin
                  ? 'Pengaturan Google Sheets, folder foto Google Drive, isian bawaan formulir KPM, dan akun petugas.'
                  : 'Informasi akun Pendamping aktif dan tautan formulir KPM.')}
            </p>
          </div>
          {config.spreadsheetTitle && adminTab !== 'sinkron' && viewingSource === 'sheets' && (
            <div className="text-right text-xs text-slate-500">
              <span>Database: </span>
              <span className="font-semibold text-slate-800">
                {config.spreadsheetTitle}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{config.sheetName}</span>
            </div>
          )}
        </div>

        {/* Auto-sync feedback or pending incoming submissions banner */}
        {autoSyncFeedback && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3 text-sm text-emerald-950">
            <CheckCircle2 className="w-5 h-5 text-[#0D6E52] shrink-0" />
            <span>{autoSyncFeedback}</span>
          </div>
        )}

        {isAdmin && pendingServerSubmissions.length > 0 && adminTab !== 'sinkron' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-amber-950">
              <p className="font-semibold">
                {pendingServerSubmissions.length} usulan mandiri baru dari KPM siap direkap ke Google Sheets & Drive
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                {config.spreadsheetId
                  ? 'Klik tombol di kanan untuk menyinkronkan usulan masuk terbaru sekarang.'
                  : 'Hubungkan Google Sheets terlebih dahulu pada tab Pengaturan Google.'}
              </p>
            </div>
            {config.spreadsheetId ? (
              <button
                type="button"
                onClick={syncPendingToGoogle}
                disabled={syncingPending}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <CloudUpload className="w-4 h-4" />
                <span>
                  {syncingPending
                    ? 'Menyinkronkan...'
                    : 'Sinkronkan ke Google Sheets'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAdminTab('sinkron')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Atur Google Sheets
              </button>
            )}
          </div>
        )}

        {adminTab === 'data' && (
          <KpmDataList
            records={records}
            loading={loadingRecords}
            error={recordsError}
            config={config}
            accessToken={accessToken}
            isAdmin={isAdmin}
            viewingSource={viewingSource}
            onRefresh={refreshAdminAll}
            onCreateNew={() => {
              setEditingRecord(null);
              setAdminTab('input');
            }}
            onEditRecord={(rec) => {
              setEditingRecord(rec);
              setAdminTab('input');
            }}
            onDeleteRecord={handleDeleteRecord}
            onOpenVerify={(rec) => {
              setFocusedVerifyId(rec.idData);
              setAdminTab('verifikasi');
            }}
            onOpenSetup={() => setAdminTab('sinkron')}
          />
        )}

        {adminTab === 'verifikasi' && (
          <VerificationWorkspace
            records={records}
            config={config}
            accessToken={accessToken}
            isAdmin={isAdmin}
            focusedRecordId={focusedVerifyId}
            onSelectRecordId={setFocusedVerifyId}
            onUpdateVerification={handleUpdateVerification}
            onOpenSetup={() => setAdminTab('sinkron')}
          />
        )}

        {adminTab === 'input' && isAdmin && (
          <KpmIntakeForm
            mode="admin"
            config={config}
            accessToken={accessToken}
            officerFallbackName={user?.displayName || ''}
            editingRecord={editingRecord}
            onCancelEdit={() => setEditingRecord(null)}
            onSubmitAdminOnline={handleAdminSubmitOnline}
            onOpenSetup={() => setAdminTab('sinkron')}
          />
        )}

        {adminTab === 'sinkron' && (
          <GoogleSetupPanel
            user={user}
            staffAccess={staffAccess}
            accessToken={accessToken}
            config={config}
            pendingSubmissions={pendingServerSubmissions}
            syncingPending={syncingPending}
            allowedAccounts={allowedAccounts}
            loadingAccounts={loadingAccounts}
            onAddAccount={handleAddAllowedAccount}
            onDeleteAccount={handleDeleteAllowedAccount}
            onConfigChange={handleConfigChange}
            onSyncPendingSubmissions={syncPendingToGoogle}
            onDeleteServerSubmission={handleDeleteServerSubmission}
            onRefreshData={refreshAdminAll}
            onLogout={handleLogout}
            onRequireReauth={handleLogin}
          />
        )}
      </main>

      {/* Mobile Admin Bottom Nav */}
      <nav
        aria-label="Navigasi admin"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div
          className={`grid ${
            isAdmin ? 'grid-cols-4' : 'grid-cols-3'
          } h-16 items-center`}
        >
          {(isAdmin
            ? ([
                { id: 'data', label: 'Rekap', icon: Database },
                { id: 'verifikasi', label: 'Verifikasi', icon: ClipboardCheck },
                { id: 'input', label: 'Input', icon: FilePlus2 },
                { id: 'sinkron', label: 'Pengaturan', icon: FolderSync },
              ] as const)
            : ([
                { id: 'data', label: 'Rekap', icon: Database },
                { id: 'verifikasi', label: 'Cek', icon: ClipboardCheck },
                { id: 'sinkron', label: 'Akun', icon: FolderSync },
              ] as const)
          ).map((tab) => {
            const active = adminTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAdminTab(tab.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors relative ${
                  active ? 'text-[#0D6E52]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap">
                  {tab.label}
                </span>
                {isAdmin &&
                  tab.id === 'sinkron' &&
                  pendingServerSubmissions.length > 0 && (
                    <span className="absolute top-1.5 right-4 px-1.5 min-w-[16px] h-4 rounded-full bg-amber-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                      {pendingServerSubmissions.length}
                    </span>
                  )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
