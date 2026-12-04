import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, isSuperAdminUser, type GoogleUserSummary } from './googleAuth';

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

export type AccessRequestStatus = 'pending' | 'approved' | 'rejected';

export interface AccessRequestRecord {
  uid: string;
  email: string;
  emailLower: string;
  displayName: string;
  photoURL: string;
  status: AccessRequestStatus;
  note: string;
  reviewedBy: string;
  requestedAt: Date | null;
  updatedAt: Date | null;
}

const UID_REGEX = /^[a-zA-Z0-9_-]+$/;

function toDateOrNull(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate();
  }
  return null;
}

function parseAccessRequest(data: Record<string, unknown>, fallbackUid: string): AccessRequestRecord {
  const rawStatus = String(data.status ?? 'pending');
  const status: AccessRequestStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
  return {
    uid: String(data.uid ?? fallbackUid),
    email: String(data.email ?? ''),
    emailLower: String(data.emailLower ?? '').toLowerCase(),
    displayName: String(data.displayName ?? ''),
    photoURL: String(data.photoURL ?? ''),
    status,
    note: String(data.note ?? ''),
    reviewedBy: String(data.reviewedBy ?? ''),
    requestedAt: toDateOrNull(data.requestedAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

export function subscribeApplicantAccess(
  user: GoogleUserSummary,
  onStatusUpdate: (status: AccessRequestStatus, record: AccessRequestRecord | null) => void,
  onError?: (message: string) => void
): () => void {
  if (isSuperAdminUser(user.email, user.emailVerified)) {
    onStatusUpdate('approved', null);
    return () => {};
  }

  if (!user.emailVerified || !user.email) {
    onStatusUpdate('rejected', null);
    onError?.('บัญชี Google นี้ยังไม่ได้ยืนยันอีเมล');
    return () => {};
  }

  if (!UID_REGEX.test(user.uid) || user.uid.length > 128) {
    onStatusUpdate('rejected', null);
    onError?.('รหัสผู้ใช้ไม่ถูกต้อง');
    return () => {};
  }

  const docPath = `accessRequests/${user.uid}`;
  const docRef = doc(db, 'accessRequests', user.uid);
  let hasSubmittedCreate = false;
  let unsubscribed = false;

  const unsubscribe = onSnapshot(
    docRef,
    (snapshot) => {
      if (unsubscribed) return;
      if (!snapshot.exists()) {
        onStatusUpdate('pending', null);
        if (!hasSubmittedCreate) {
          hasSubmittedCreate = true;
          const tokenEmail = auth.currentUser?.email || user.email;
          const cleanEmail = tokenEmail.slice(0, 254);
          const cleanName = (user.displayName || cleanEmail || 'ผู้ใช้งาน').trim().slice(0, 120);
          const cleanPhoto = (user.photoURL || '').trim().slice(0, 500);

          setDoc(docRef, {
            uid: user.uid,
            email: cleanEmail,
            emailLower: cleanEmail.toLowerCase(),
            displayName: cleanName || 'ผู้ใช้งาน',
            photoURL: cleanPhoto,
            status: 'pending',
            note: '',
            reviewedBy: '',
            requestedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((err) => {
            hasSubmittedCreate = false;
            onError?.('ไม่สามารถส่งคำขออนุมัติสิทธิ์ไปยังระบบได้ กรุณาลองใหม่อีกครั้ง');
            try {
              handleFirestoreError(err, OperationType.CREATE, docPath);
            } catch {
              // Error already logged cleanly by handleFirestoreError and surfaced via onError
            }
          });
        }
        return;
      }

      const record = parseAccessRequest(snapshot.data() as Record<string, unknown>, user.uid);
      onStatusUpdate(record.status, record);
    },
    (error) => {
      onError?.('ไม่สามารถตรวจสอบสถานะการอนุมัติสิทธิ์ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
      try {
        handleFirestoreError(error, OperationType.GET, docPath);
      } catch {
        // Error already logged cleanly by handleFirestoreError and surfaced via onError
      }
    }
  );

  return () => {
    unsubscribed = true;
    unsubscribe();
  };
}

export function subscribeAllAccessRequests(
  onList: (items: AccessRequestRecord[]) => void,
  onError?: (message: string) => void
): () => void {
  const collectionPath = 'accessRequests';
  const q = query(collection(db, collectionPath), orderBy('requestedAt', 'desc'));

  return onSnapshot(
    q,
    (snapshot) => {
      const records = snapshot.docs.map((d) =>
        parseAccessRequest(d.data() as Record<string, unknown>, d.id)
      );
      onList(records);
    },
    (error) => {
      onError?.('ไม่สามารถโหลดรายชื่อผู้สมัครได้ในขณะนี้');
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch {
        // Error already logged cleanly by handleFirestoreError and surfaced via onError
      }
    }
  );
}

export async function reviewAccessRequest(params: {
  targetUid: string;
  status: AccessRequestStatus;
  note?: string;
  reviewerEmail: string;
}): Promise<void> {
  const cleanUid = params.targetUid.trim();
  if (!UID_REGEX.test(cleanUid) || cleanUid.length > 128) {
    throw new Error('รหัสผู้สมัครไม่ถูกต้อง');
  }
  const docPath = `accessRequests/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'accessRequests', cleanUid), {
      status: params.status,
      note: (params.note ?? '').trim().slice(0, 300),
      reviewedBy: params.reviewerEmail.trim().slice(0, 254),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteAccessRequest(targetUid: string): Promise<void> {
  const cleanUid = targetUid.trim();
  if (!UID_REGEX.test(cleanUid) || cleanUid.length > 128) {
    throw new Error('รหัสผู้สมัครไม่ถูกต้อง');
  }
  const docPath = `accessRequests/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'accessRequests', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
