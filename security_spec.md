# Security Specification — SI-RKAS Sekolah 2027

## 1. Data Invariants
1. **Identity Integrity**: Every user profile (`/users/{uid}`) and school workspace (`/schools/{schoolId}`) binds `uid` / `ownerUid` to `request.auth.uid` on creation. Non-admin users cannot elevate their own `role` to `kepsek` or `pengawas`.
2. **School Master Gate**: Subcollections (`members`, `budget_items`, `custom_refs`) verify parent `/schools/{schoolId}` existence and membership/ownership via `get()`.
3. **Workflow State Locking**: Once `status_pengesahan == 'disetujui'` on `/schools/{schoolId}`, Bendahara cannot mutate or delete `budget_items` or school pagu unless unlocked by an Admin.
4. **Role-Partitioned Updates**:
   - **Bendahara / Owner**: Edits school identity, pagu, budget items, and submits (`diajukan`). Cannot forge `status_verifikasi: 'terverifikasi'` or `status_pengesahan: 'disetujui'`.
   - **Pengawas Bina**: Can only update `status_verifikasi`, `tgl_verifikasi`, `catatan_verifikasi`, `nama_pengawas`, `nip_pengawas`, `updatedAt` on the school document.
   - **Kepala Sekolah**: Can update `catatan_revisi`/`status_revisi` on `budget_items` and `status_pengesahan`/`tgl_pengesahan` on the school document.
5. **Temporal Integrity & Immutability**: `createdAt` and `updatedAt` use server `request.time`. `ownerUid`, `schoolId`, and `createdAt` are immutable after creation.
6. **PII Isolation**: `/users/{uid}` is readable only by the document owner (`uid == request.auth.uid`) or verified bootstrapped admin (`sdnciburial2019@gmail.com`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Unauthenticated request attempting `get` or `create` on `/schools/school_1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Authenticated user with `email: 'sdnciburial2019@gmail.com'` and `email_verified: false` -> `PERMISSION_DENIED`.
3. **Self-Role Escalation**: Standard user creating `/users/{uid}` with `role: 'kepsek'` or updating `role` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Creating/updating a `BudgetItem` with extra unknown key `isApproved: true` -> `PERMISSION_DENIED`.
5. **ID Poisoning (1.5KB Document ID)**: Creating `/schools/{1500-char-id}` -> `PERMISSION_DENIED` (`isValidId` rejects `size() > 128` and invalid chars).
6. **Owner Spoofing**: Creating `/schools/s1` with `ownerUid: 'other_uid'` != `request.auth.uid` -> `PERMISSION_DENIED`.
7. **Orphaned Subcollection Write**: Creating `/schools/nonexistent/budget_items/item1` -> `PERMISSION_DENIED` (Master Gate `exists()` fails).
8. **State Shortcutting by Bendahara**: Non-admin Bendahara creating `/schools/s1` with `status_pengesahan: 'disetujui'` or `status_verifikasi: 'terverifikasi'` -> `PERMISSION_DENIED`.
9. **Locked Budget Mutation**: Bendahara modifying a `budget_item` after `status_pengesahan == 'disetujui'` -> `PERMISSION_DENIED`.
10. **PII Blanket Scraping**: User A listing or getting `/users/{userB}` -> `PERMISSION_DENIED`.
11. **Type/Size Poisoning**: Updating `nama_barang` with a 5,000-char string or negative `harga_satuan` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Creating a `BudgetItem` with a backdated client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
