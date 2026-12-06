# Security Specification & Red Team Test Plan

## 1. Data Invariants
1. **Identity Ownership (`/users/{userId}`):** Only the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may `get`, `create`, `update`, or `delete` their own `/users/{userId}` document. Listing `/users` is strictly forbidden (`allow list: if false`) to prevent PII scraping.
2. **PII Isolation (`/leaderboard/{userId}`):** Leaderboard documents never store email, phone, wallet, or redemption history. Reads/lists require authentication and evaluate `resource.data.score >= 0`. Mutations require owner identity (`request.auth.uid == userId`) and verified email.
3. **Immutable Fields & Server Timestamps:** `uid` and `createdAt` are immutable after document creation. `createdAt` must equal `request.time` on `create`, and `updatedAt` must equal `request.time` on both `create` and `update`.
4. **Strict Key & Type Enforcement:** Every write passes a standalone `isValidUserSave` or `isValidLeaderboardEntry` validator enforcing exact `hasAll`/`hasOnly` keys, `isValidId()` regex (`^[a-zA-Z0-9_\-]+$`, max 128 chars), strict string length limits, bounded integer/float ranges, and bounded array/map sizes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (`/users/victim_uid`):** Attacker `attacker_uid` attempts `create` or `update` with `uid: "victim_uid"`. Expected: `PERMISSION_DENIED`.
2. **Shadow / Ghost Field Injection (`/users/attacker_uid`):** Attacker sends valid `UserSave` plus `{ isAdmin: true }`. Expected: `PERMISSION_DENIED` (`hasOnly` check rejects extra keys).
3. **Unverified Email Bypass:** Authenticated user with `email_verified: false` attempts to write `/users/{uid}` or `/leaderboard/{uid}`. Expected: `PERMISSION_DENIED`.
4. **ID Poisoning (Resource Exhaustion):** Attacker targets `/users/` + `"a".repeat(300)` or `/leaderboard/bad$id!`. Expected: `PERMISSION_DENIED` (`isValidId` rejects > 128 chars or non-alphanumeric chars).
5. **PII Blanket Read / Scrape (`/users`):** Attacker runs `list` or `get` on `/users/victim_uid`. Expected: `PERMISSION_DENIED`.
6. **Unauthenticated Write (`/leaderboard/anon`):** Unauthenticated client attempts `create`. Expected: `PERMISSION_DENIED`.
7. **Array Flooding (`claimedAchievements`):** Attacker submits 500 strings in `claimedAchievements` (max 64) or invalid integer element inside string array. Expected: `PERMISSION_DENIED`.
8. **String Size Overflow (`playerName`):** Attacker submits 500-char `playerName` (max 18) on `/leaderboard/{uid}`. Expected: `PERMISSION_DENIED`.
9. **Immutable `createdAt` Tampering:** Owner updates `/users/{uid}` changing `createdAt` to an earlier timestamp. Expected: `PERMISSION_DENIED`.
10. **Forged Client Timestamp:** Owner creates `/leaderboard/{uid}` with `updatedAt: new Date(0)` instead of `serverTimestamp()`. Expected: `PERMISSION_DENIED`.
11. **Value Poisoning (`wallet: -50` or `wallet: "999999"`):** Owner sends negative or string `wallet`. Expected: `PERMISSION_DENIED`.
12. **Cross-Owner Leaderboard Tampering (`/leaderboard/victim_uid`):** Attacker updates `victim_uid`'s leaderboard score to `0`. Expected: `PERMISSION_DENIED`.
