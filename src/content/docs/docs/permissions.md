---
title: 'Permissions and operation receipts'
description: 'Check a proposed action, resolve uncertain delivery and make a backup.'
---

## Before approving

A component needs a binding in an Area. Verify the account or folder, any project limit and the requested operations. Enable read access first. When a request appears, compare the target, data and effects with what you asked for. Reject it if anything differs.

**Ask for approval** lets you review requests directly. **Approve for me** can use a local reviewer where policy allows it. **Full access** still respects mandatory confirmation and the binding’s limits. Revoking access blocks future attempts. It cannot undo a completed action.

## Choose what can be shared

With Aides 0.8.0 or later, open **Area Settings → Configure components** and check each resource separately.

- **Originals and copies.** Reading a selected original, editing it and creating a new file are separate permissions. To keep a separate copy in the workspace, use **Workspace data → New collection** on the host, then **Import copies…**. Later edits to the original do not update the copy.
- **Components and models.** Give each component its own access. For example, allowing Library to search a collection does not authorize Email to send a document. Check which excerpts may go to a cloud model and review any external destination separately.
- **Automations.** Check the schedule, time zone and any background network access. A chat approval applies to that request. Background runs have their own permissions.

## Operation receipts

On the device that initiated the operation, select **Activity** in the Area sidebar. Review pending actions and uncertain results. If a comment might have been sent, inspect the exact pull request in the source account first. Compare the text and time. A lost connection can hide a successful write. Never resubmit until you know the outcome.

## Export and restore

In **Area Settings → Configure components → Workspace data**, select **Export** beside a retained dataset. Check the record count and keep the export private. Before confirming **Change manager**, review any proposed data conversion. The old manager will lose write access. Deleting a dataset permanently removes its records and imported copies.

For a full backup, stop the App Server on the host and copy the entire workspace, including database files and managed files, to protected storage. Closing the desktop window alone may leave the server running. Keep linked folders and recovery access to external accounts separately. Test restoration on a separate copy using a compatible version. Check recent chats, data and bindings before replacing anything.
