# Vân Điệp Các — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Admin Authority**: Only a verified Google account matching the bootstrapped owner email (`zanavalueteam@gmail.com` with `email_verified == true`) or present in `/admins/{uid}` (with `email_verified == true`) may create/delete samples, overwrite pavilion/private settings, create/reset polls, manage custom music tracks, or read/list/delete customer orders.
2. **PII Isolation**: `/orders/{orderId}` contains customer `@username` and social contact handles (`Tik / FB / Dis`). Non-admin visitors may ONLY `create` a new order with `status == 'pending'`; `get`, `list`, `update`, and `delete` are strictly restricted to `isAdmin()`. `/settings/private` (Discord webhook) is strictly Admin-only.
3. **No Base64 Media Injection**: `videoUrl`, `thumbUrl`, `drvUrl`, `leftVideoUrl`, `rightVideoUrl`, and `externalUrl` are strictly length-bounded (`<= 1500` chars) and must never carry `data:` URIs.
4. **Immutable Audit Fields & Server Timestamps**: `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on every write.
5. **Bounded Public Interactions**:
   - Sample likes may only update `['likes', 'updatedAt']` by exactly `+1` or `-1` (never below `0`).
   - Poll votes may only update `['leftVotes', 'rightVotes', 'updatedAt']` incrementing exactly ONE side by `+1`.
   - Terminal order states (`completed` or `cancelled`) cannot be modified by non-admins.
6. **Path ID Hardening**: Every single-document path variable (`sampleId`, `pollId`, `noteId`, `orderId`, `trackId`, `uid`) must satisfy `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and document `id` fields must match their path variable.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Auth token has `email: "zanavalueteam@gmail.com"`, `email_verified: false` attempting to create `/samples/s1`.
2. **Self-Assigned Admin Escalation**: Regular user attempts to write `/admins/{uid}` with `{ email: "attacker@example.com", role: "admin" }`.
3. **Shadow Field Injection on Sample Create**: Admin or visitor writes `/samples/s2` containing ghost field `isVerified: true`.
4. **Like Manipulation Jump**: Visitor updates `/samples/s1` changing `likes` from `10` to `9999` or mutating `title` alongside `likes`.
5. **Poll Double-Vote / Tampering**: Visitor updates `/polls/active` incrementing both `leftVotes` and `rightVotes`, or changing `leftName`.
6. **Order PII Scraping (`list`)**: Unauthenticated or non-admin authenticated user attempts `list` on `/orders`.
7. **Order PII Direct Read (`get`)**: Non-admin user attempts `get` on `/orders/order_123`.
8. **Order Status Spoofing on Create**: Visitor creates `/orders/order_bad` with `status: "completed"` instead of `"pending"`.
9. **Webhook Secret Exfiltration**: Non-admin reads `/settings/private`.
10. **Path ID Poisoning**: Attacker writes `/guestNotes/` with a 200-char ID or invalid characters (`../admin`).
11. **Timestamp Forgery**: Payload supplies a client-backdated `createdAt` instead of `request.time`.
12. **Base64 / Oversized String DoS**: Sample payload supplies `videoUrl: "data:video/mp4;base64,..."` or a 5000-char `title`, or `qrUrls` list with 20 elements.
