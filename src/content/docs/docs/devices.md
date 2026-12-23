---
title: 'Server & Devices'
description: 'Pair another Mac, keep your local workspace and choose where file actions run.'
---

**Save drafts and back up important data before switching.** With Aides 0.7.4 or later, choose **Keep on this Mac** to preserve your local workspace. It stops running while you use the remote workspace. Chats, component data and account connections stay separate.

## Pair a second Mac

1. Keep the host awake and its server running. Use a trusted private network with a reachable, protected server address. Do not expose the server directly to the public internet.
2. On an already connected Mac, choose **Settings → Devices → Create pairing code**. Share the one-time code privately.
3. On the second Mac, open **Settings → Server → Connect to Another Device**. Enter the server address, device name and code, then choose **Pair device**.
4. If asked about the local workspace, check its name and the destination, then choose **Keep and switch**. If the only option is deletion, cancel and check your Aides version.
5. Verify the address and connected status. Open a known test chat from the host to confirm the workspace.

To switch back, open **Settings → Server → Saved on this Mac** and choose **Restore** beside the original workspace. **Permanently delete** requires separate confirmation and erases the selected workspace, including its chats, credentials and schedules. External files and shared models remain.

## Choose a device for files

Pairing alone grants no folder access. On the target Mac, check **Settings → Devices → Allow file actions on this Mac** and open **+ → Device files** in the intended chat. Choose a folder to share its file names in that Area and project. Reading or changing files requires a separate plan. Use **+ → Target device** to choose a Mac for the next message. Verify the device, folder and proposed changes before approving.

## If the connection breaks

Check the host, private network and address, then retry. A connection failure alone does not erase the workspace. If the code has expired, create a new one. Revoke a lost device in **Settings → Devices**. Switching away from a remote server leaves its data and tasks on the host.
