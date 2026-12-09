import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
];

export const app =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
// Strictly in-memory token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan izin akses Google Sheets & Drive.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearCachedAccessToken = (): void => {
  cachedAccessToken = null;
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export interface FormattedAuthError {
  code?: string;
  message: string;
  unauthorizedDomain?: string;
}

export function formatGoogleAuthError(err: unknown): FormattedAuthError {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : '';

  if (
    code === 'auth/unauthorized-domain' ||
    rawMessage.includes('auth/unauthorized-domain')
  ) {
    const host =
      typeof window !== 'undefined' ? window.location.hostname : '';
    return {
      code: 'auth/unauthorized-domain',
      unauthorizedDomain: host,
      message: host
        ? `Domain "${host}" belum diizinkan pada Firebase Authentication.`
        : 'Domain aplikasi saat ini belum diizinkan pada Firebase Authentication.',
    };
  }

  if (
    code === 'auth/popup-blocked' ||
    rawMessage.includes('auth/popup-blocked')
  ) {
    return {
      code: 'auth/popup-blocked',
      message:
        'Jendela pop-up login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba kembali.',
    };
  }

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return {
      code,
      message:
        'Jendela login Google ditutup sebelum selesai. Tekan kembali tombol "Sign in with Google".',
    };
  }

  if (
    rawMessage.includes('Missing or insufficient permissions') ||
    rawMessage.includes('permission-denied')
  ) {
    return {
      code: 'permission-denied',
      message:
        'Akses ditolak. Akun Google ini bukan admin yang terdaftar untuk mengelola Portal Admin.',
    };
  }

  return {
    code: code || undefined,
    message:
      rawMessage ||
      'Gagal masuk ke Portal Admin. Pastikan Anda menggunakan akun Google Admin yang terdaftar.',
  };
}

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
