# Sync Desk Firestore Security Specification

## Scope & Architecture
- **Target Project**: `sec-idealab` (Firebase Spark Plan — Firestore Rules + client SDK only).
- **Protected Domain**: Official Desks (`/desks`), Desk Memberships (`/deskMembers`), and Desk-scoped Sub-Groups (`/groups/{groupId}`) with subcollections (`/messages`, `/projects`, `/announcements`, `/activity`).

---

## Core Data Invariants
1. **Default Deny**: All unmatched paths default to `allow read, write: if false;`.
2. **Parent-Desk Isolation**: Every `/groups/{groupId}` document is permanently bound to an immutable official `deskId` (`parentDeskId == deskId`). Only active members of that parent Desk (verified via `/deskMembers/{deskId}_{uid}` or `/desks/{deskId}.leaderId|members`) or verified Admins may create, discover, or join groups inside it.
3. **Group Discovery vs. Privacy Isolation**:
   - **Verified Admins** may list/get all groups across Desks for governance (`AdminGroupsPage`).
   - **Group Creator / Leader / Active Members** may read/list their own groups even when `pending`, `rejected`, `suspended`, `archived`, or `visibility == 'private'`.
   - **Parent Desk Members** (non-members of the group) may read/list ONLY `visibility == 'desk' && groupStatus == 'approved' && status == 'active'` groups inside their active Desks.
   - **Cross-Desk / Non-Desk / Unauthenticated visitors** have zero access to `/groups` or any group subcollection.
4. **Role & Field Integrity on `/groups/{groupId}`**:
   - Creators must start as `createdBy == leaderId == auth.uid`, `members == [auth.uid]`, `groupStatus == 'pending'`, `isSuspended == false`, `isDeleted == false`, without admin governance stamps (`approvedBy`, `rejectedBy`, `suspendedBy`).
   - Group Leaders may only update metadata, policies, member roster (`members.size() <= 200`), archive state, and leadership transfer (`leaderId` must already be in `members`), never `groupStatus`, `isSuspended`, `isDeleted`, `deskId`, or admin stamps. Hard deletion is restricted to verified Admins (`allow delete: if isAdmin()`).
   - Non-leader members may only remove themselves (`membersCount == members.size()`).
   - Non-members in the same active parent Desk may only self-add themselves to `open`, `approved`, active groups.
5. **Group Subcollection Collaboration & Audit Integrity**:
   - **Read/List** on `/messages`, `/projects`, `/announcements`, `/activity` is restricted strictly to verified Admins or current members of that specific group (whose accounts are active and group is not deleted).
   - **Write** on `/messages`, `/projects`, `/announcements` additionally requires the parent group to be active (`groupStatus == 'approved'`, `status == 'active'`, `isActive != false`, `isSuspended != true`, `isDeleted != true`) and the actor to have an active, non-messaging-restricted account.
   - `/activity` writes are append-only (`update, delete: if false`) and enforce `actorUid == auth.uid` and `groupId == groupId`; member departure logs are written inside the same `runTransaction` as member removal so pre-commit rule evaluation succeeds atomically.

---

## Abuse Scenarios ("Dirty Dozen" PoC Matrix)
| # | Abuse Scenario | Target Path | Expected Rule Outcome |
|---|---|---|---|
| 1 | Unauthenticated user reads or queries groups or group messages | `/groups`, `/groups/{id}/messages` | `PERMISSION_DENIED` |
| 2 | Student/Faculty lists entire `/groups` or `/users` collection | `/groups`, `/users` | `PERMISSION_DENIED` |
| 3 | User outside Desk A reads or joins a group inside Desk A | `/groups/{deskAGroupId}` | `PERMISSION_DENIED` |
| 4 | Desk teammate opens or queries a `private` or `pending` group they do not belong to | `/groups/{privateId}`, `/groups/{privateId}/*` | `PERMISSION_DENIED` |
| 5 | Desk non-member opens Team Discussion, Shared Projects, Announcements, or Activity | `/groups/{id}/messages|projects|announcements|activity` | `PERMISSION_DENIED` |
| 6 | Group Leader tries to self-approve (`groupStatus: 'approved'`) or unsign suspension | `/groups/{id}` (update) | `PERMISSION_DENIED` |
| 7 | Normal member tries to change group `joiningPolicy`, `visibility`, `name`, or promote self to `leaderId` | `/groups/{id}` (update) | `PERMISSION_DENIED` |
| 8 | Normal member tries to post/edit/delete a Group Announcement | `/groups/{id}/announcements/{aid}` | `PERMISSION_DENIED` |
| 9 | Normal member tries to edit or delete another member's Shared Project | `/groups/{id}/projects/{pid}` | `PERMISSION_DENIED` |
| 10 | Member with `messagingRestricted: true` or deactivated account sends chat message | `/groups/{id}/messages/{mid}` | `PERMISSION_DENIED` |
| 11 | Any member posts/edits messages, projects, or announcements in a `pending`, `archived`, or `suspended` group | `/groups/{id}/*` | `PERMISSION_DENIED` |
| 12 | User submits `javascript:` XSS URI or oversized payload (>4000 chars) or mutates immutable `/activity` log | `/groups/{id}/projects`, `/activity`, `/messages` | `PERMISSION_DENIED` |
