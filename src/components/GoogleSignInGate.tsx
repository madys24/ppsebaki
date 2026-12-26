import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Lock,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../lib/googleAuth';

interface GoogleSignInGateProps {
  isLoggingIn: boolean;
  error: string | null;
  unauthorizedDomain?: string | null;
  onLogin: () => Promise<void>;
  onBackToPublic: () => void;
}

export const GoogleSignInGate: React.FC<GoogleSignInGateProps> = ({
  isLoggingIn,
  error,
  unauthorizedDomain = null,
  onLogin,
  onBackToPublic,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto space-y-4">
        <div>
          <button
            type="button"
            onClick={onBackToPublic}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Formulir Usulan Mandiri KPM</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 relative bg-slate-900 min-h-[220px] sm:min-h-[280px] lg:min-h-[500px]">
            {!imgFailed ? (
              <img
                src="/src/assets/images/umkm_field_verification_1796314409517.jpg"
                alt="Rekapitulasi data usaha mikro KPM PKH"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover lg:absolute lg:inset-0"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#0D6E52] to-slate-900 flex items-center justify-center p-8">
                <FileSpreadsheet className="w-16 h-16 text-emerald-200/80" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent flex flex-col justify-end p-6 sm:p-8 text-white">
              <p className="text-xs font-medium text-emerald-300">
                Portal Admin & Pendamping PKH
              </p>
              <h2 className="text-xl sm:text-2xl font-bold leading-snug mt-1 text-balance">
                Rekapitulasi & Sinkronisasi Google Sheets dan Drive
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 mt-2 max-w-md leading-relaxed">
                Khusus petugas/admin untuk menghubungkan database Google Sheets, menyinkronkan usulan masuk dari KPM, serta memverifikasi kelayakan graduasi.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center gap-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D6E52]">
                <Lock className="w-3.5 h-3.5" />
                <span>Akses Admin & Pendamping</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                Masuk ke Portal Rekap
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Gunakan akun Google Admin atau Pendamping PKH yang sudah didaftarkan untuk membuka hasil entrian KPM, mengelola sinkronisasi Google Sheets, dan verifikasi.
              </p>
            </div>

            <div className="space-y-3 border-y border-slate-100 py-5">
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="w-5 h-5 text-[#0D6E52] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Pengaturan Google Sheets Terpusat
                  </p>
                  <p className="text-xs text-slate-600">
                    Admin cukup mengatur tautan Google Sheet & folder Drive satu kali saja.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <FolderOpen className="w-5 h-5 text-[#0D6E52] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Sinkronisasi Otomatis Usulan KPM
                  </p>
                  <p className="text-xs text-slate-600">
                    Seluruh usulan mandiri yang dikirim KPM langsung masuk ke Google Sheets & foto tersimpan ke Drive saat rekap dibuka.
                  </p>
                </div>
              </div>
            </div>

            {error && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-950 space-y-3">
                <p className="font-semibold">{error}</p>

                {unauthorizedDomain && (
                  <div className="bg-white/80 border border-red-200 rounded-lg p-3 space-y-2.5 text-xs text-slate-800">
                    <p className="leading-relaxed">
                      Jika Anda membuka aplikasi dari URL hasil deploy atau domain baru, tambahkan domain berikut ke daftar <strong>Authorized domains</strong> di Firebase Authentication:
                    </p>
                    <div className="flex items-center justify-between gap-2 bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <span className="font-mono text-[11px] text-slate-900 truncate">
                        {unauthorizedDomain}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyDomain}
                        className="px-2 py-1 rounded bg-white border border-slate-300 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0"
                      >
                        {copiedDomain ? (
                          <Check className="w-3 h-3 text-[#0D6E52]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedDomain ? 'Disalin' : 'Salin'}</span>
                      </button>
                    </div>
                    <a
                      href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#0D6E52] hover:underline"
                    >
                      <span>Buka Pengaturan Authorized Domains Firebase</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={onLogin}
                disabled={isLoggingIn}
                className="gsi-material-button w-full"
              >
                <div className="gsi-material-button-state" />
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isLoggingIn ? 'Menghubungkan...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              <p className="text-[11px] text-slate-500 flex items-center gap-1.5 justify-center">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#0D6E52] shrink-0" />
                <span>KPM umum tidak perlu masuk ke halaman ini</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
