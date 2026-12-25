---
title: 'Troubleshooting'
description: 'Identify installation, model, component and update problems safely.'
---

## Installation and updates

Check your macOS version, processor and disk space against [Download](/download). Run Aides from Applications. For a failed signature or checksum, stop and compare with the publisher’s verified files. Keep your working installation. Do not disable system protections.

Try **Aides → Check for Updates** in a release build. Some older versions open a release page for manual installation. A development build may skip checks entirely. After an upgrade verify the host version, particularly when connecting to a remote Mac.

## No reply

Check the connection in **Settings → Server** first. Confirm that the selected local model finished downloading or that the cloud connection is enabled. Test a new chat with a single line of plain text. For an attachment error, switch to a compatible local model and retry with a small synthetic file.

## A component is missing

**Only five components?** Aides 0.7.4 uses the earlier catalog. The newer catalog needs Aides 0.8.0 or later. Individual packages may require a newer version. Check the [available release](https://github.com/Aides-Project/aides-app/releases/latest) and the host version. Updating a paired Mac alone leaves the host unchanged.

**Can’t install?** An offline catalog is read-only. Reconnect the host, then choose **Reload** in **Components → Official catalog**. If an update is blocked, check the owner, version and digest before continuing. Keep the existing installation and data.

**Installed but missing in chat?** Check the workspace, Area and project. In Area Settings, check **Enable components in this Area**, membership and the [connector permissions](/docs/components). Some actions require an explicit reference or a local model.

## An account cannot connect

In Aides 0.8.0, set up accounts on the host Mac. In 0.8.1, check **Settings → Accounts** on an authorized Mac. First check the host connection and the [service requirements](/docs/sources).

- **Sign-in unavailable.** The build may lack approved configuration. Check for a compatible release. Never paste tokens into chat.
- **Access denied or no resources.** Check the signed-in identity, organization, provider permissions and selected folder, page or repository. Ask the administrator about any restrictions.
- **Expired or paused.** Reauthorize the same identity when needed. Review the binding before resuming. If cleanup is pending, [verify revocation and retry](/data-deletion#pending).
- **No result after sending.** Check the operation receipt and destination first. Avoid sending the same comment or email twice.

## A component uses English

In **Settings → General → Component language**, choose **Follow Aides** or a language supplied by an installed component. English is the default and fills missing translations. Earlier packages may only include English.

## Ask for help

For a public [issue](https://github.com/Aides-Project/aides-app/issues), include versions, sanitized steps and the exact non-sensitive error. Remove names, file paths, pairing codes and private data. See [Support](/support) for reporting options and [Security](/security) for sensitive issues.
