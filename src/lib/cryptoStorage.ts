import type {
  ConsentSettings,
  LocalPrivacyStats,
  SafetyLevel,
  StoredReflectionEntry,
} from '../types/cbt';
import { clearModerateTrend } from './safetyGate';

const DB_NAME = 'jaisai_keystore_db';
const STORE_NAME = 'keys';
const KEY_ID = 'local_aes_gcm_key';
const HISTORY_STORAGE_KEY = 'jaisai_encrypted_history_v1';
const CONSENT_STORAGE_KEY = 'jaisai_consent_v1';
const STATS_STORAGE_KEY = 'jaisai_privacy_stats_v1';

const DEFAULT_STATS: LocalPrivacyStats = {
  totalSessions: 0,
  safetyCounts: { 0: 0, 1: 0, 2: 0, 3: 0 },
  moderateTimestamps: [],
  hotlineTapCount: 0,
  editCount: 0,
};

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateCryptoKey(): Promise<CryptoKey> {
  const db = await openKeyDb();
  const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(KEY_ID);
    req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
    req.onerror = () => reject(req.error);
  });

  if (existing) {
    db.close();
    return existing;
  }

  const newKey = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable device key
    ['encrypt', 'decrypt']
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(newKey, KEY_ID);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });

  db.close();
  return newKey;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function encryptJson(payload: unknown): Promise<string> {
  const key = await getOrCreateCryptoKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return JSON.stringify({
    v: 1,
    alg: 'AES-GCM-256',
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(cipher)),
  });
}

async function decryptJson<T>(cipherBundle: string): Promise<T | null> {
  try {
    const parsed = JSON.parse(cipherBundle) as { iv: string; data: string };
    const key = await getOrCreateCryptoKey();
    const iv = fromBase64(parsed.iv);
    const data = fromBase64(parsed.data);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      key,
      data.buffer as ArrayBuffer
    );
    const text = new TextDecoder().decode(plainBuffer);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function loadEncryptedHistory(): Promise<StoredReflectionEntry[]> {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const decrypted = await decryptJson<StoredReflectionEntry[]>(raw);
    return Array.isArray(decrypted) ? decrypted : [];
  } catch {
    return [];
  }
}

export async function saveReflectionEntry(
  entry: StoredReflectionEntry
): Promise<StoredReflectionEntry[]> {
  const current = await loadEncryptedHistory();
  const next = [entry, ...current.filter((item) => item.id !== entry.id)].slice(0, 50);
  const encrypted = await encryptJson(next);
  localStorage.setItem(HISTORY_STORAGE_KEY, encrypted);
  return next;
}

export async function deleteReflectionEntry(id: string): Promise<StoredReflectionEntry[]> {
  const current = await loadEncryptedHistory();
  const next = current.filter((item) => item.id !== id);
  const encrypted = await encryptJson(next);
  localStorage.setItem(HISTORY_STORAGE_KEY, encrypted);
  return next;
}

export function loadConsentSettings(): ConsentSettings | null {
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ConsentSettings;
  } catch {
    return null;
  }
}

export function saveConsentSettings(settings: ConsentSettings): void {
  localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(settings));
}

export function loadLocalPrivacyStats(): LocalPrivacyStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS, safetyCounts: { ...DEFAULT_STATS.safetyCounts } };
    return JSON.parse(raw) as LocalPrivacyStats;
  } catch {
    return { ...DEFAULT_STATS, safetyCounts: { ...DEFAULT_STATS.safetyCounts } };
  }
}

export function recordLocalPrivacyEvent(event: {
  safetyLevel?: SafetyLevel;
  hotlineTap?: boolean;
  edited?: boolean;
}): LocalPrivacyStats {
  const current = loadLocalPrivacyStats();
  if (typeof event.safetyLevel === 'number') {
    current.totalSessions += 1;
    current.safetyCounts[event.safetyLevel] = (current.safetyCounts[event.safetyLevel] ?? 0) + 1;
    if (event.safetyLevel === 2) {
      current.moderateTimestamps.push(Date.now());
    }
  }
  if (event.hotlineTap) {
    current.hotlineTapCount += 1;
  }
  if (event.edited) {
    current.editCount += 1;
  }
  localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(current));
  return current;
}

export async function wipeAllLocalData(): Promise<void> {
  localStorage.removeItem(HISTORY_STORAGE_KEY);
  localStorage.removeItem(CONSENT_STORAGE_KEY);
  localStorage.removeItem(STATS_STORAGE_KEY);
  localStorage.removeItem('kitarrai_seen_safe_cards_v1');
  clearModerateTrend();

  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

export function getLocalStorageInspection(): {
  hasEncryptedHistory: boolean;
  encryptedByteSize: number;
  hasConsent: boolean;
} {
  const hist = localStorage.getItem(HISTORY_STORAGE_KEY);
  const consent = localStorage.getItem(CONSENT_STORAGE_KEY);
  return {
    hasEncryptedHistory: Boolean(hist),
    encryptedByteSize: hist ? new Blob([hist]).size : 0,
    hasConsent: Boolean(consent),
  };
}
