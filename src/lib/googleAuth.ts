import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.send'];

export const SUPERADMIN_EMAIL = 'thannat2025@gmail.com';

export const UNAUTHORIZED_EMAIL_MESSAGE =
  'ขออภัย บัญชีอีเมลนี้ไม่ได้รับอนุญาตให้เข้าใช้งานระบบ';

export function isSuperAdminUser(
  email: string | null | undefined,
  emailVerified?: boolean | null
): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  if (!normalized || emailVerified !== true) return false;
  return normalized === SUPERADMIN_EMAIL.toLowerCase();
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || defaultFirebaseConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || defaultFirebaseConfig.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || defaultFirebaseConfig.projectId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || defaultFirebaseConfig.appId,
  storageBucket: defaultFirebaseConfig.storageBucket,
  messagingSenderId: defaultFirebaseConfig.messagingSenderId,
};

export const FIREBASE_RUNTIME_CONFIG = {
  projectId: firebaseConfig.projectId,
  databaseId: defaultFirebaseConfig.firestoreDatabaseId,
  apiKey: firebaseConfig.apiKey,
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance() {
  const databaseId = defaultFirebaseConfig.firestoreDatabaseId;
  try {
    return initializeFirestore(
      app,
      typeof window !== 'undefined'
        ? {
            experimentalForceLongPolling: true,
            ignoreUndefinedProperties: true,
          }
        : {
            ignoreUndefinedProperties: true,
          },
      databaseId
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

function createAuthInstance() {
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const db = createFirestoreInstance();
export const auth = createAuthInstance();
auth.languageCode = 'th';

async function verifyFirestoreRestReachable(): Promise<boolean> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_RUNTIME_CONFIG.projectId
    )}/databases/${encodeURIComponent(
      FIREBASE_RUNTIME_CONFIG.databaseId
    )}/documents/test/connection?key=${encodeURIComponent(FIREBASE_RUNTIME_CONFIG.apiKey)}`;
    const resp = await fetch(url, { method: 'GET' });
    if (resp.status === 200 || resp.status === 403) {
      return true;
    }
    if (resp.status === 404) {
      const bodyText = await resp.text().catch(() => '');
      return !bodyText.includes('Database') || bodyText.includes('Document');
    }
    return false;
  } catch {
    return false;
  }
}

async function testConnection() {
  const attempt = () => getDocFromServer(doc(db, 'test', 'connection'));
  try {
    await attempt();
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      try {
        await attempt();
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message.includes('the client is offline')) {
          const restReachable = await verifyFirestoreRestReachable();
          if (!restReachable) {
            console.error('Please check your Firebase configuration.');
          }
        }
      }
    }
  }
}
void testConnection();

// Standard Firebase Google Sign-In provider (no restricted Workspace scopes on initial login)
const loginProvider = new GoogleAuthProvider();
loginProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated Gmail provider requested only when user explicitly authorizes Gmail sending
const gmailProvider = new GoogleAuthProvider();
for (const scope of GMAIL_SCOPES) {
  gmailProvider.addScope(scope);
}
gmailProvider.setCustomParameters({ prompt: 'select_account' });

// Keep Gmail OAuth access token strictly in memory (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

export interface GoogleUserSummary {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL: string | null;
}

export function toGoogleUserSummary(user: User): GoogleUserSummary {
  return {
    uid: user.uid,
    email: user.email || '',
    emailVerified: user.emailVerified,
    displayName: user.displayName || user.email || 'ผู้ใช้งาน Google',
    photoURL: user.photoURL,
  };
}

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'คุณปิดหน้าต่างลงชื่อเข้าใช้ก่อนเสร็จสมบูรณ์ กรุณากดลองใหม่อีกครั้ง';
    case 'auth/cancelled-popup-request':
      return 'มีคำขอลงชื่อเข้าใช้ซ้อนกัน กรุณารอสักครู่แล้วกดปุ่มเข้าสู่ระบบอีกครั้ง';
    case 'auth/popup-blocked':
      return 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัป (Pop-ups) สำหรับเว็บไซต์นี้ หรือเปิดแอปในแท็บใหม่แล้วลองอีกครั้ง';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `โดเมน ${host ? `(${host}) ` : ''}ยังไม่ได้รับอนุญาตใน Firebase Authentication (${code}) กรุณาเพิ่มโดเมนนี้ใน Firebase Console > Authentication > Settings > Authorized domains`;
    }
    case 'auth/operation-not-allowed':
      return 'ระบบยังไม่ได้เปิดใช้งาน Google Sign-In ใน Firebase Authentication (auth/operation-not-allowed)';
    case 'auth/network-request-failed':
      return 'ไม่สามารถเชื่อมต่อเครือข่ายหรือเซิร์ฟเวอร์ Google ได้ กรุณาตรวจสอบอินเทอร์เน็ตหรือส่วนขยายบล็อกโฆษณาแล้วลองใหม่';
    case 'auth/account-exists-with-different-credential':
      return 'อีเมลนี้ผูกอยู่กับวิธีเข้าสู่ระบบอื่นแล้ว กรุณาใช้วิธีเดิมในการเข้าสู่ระบบ';
    case 'auth/user-disabled':
      return 'บัญชีผู้ใช้นี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ';
    case 'auth/internal-error':
      return 'ไม่สามารถเปิดหน้าต่างเข้าสู่ระบบ Google ได้ (auth/internal-error) กรุณาลองอนุญาตคุกกี้บุคคลที่สามหรือเปิดแอปในแท็บใหม่แล้วลองอีกครั้ง';
    default: {
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      if (rawMsg) {
        return code ? `${rawMsg} (${code})` : rawMsg;
      }
      return 'ไม่สามารถเชื่อมต่อบัญชี Google ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง';
    }
  }
}

export function initAuth(
  onAuthSuccess?: (user: GoogleUserSummary, hasGmailToken: boolean) => void,
  onAuthSignedOut?: () => void,
  onAuthInitError?: (message: string) => void
): () => void {
  return onAuthStateChanged(
    auth,
    (user) => {
      if (user) {
        onAuthSuccess?.(toGoogleUserSummary(user), Boolean(cachedAccessToken));
      } else {
        cachedAccessToken = null;
        onAuthSignedOut?.();
      }
    },
    (error) => {
      onAuthInitError?.(formatFirebaseAuthError(error));
    }
  );
}

export async function googleSignIn(): Promise<{
  user: GoogleUserSummary;
}> {
  const result = await signInWithPopup(auth, loginProvider);
  return {
    user: toGoogleUserSummary(result.user),
  };
}

export async function authorizeGmailSend(): Promise<{
  user: GoogleUserSummary;
  accessToken: string;
}> {
  const result = await signInWithPopup(auth, gmailProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken ?? null;
  if (!cachedAccessToken) {
    throw new Error('ไม่ได้รับสิทธิ์ส่ง Gmail จาก Google กรุณากดอนุญาตสิทธิ์ส่งอีเมลอีกครั้ง');
  }
  return {
    user: toGoogleUserSummary(result.user),
    accessToken: cachedAccessToken,
  };
}

export async function googleSignOut(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

function encodeUtf8Base64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeSubject(subject: string): string {
  const bytes = new TextEncoder().encode(subject);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

export async function sendGmailDiaryReport(params: {
  to: string;
  subject: string;
  bodyText: string;
}): Promise<{ id: string }> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('TOKEN_MISSING');
  }

  const cleanTo = params.to.trim();
  if (!cleanTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
    throw new Error('กรุณาระบุอีเมลผู้รับให้ถูกต้อง');
  }

  const mimeLines = [
    `To: ${cleanTo}`,
    `Subject: ${encodeMimeSubject(params.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    (() => {
      const bytes = new TextEncoder().encode(params.bodyText);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary);
    })(),
  ].join('\r\n');

  const raw = encodeUtf8Base64Url(mimeLines);

  const response = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }
  );

  if (response.status === 401 || response.status === 403) {
    cachedAccessToken = null;
    throw new Error('TOKEN_EXPIRED');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(errText || 'ส่งอีเมลผ่าน Gmail ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
  }

  return (await response.json()) as { id: string };
}
