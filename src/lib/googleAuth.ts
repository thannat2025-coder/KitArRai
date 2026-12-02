import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/gmail.send',
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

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
  displayName: string;
  photoURL: string | null;
}

export function toGoogleUserSummary(user: User): GoogleUserSummary {
  return {
    uid: user.uid,
    email: user.email || '',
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
        // User session restored from Firebase Auth, token requires interactive refresh if sending email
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
    if (!credential?.accessToken) {
      throw new Error('ไม่สามารถรับสิทธิ์เชื่อมต่อ Gmail ได้ กรุณาลองใหม่อีกครั้ง');
    }
    cachedAccessToken = credential.accessToken;
    return {
      user: toGoogleUserSummary(result.user),
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignOut(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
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
