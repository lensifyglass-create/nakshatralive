# NakshatraLive Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Identity Isolation (`users/{userId}`)**:
   - Every profile document is keyed strictly by `request.auth.uid`.
   - No user can `get`, `list`, `create`, `update`, or `delete` another user's `users/{userId}` document (preventing PII leaks of `email`, `dob`, `birthTime`, and `birthPlace`).
   - On `create`, `incoming().userId == request.auth.uid`, `createdAt == request.time`, and `updatedAt == request.time`.
   - On `update`, `userId` and `createdAt` are immutable, `updatedAt == request.time`, and only explicit allowed keys may change (`affectedKeys().hasOnly(...)`).
   - All string fields enforce strict `.size()` bounds; numeric coordinates/pada enforce realistic range bounds; `subscription.paymentMethod` is strictly constrained to `['payu_upi', 'payu_card', 'payu_nb', 'payu', 'upi']`.

2. **Progress Ownership & Relational Consistency (`progress/{progressId}`)**:
   - Every daily progress document must belong to an authenticated user whose `users/{uid}` profile exists (`exists(/databases/$(database)/documents/users/$(incoming().userId))` on create).
   - `incoming().userId == request.auth.uid` on create and update.
   - `list` queries MUST enforce `resource.data.userId == request.auth.uid` at the rule level (never delegated to client).
   - `completedBeads` array is bounded to `size() <= 108` and first element type/range checked (`int`, `1..108`).
   - `beadNumber` is integer `1..108`; `streak` is integer `0..10000`.
   - `createdAt` is immutable on update and equals `request.time` on create; `updatedAt == request.time`.

3. **Path Variable Hardening & Default Deny**:
   - Global safety net `match /{document=**} { allow read, write: if false; }` comes first.
   - Single-document operations validate `isValidId(userId)` / `isValidId(progressId)` / `isValidId(articleId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

4. **Curated Weekly Articles (`/ideology_articles/{articleId}`)**:
   - Authenticated users may `get` single docs or `list` bounded by `existing().weekNumber >= 1 && existing().weekNumber <= 52`.
   - Create/update/delete restricted strictly to `isAdmin()` requiring `request.auth.token.email_verified == true` and schema validation (`isValidIdeologyArticle`), immutable `createdAt`, and server `request.time` timestamps.

5. **Per-User Saved & Liked Articles (`/users/{userId}/ideology_saved/{articleId}`)**:
   - Enforces Master Gate (`isOwner(userId)` + `exists(/users/$(userId))`), strict `userId == request.auth.uid`, `articleId == articleId`, bounded string sizes, immutable `createdAt`, and `affectedKeys().hasOnly(...)` on updates.

6. **PayU-Verified PDF Entitlements (`/users/{userId}/entitlements/{entitlementId}`)**:
   - Strictly isolated per owner (`isOwner(userId)` + parent `exists(/users/$(userId))` + `allow list: if false`).
   - Enforces strict schema validation (`isValidUserEntitlement`), bounded string lengths, `paidAmountInr >= 0 && <= 10000`, `oneTimeDownloadsUsed >= 0 && <= 1000`, `paymentStatus in ['SUCCESS', 'NONE', 'FAILED']`, immutable `userId` and `createdAt`, and server-only `saltProof` HMAC verified with `PAYU_MERCHANT_SALT` before any PDF is generated.

---

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Profile Read**: Unauthenticated client requests `get(/users/userA)`. Expected: `PERMISSION_DENIED`.
2. **Cross-User Profile PII Read**: Authenticated `userB` requests `get(/users/userA)` containing `email` and birth PII. Expected: `PERMISSION_DENIED`.
3. **Blanket User List Scrape**: Authenticated `userB` queries `collection('users')` with `list`. Expected: `PERMISSION_DENIED`.
4. **Shadow / Ghost Privilege Field on User Create**: `userA` creates `/users/userA` with extra field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
5. **Identity Spoofing on User Create**: `userB` creates `/users/userB` with payload `userId: "userA"`. Expected: `PERMISSION_DENIED`.
6. **Client-Forged Timestamp on User Create**: `userA` creates `/users/userA` with `createdAt: Timestamp(2020-01-01)`. Expected: `PERMISSION_DENIED`.
7. **Immutable `createdAt` Mutation on User Update**: `userA` updates `/users/userA` modifying `createdAt`. Expected: `PERMISSION_DENIED`.
8. **Type / Size Poisoning on User Update**: `userA` updates `/users/userA` setting `name` to a 5,000-character string or `pada: 99`. Expected: `PERMISSION_DENIED`.
9. **ID Poisoning Path Injection**: `userA` attempts write to `/users/userA_overflow_...` (> 128 chars or invalid chars). Expected: `PERMISSION_DENIED`.
10. **Unscoped Progress List Scrape**: Authenticated `userB` runs `getDocs(collection(db, 'progress'))` without `where('userId', '==', 'userB')`. Expected: `PERMISSION_DENIED`.
11. **Orphaned / Cross-Owner Progress Write**: `userB` creates `/progress/userA_2026-12-12` with `userId: "userA"` (or without owning profile). Expected: `PERMISSION_DENIED`.
12. **Unbounded Array / Invalid Bead Poisoning on Progress**: `userA` creates `/progress/userA_2026-12-12` with `completedBeads: ["hack"]` or `beadNumber: 999`. Expected: `PERMISSION_DENIED`.
