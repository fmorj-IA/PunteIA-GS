# PunteIA Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Tenant Ownership**: Every collection lives under `/users/{userId}/...` and requires `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId && incoming().ownerId == request.auth.uid`.
2. **Master Gate Parent Existence**: Subcollections (`settings`, `suppliers`, `priceCatalog`, `documents`, `claims`) verify parent `/users/{userId}` exists (`existsAfter`) on create/update/delete.
3. **Referential Integrity**:
   - Creating a `priceCatalog` entry verifies the referenced `supplierId` exists in `/users/{userId}/suppliers/{supplierId}` (`existsAfter`).
   - Creating a `claims` record verifies the referenced `documentId` exists in `/users/{userId}/documents/{documentId}` (`existsAfter`).
4. **Immutable Fields & Server Timestamps**: `ownerId` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create and update.
5. **Terminal State Locking**: Once a claim reaches `status == 'closed'`, no subsequent updates are permitted. Once an invoice (`docType == 'factura'`) is `approved`, line/amount edits are blocked (only status reopening or read/delete by owner is controlled explicitly; closed claims are strictly terminal).
6. **Bounded Payloads & Anti-Shadow Keys**: Every create enforces `keys().hasAll(...) && keys().hasOnly(...)`; every update enforces `isValid[Entity](incoming())` plus action-based `affectedKeys().hasOnly(...)`; every string and array has explicit upper size bounds.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read** on `/users/uidA/documents/doc1`.
2. **Unverified email write** (`email_verified: false`) attempting to create a supplier.
3. **Cross-tenant read/list** where `uidB` attempts `get` or `list` on `/users/uidA/documents`.
4. **Identity spoofing** where `uidA` creates a document with `ownerId: "uidB"`.
5. **Shadow field injection** on create: adding `isAdmin: true` or `extraField: "hack"` to a supplier payload.
6. **Shadow update injection**: updating a supplier with an extra unauthorized key `role: "superadmin"`.
7. **ID poisoning**: creating a supplier at `/users/uidA/suppliers/invalid$id!with*spaces` or a >128 char ID.
8. **Client timestamp forgery**: creating a document with a backdated `createdAt` not equal to `request.time`.
9. **Immutable field mutation**: updating a document to change `createdAt` or `ownerId`.
10. **Orphaned price catalog entry**: creating a `priceCatalog` entry with a nonexistent `supplierId`.
11. **Terminal state bypass**: attempting to update a `claims` document whose existing `status == "closed"`.
12. **Resource exhaustion / oversized payload**: submitting a `lines` array with >200 items or a `fileUrl` exceeding 200,000 characters.
