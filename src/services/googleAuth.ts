import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import appletConfig from '../../firebase-applet-config.json';

export const SHEETS_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

export interface GoogleSessionUser {
  uid: string;
  email: string;
  displayName: string;
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}

interface TokenClientError {
  type?: string;
  message?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
            error_callback?: (error: TokenClientError) => void;
          }) => GisTokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

function getCustomGoogleClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';
}

export const isUsingCustomGisAuth = (): boolean => Boolean(getCustomGoogleClientId());

// Lazy-initialize Firebase Auth ONLY when no custom VITE_GOOGLE_CLIENT_ID is provided.
// No Firestore or Firebase database is initialized or accessed anywhere in this app.
let authInstance: ReturnType<typeof getAuth> | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;
let isSigningIn = false;

function ensureAuthBroker() {
  if (!authInstance) {
    const app = initializeApp(appletConfig);
    authInstance = getAuth(app);
  }
  if (!googleProviderInstance) {
    googleProviderInstance = new GoogleAuthProvider();
    for (const scope of SHEETS_SCOPES) {
      googleProviderInstance.addScope(scope);
    }
    googleProviderInstance.setCustomParameters({
      prompt: 'select_account',
    });
  }
  return { auth: authInstance, provider: googleProviderInstance };
}

function mapFirebaseUser(user: User): GoogleSessionUser {
  return {
    uid: user.uid,
    email: user.email || 'Akses Google Sheets Aktif',
    displayName: user.displayName || user.email || 'Pengelola Google Sheets',
  };
}

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
let cachedSessionUser: GoogleSessionUser | null = null;

function loadGisScript(timeoutMs = 10_000): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    let existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );

    if (!existing) {
      existing = document.createElement('script');
      existing.src = GIS_SCRIPT_SRC;
      existing.async = true;
      existing.defer = true;
      document.head.appendChild(existing);
    }

    const interval = window.setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        window.clearInterval(interval);
        resolve();
      } else if (Date.now() - startTime > timeoutMs) {
        window.clearInterval(interval);
        reject(
          new Error(
            'Gagal memuat layanan otorisasi Google (accounts.google.com). Pastikan koneksi internet aktif dan tidak diblokir ekstensi browser.'
          )
        );
      }
    }, 100);

    existing.addEventListener(
      'error',
      () => {
        window.clearInterval(interval);
        reject(
          new Error(
            'Skrip Google Identity Services gagal dimuat. Periksa koneksi internet atau pemblokir iklan Anda.'
          )
        );
      },
      { once: true }
    );
  });
}

export const getAccessToken = (): string | null => {
  if (!cachedAccessToken) return null;
  if (cachedTokenExpiresAt > 0 && Date.now() >= cachedTokenExpiresAt) {
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
    return null;
  }
  return cachedAccessToken;
};

export const getSessionUser = (): GoogleSessionUser | null => {
  if (!getAccessToken()) return null;
  return cachedSessionUser;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  cachedSessionUser = null;
};

export const initGoogleAuth = (
  onAuthSuccess?: (user: GoogleSessionUser, token: string) => void,
  onAuthFailure?: () => void
): (() => void) => {
  if (isUsingCustomGisAuth()) {
    const token = getAccessToken();
    const user = getSessionUser();
    if (token && user) {
      onAuthSuccess?.(user, token);
    } else {
      onAuthFailure?.();
    }
    return () => {};
  }

  const { auth } = ensureAuthBroker();
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      const token = getAccessToken();
      if (token) {
        const mapped = mapFirebaseUser(user);
        cachedSessionUser = mapped;
        onAuthSuccess?.(mapped, token);
      } else if (!isSigningIn) {
        clearAccessToken();
        onAuthFailure?.();
      }
    } else {
      clearAccessToken();
      onAuthFailure?.();
    }
  });
};

async function signInWithCustomGis(clientId: string): Promise<{
  user: GoogleSessionUser;
  accessToken: string;
}> {
  await loadGisScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Layanan otorisasi Google belum tersedia di browser ini.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;

    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: SHEETS_SCOPES.join(' '),
        callback: (response: TokenResponse) => {
          if (settled) return;

          if (response.error) {
            if (response.error === 'access_denied') {
              finishError(
                new Error(
                  'Izin akses Google Sheets ditolak. Klik tombol hubungkan kembali untuk menyetujui akses spreadsheet.'
                )
              );
              return;
            }
            const desc = response.error_description || response.error;
            finishError(new Error(`Gagal mendapatkan izin Google Sheets: ${desc}`));
            return;
          }

          if (!response.access_token) {
            finishError(
              new Error('Token akses Google Sheets tidak diterima. Silakan coba kembali.')
            );
            return;
          }

          const expiresInSec = Number(response.expires_in) || 3600;
          cachedAccessToken = response.access_token;
          cachedTokenExpiresAt = Date.now() + Math.max(60, expiresInSec - 60) * 1000;
          cachedSessionUser = {
            uid: 'google_sheets_user',
            email: 'Akses Google Sheets Aktif',
            displayName: 'Pengelola Google Sheets',
          };

          settled = true;
          resolve({
            user: cachedSessionUser,
            accessToken: cachedAccessToken,
          });
        },
        error_callback: (err: TokenClientError) => {
          if (err?.type === 'popup_closed') {
            finishError(new Error('Jendela otorisasi Google ditutup sebelum selesai.'));
          } else if (err?.type === 'popup_failed_to_open') {
            finishError(
              new Error(
                'Jendela pop-up Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.'
              )
            );
          } else {
            finishError(
              new Error(
                err?.message ||
                  `Gagal membuka otorisasi Google Sheets. Pastikan ${window.location.origin} sudah terdaftar di Authorized JavaScript origins Google Cloud Console.`
              )
            );
          }
        },
      });

      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      finishError(
        err instanceof Error
          ? err
          : new Error('Gagal memulai koneksi langsung ke Google Sheets.')
      );
    }
  });
}

export const signInWithGoogleSheets = async (): Promise<{
  user: GoogleSessionUser;
  accessToken: string;
}> => {
  const customClientId = getCustomGoogleClientId();
  if (customClientId) {
    return signInWithCustomGis(customClientId);
  }

  // Default AI Studio preview OAuth broker flow (strictly for obtaining Google Sheets token;
  // zero Firestore or Firebase database calls are made).
  const { auth, provider } = ensureAuthBroker();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Gagal mendapatkan izin akses Google Sheets dari akun Google. Silakan coba masuk kembali.'
      );
    }
    const mapped = mapFirebaseUser(result.user);
    cachedAccessToken = credential.accessToken;
    cachedTokenExpiresAt = Date.now() + 55 * 60 * 1000;
    cachedSessionUser = mapped;
    return { user: mapped, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const signOutGoogleSheets = async (): Promise<void> => {
  const tokenToRevoke = cachedAccessToken;
  clearAccessToken();

  if (isUsingCustomGisAuth()) {
    if (tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
      await new Promise<void>((resolve) => {
        try {
          window.google!.accounts!.oauth2!.revoke(tokenToRevoke, () => resolve());
          window.setTimeout(() => resolve(), 1500);
        } catch {
          resolve();
        }
      });
    }
    return;
  }

  if (authInstance) {
    await signOut(authInstance);
  }
};
