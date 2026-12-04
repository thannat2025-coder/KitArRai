import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/gmail.send',
];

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

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, defaultFirebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// Keep access token strictly in memory (never localStorage or sessionStorage)
let isSigningIn = false;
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

export function initAuth(
  onAuthSuccess?: (user: GoogleUserSummary, hasToken: boolean) => void,
  onAuthSignedOut?: () => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      if (!isSigningIn && !cachedAccessToken) {
        onAuthSuccess?.(toGoogleUserSummary(user), false);
      } else {
        onAuthSuccess?.(toGoogleUserSummary(user), Boolean(cachedAccessToken));
      }
    } else {
      cachedAccessToken = null;
      onAuthSignedOut?.();
    }
  });
}

export async function googleSignIn(): Promise<{
  user: GoogleUserSummary;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    return {
      user: toGoogleUserSummary(result.user),
      accessToken: cachedAccessToken ?? '',
    };
  } finally {
    isSigningIn = false;
  }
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
