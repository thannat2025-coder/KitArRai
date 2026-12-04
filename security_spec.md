# Security Specification (`security_spec.md`)

## 1. Data Invariants

1. **Identity & Email Verification Invariant**:
   - Every write and admin-privileged check requires `request.auth != null && request.auth.token.email_verified == true`.
   - Bootstrapped Superadmin identity is strictly verified via `request.auth.token.email_verified == true && request.auth.token.email.lower() == 'thannat2025@gmail.com'` (or `/admins/$(request.auth.uid)`).
2. **AccessRequest Document Ownership & Creation Invariant (`/accessRequests/{userId}`)**:
   - Document ID `{userId}` must satisfy `isValidId(userId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) and equal `request.auth.uid`.
   - Applicants can only create a request with `status == 'pending'`, `reviewedBy == ''`, `note == ''`, `uid == request.auth.uid`, `email == request.auth.token.email`, `emailLower == request.auth.token.email.lower()`, `requestedAt == request.time`, and `updatedAt == request.time`.
3. **PII Isolation Invariant**:
   - `accessRequests` contains PII (`email`, `emailLower`, `displayName`, `photoURL`).
   - Non-admin users can ONLY `get` their own document (`/accessRequests/$(request.auth.uid)`) and can NEVER `list` the collection.
   - Only `isSuperAdmin()` can `list` all requests (and `get` any request).
4. **Approval State & Immutability Invariant**:
   - Applicants can NEVER `update` or `delete` their `/accessRequests/{userId}` document (preventing self-approval or resetting a `'rejected'` decision back to `'pending'`).
   - Only `isSuperAdmin()` can `update` `/accessRequests/{userId}`, limited strictly to `['status', 'note', 'reviewedBy', 'updatedAt']`, while `uid`, `email`, `emailLower`, `displayName`, `photoURL`, and `requestedAt` remain immutable.
5. **Admin Collection Protection (`/admins/{adminId}`)**:
   - Read restricted to `isOwner(adminId) || isSuperAdmin()`. All client writes (`create`, `update`, `delete`) are forbidden (`if false`).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Approval on Create**: Applicant creates `/accessRequests/{myUid}` with `status: "approved"`. -> MUST BE DENIED.
2. **Identity Spoofing on Create**: Applicant creates `/accessRequests/{victimUid}` with `uid: victimUid`. -> MUST BE DENIED.
3. **Email Spoofing in Payload**: Applicant creates `/accessRequests/{myUid}` with `email: "other@gmail.com"` while authenticated as `"attacker@gmail.com"`. -> MUST BE DENIED.
4. **Unverified Admin Email Spoof**: User with `email: "thannat2025@gmail.com"` and `email_verified: false` attempts to `list` `/accessRequests` or `update` a status to `"approved"`. -> MUST BE DENIED.
5. **Self-Approval on Update**: Applicant with existing `status: "pending"` updates `/accessRequests/{myUid}` to `status: "approved"`. -> MUST BE DENIED.
6. **Rejected User Reset**: Applicant with `status: "rejected"` attempts to update `/accessRequests/{myUid}` back to `status: "pending"` or delete and recreate it. -> MUST BE DENIED (`delete` denied, `update` denied).
7. **Shadow Field Injection ("Ghost Field")**: Applicant creates `/accessRequests/{myUid}` including extra field `isAdmin: true` or `role: "superadmin"`. -> MUST BE DENIED via `hasOnly()`.
8. **Timestamp Forgery**: Applicant creates `/accessRequests/{myUid}` with backdated `requestedAt` instead of `request.time`. -> MUST BE DENIED.
9. **PII Cross-User Read**: Non-admin user attempts `get` on `/accessRequests/{otherUid}` to scrape another user's email. -> MUST BE DENIED.
10. **PII Blanket Collection Scrape (`list`)**: Non-admin user attempts `list` on `/accessRequests`. -> MUST BE DENIED.
11. **Resource Exhaustion / Value Poisoning**: Applicant submits a 10KB `displayName` (>120 chars) or 2KB document ID. -> MUST BE DENIED via `.size()` and `isValidId()`.
12. **Admin Escalation Write**: Any authenticated user attempts to create `/admins/{myUid}` with `role: "superadmin"`. -> MUST BE DENIED.

## 3. Verification Test Suite Outline (`firestore.rules.test.ts` spec)

```ts
// Reference verification assertions against @firebase/rules-unit-testing:
// - All 12 Dirty Dozen payloads MUST reject with PERMISSION_DENIED.
// - Verified applicant creating own /accessRequests/{uid} with status: 'pending' MUST SUCCEED.
// - Verified applicant reading own /accessRequests/{uid} MUST SUCCEED.
// - Verified Superadmin (thannat2025@gmail.com, email_verified: true) listing /accessRequests
//   and updating ['status', 'note', 'reviewedBy', 'updatedAt'] with updatedAt == request.time MUST SUCCEED.
```
