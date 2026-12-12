# Security Specification — MO GAMES Firestore Rules

## 1. Data Invariants
1. **Admin-Only Catalog Writes**: Only verified administrators (`isAdmin()`) with `request.auth.token.email_verified == true` may create, update, or delete documents in `/games/{gameId}` or `/admins/{userId}`.
2. **Visibility Isolation**: Public visitors (unauthenticated or non-admin) may only read/list `/games/{gameId}` documents whose `status == 'published'`. Hidden games (`status == 'hidden'`) are readable only by admins.
3. **Strict Schema & Bounds**: Every game document must satisfy exact key allowlisting (`hasAll` + `hasOnly`), string `.size()` limits matching `firebase-blueprint.json`, valid category enums, and `request.time` server timestamps (`createdAt` immutable on update).
4. **No Self-Promoted Admins**: Regular users cannot write to `/admins/{userId}` to elevate privileges.
5. **Path ID Hardening**: All document IDs (`gameId`, `userId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Game Create**: Anonymous client attempts `setDoc(doc(db, 'games', 'g1'), validGamePayload)` -> DENIED.
2. **Non-Admin Signed-In Game Create**: Regular signed-in user (non-admin email, not in `/admins`) creates a game -> DENIED.
3. **Unverified Admin Email Spoof**: Signed-in user with `email_verified: false` attempts write -> DENIED.
4. **Hidden Game Read by Visitor**: Unauthenticated visitor attempts `getDoc(doc(db, 'games', 'hidden_game'))` where `status == 'hidden'` -> DENIED.
5. **Unfiltered List Query by Visitor**: Visitor attempts `getDocs(collection(db, 'games'))` without `where('status', '==', 'published')` -> DENIED.
6. **Shadow Field Injection**: Admin attempts create with extra ghost field `isFeaturedSuper: true` -> DENIED (`hasOnly` check).
7. **Value Poisoning (Oversized Title)**: Admin sends `title` of 500 characters (`> 120`) -> DENIED.
8. **Invalid Category Enum**: Admin sends `category: 'gambling'` -> DENIED.
9. **Owner UID Spoofing**: Admin sets `ownerUid` to another UID instead of `request.auth.uid` -> DENIED.
10. **Immortal Field Tampering**: Admin attempts update changing `createdAt` or `ownerUid` -> DENIED.
11. **Client-Forged Timestamp**: Admin sends a backdated timestamp instead of `request.time` -> DENIED.
12. **Self-Admin Escalation**: Non-admin user attempts `setDoc(doc(db, 'admins', uid), { email, role: 'admin', createdAt: serverTimestamp() })` -> DENIED.
