# VASTRA Firebase Security Specification (Phase 0 TDD)

## Data Invariants
1. All collections default-deny unless explicitly matched.
2. Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) can write to `/users/{userId}/aiConsents/{consentId}` or `/users/{userId}/wardrobeItems/{itemId}`, and strictly when `request.auth.uid == userId`.
3. `ownerId` must match both the path `userId` and `request.auth.uid`, and cannot change on update.
4. `createdAt`, `detectedType`, `detectedColorName`, and `materialHint` are immutable after creation on `wardrobeItems`.
5. `aiConsents` records are append-and-delete only (`granted == true`, no updates).
6. All timestamps must equal `request.time` (no client-forged dates).
7. All document IDs must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` chars.
8. No raw base64 image blobs or shadow fields are permitted (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
9. Every `allow list` enforces `request.auth.uid == userId` / `resource.data.ownerId == request.auth.uid`.
10. `/admins/{adminId}` is strictly read-self/admin and write-denied from clients.

## Dirty Dozen Adversarial Payloads
1. **Cross-user wardrobe read**: User A reads `/users/userB/wardrobeItems/item1` -> `PERMISSION_DENIED`.
2. **Owner spoofing on create**: User A creates `/users/userA/wardrobeItems/item1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
3. **Unverified email write**: User with `email_verified: false` creates `aiConsents` or `wardrobeItems` -> `PERMISSION_DENIED`.
4. **Admin email spoofing**: User with `email: "ved760320@gmail.com"` and `email_verified: false` accesses `/admins/any` -> `PERMISSION_DENIED`.
5. **Shadow field injection on create**: Adding `isAdmin: true` or `imageBase64: "..."` to `wardrobeItems` -> `PERMISSION_DENIED`.
6. **Shadow field injection on update**: Updating `wardrobeItems` with `ownerId` or `detectedType` mutated -> `PERMISSION_DENIED`.
7. **ID poisoning**: Creating document with ID exceeding 128 chars or containing spaces/`$` -> `PERMISSION_DENIED`.
8. **Value poisoning**: Setting `colorHex` to `"not-a-color"` or `styleNotes` to a 500-char string -> `PERMISSION_DENIED`.
9. **Client-forged timestamp**: Creating `aiConsents` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Consent spoofing**: Creating `aiConsents` with `granted: false` or `purpose: "marketing"` -> `PERMISSION_DENIED`.
11. **Consent tampering**: Updating an existing `aiConsents` document -> `PERMISSION_DENIED`.
12. **Client admin escalation**: Creating/updating `/admins/{uid}` from client SDK -> `PERMISSION_DENIED`.
