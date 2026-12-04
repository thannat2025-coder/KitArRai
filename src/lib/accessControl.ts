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
import {
  auth,
  db,
  FIREBASE_RUNTIME_CONFIG,
  isSuperAdminUser,
  type GoogleUserSummary,
} from './googleAuth';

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

function isOfflineTransportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('Failed to get document')
  );
}

async function syncApplicantViaRest(
  user: GoogleUserSummary
): Promise<{ status: AccessRequestStatus; record: AccessRequestRecord | null }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('UNAUTHENTICATED');
  }
  const idToken = await currentUser.getIdToken();
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_RUNTIME_CONFIG.projectId
  )}/databases/${encodeURIComponent(
    FIREBASE_RUNTIME_CONFIG.databaseId
  )}/documents/accessRequests/${encodeURIComponent(user.uid)}?key=${encodeURIComponent(
    FIREBASE_RUNTIME_CONFIG.apiKey
  )}`;

  const parseRestDoc = (json: Record<string, unknown>): AccessRequestRecord => {
    const fields = (json.fields as Record<string, { stringValue?: string; timestampValue?: string }>) || {};
    const rawStatus = fields.status?.stringValue ?? 'pending';
    const status: AccessRequestStatus =
      rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
    return {
      uid: fields.uid?.stringValue ?? user.uid,
      email: fields.email?.stringValue ?? user.email,
      emailLower: (fields.emailLower?.stringValue ?? user.email).toLowerCase(),
      displayName: fields.displayName?.stringValue ?? user.displayName,
      photoURL: fields.photoURL?.stringValue ?? '',
      status,
      note: fields.note?.stringValue ?? '',
      reviewedBy: fields.reviewedBy?.stringValue ?? '',
      requestedAt: fields.requestedAt?.timestampValue ? new Date(fields.requestedAt.timestampValue) : null,
      updatedAt: fields.updatedAt?.timestampValue ? new Date(fields.updatedAt.timestampValue) : null,
    };
  };

  const getResp = await fetch(docUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (getResp.ok) {
    const docJson = (await getResp.json()) as Record<string, unknown>;
    const record = parseRestDoc(docJson);
    return { status: record.status, record };
  }

  if (getResp.status === 404) {
    const tokenEmail = currentUser.email || user.email;
    const cleanEmail = tokenEmail.slice(0, 254);
    const cleanName = (user.displayName || cleanEmail || 'ผู้ใช้งาน').trim().slice(0, 120) || 'ผู้ใช้งาน';
    const cleanPhoto = (user.photoURL || '').trim().slice(0, 500);

    // Use Firestore Commit with serverTimestamp transform so requestedAt == request.time rule passes
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_RUNTIME_CONFIG.projectId
    )}/databases/${encodeURIComponent(
      FIREBASE_RUNTIME_CONFIG.databaseId
    )}/documents:commit?key=${encodeURIComponent(FIREBASE_RUNTIME_CONFIG.apiKey)}`;
    const docName = `projects/${FIREBASE_RUNTIME_CONFIG.projectId}/databases/${FIREBASE_RUNTIME_CONFIG.databaseId}/documents/accessRequests/${user.uid}`;

    const commitResp = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            currentDocument: { exists: false },
            update: {
              name: docName,
              fields: {
                uid: { stringValue: user.uid },
                email: { stringValue: cleanEmail },
                emailLower: { stringValue: cleanEmail.toLowerCase() },
                displayName: { stringValue: cleanName },
                photoURL: { stringValue: cleanPhoto },
                status: { stringValue: 'pending' },
                note: { stringValue: '' },
                reviewedBy: { stringValue: '' },
              },
            },
            updateTransforms: [
              { fieldPath: 'requestedAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ],
      }),
    });

    if (!commitResp.ok && commitResp.status !== 409) {
      throw new Error(`REST_CREATE_FAILED_${commitResp.status}`);
    }
    return { status: 'pending', record: null };
  }

  throw new Error(`REST_GET_FAILED_${getResp.status}`);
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
  let restPollTimer: ReturnType<typeof setInterval> | null = null;

  const activateRestFallback = () => {
    if (unsubscribed || restPollTimer !== null) return;
    const pollOnce = () => {
      if (unsubscribed) return;
      syncApplicantViaRest(user)
        .then(({ status, record }) => {
          if (!unsubscribed) {
            onStatusUpdate(status, record);
          }
        })
        .catch(() => {
          if (!unsubscribed) {
            onError?.('ไม่สามารถตรวจสอบสถานะการอนุมัติสิทธิ์ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
          }
        });
    };
    pollOnce();
    restPollTimer = setInterval(pollOnce, 6000);
  };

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
            if (isOfflineTransportError(err)) {
              activateRestFallback();
              return;
            }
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
      if (isOfflineTransportError(error)) {
        activateRestFallback();
        return;
      }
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
    if (restPollTimer !== null) {
      clearInterval(restPollTimer);
      restPollTimer = null;
    }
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
