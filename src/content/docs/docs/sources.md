---
title: 'Accounts and sources'
description: 'Check the account, folder and Mac used by a component in Aides 0.8.1.'
---

These steps apply to [Aides 0.8.1](https://github.com/Aides-Project/aides-app/releases/tag/0.8.1) and compatible components. In [Aides 0.8.0](https://github.com/Aides-Project/aides-app/releases/tag/0.8.0), configure [components](/docs/components) on the workspace host. Files has limited access to selected host files and folders. The new Accounts page and optional sources below require newer software.

Check the host, the paired Mac and each component’s minimum version. Use the signed **Official catalog** for normal installations. A source described here may be missing from your build or catalog. Provider approval, regional availability and the chosen Mac’s capabilities can also limit access.

**In the public 0.8.1 build**, Gmail, Google Drive, Outlook, OneDrive, Vercel, GitHub App and Cloudflare OAuth sign-in are unavailable. Apple Weather and Apple Music also require an eligible build. The examples below explain what to check if a compatible build and service become available. Installing a component alone cannot enable them.

## Connect a school account

1. On an authorized Mac, check **Settings → Server**. In **Settings → Accounts**, choose **Add account…** and pick an installed service. If offered, select a verified identity or add a different one. For browser sign-in, finish on the Mac where you started. The workspace host keeps the credentials. Stop if the browser shows a different account.
2. Give the account a recognizable name and optionally choose **Personal**, **Education**, **Work** or **Other**. An estimated expiry date can remind you a week ahead. Check **System Settings → Notifications → Aides** on the Mac where you want alerts. The date never cuts off access.
3. Connect each service separately. For example, a school identity may be offered for both Outlook and OneDrive. Each has its own sign-in permissions. ChatGPT model sign-in stays under **Models**. Aides never needs your Apple Account password.
4. In **Area Settings → Configure components**, choose one connection, a resource and the smallest set of operations. Give a study Area read access to a course folder. To use it in a second Area, grant access there too. If several folders have the same name, check the account, location and device before continuing.

## Check the service first

An available component can include unavailable sign-in options. Check the selected service and purpose in Accounts. Requests can travel from a paired device through the workspace host to the provider. [Check what can leave the host](/privacy#services).

- **GitHub.** Limit a fine-grained token to selected repositories and read access to pull requests. Add comment permission only if needed. The GitHub 1.0.0 component can also hide comments when a Checks request fails. Check the pull request directly on GitHub before concluding there are no comments or the build passed. GitHub App sign-in requires a newer compatible build and an approved installation. Check the user and selected repositories. At github.com/login/device, enter only the short user code Aides shows for the sign-in you just started.
- **Fastmail.** Sign-in depends on successful registration with Fastmail. If available, use the browser flow. Check the mailbox and sender before granting send access. An alias may use the same inbox. **Outlook** and **OneDrive** need separate grants. Check the organization and ask its administrator if consent is blocked.
- **Gmail and Google Drive.** Manual access and Agent tasks require separate connections for each service. Each Agent requires a private task with a local MLX model on the host. Neither Agent can use a manual connection or a cloud model.
- **iCloud Mail.** Use an Apple app-specific password with two-factor authentication. Configure incoming IMAP over TLS and outgoing SMTP with STARTTLS separately. For other mail providers, use their published secure settings. Use the dedicated connections for Gmail and Outlook.
- **Notion.** Share the required pages or databases with your internal connection. Start with read access. **Cloudflare** needs a token limited to the selected zones and operations. Use DNS read only when you need record details. **Vercel** needs an approved connection. A personal token cannot replace it.

## Pause or end access

Open the account and check its connections, bindings and scheduled tasks. To stop access in just one Area, remove that binding. Keep the other Areas connected.

- **Pause connection** stops work for one service. **Pause account** stops all its connections, including background use. Resume only what is still authorized. Old approvals and queued writes do not run on resume.
- **Reauthorization required** means this connection needs attention. Sign back in as the same person and review each resource and permission before restoring it. Leave the personal account untouched if the school connection fails.
- **Disconnect only this component…** lets you choose the affected connections. Review the impact, including drafts, before confirming. Local access ends even if the provider has yet to confirm revocation. Check the provider separately, especially for manually entered keys. Retry any reported cleanup failure. [Check outstanding revocations and copies](/data-deletion).
- **Remove permanently** also clears the selected configuration from Aides. Independent notes, projects and permitted saved copies remain. Service rules can require removal of drafts, previews, caches and indexes. The provider account and cloud originals remain intact.

After an interrupted write, check [Activity and the destination](/docs/permissions) before trying again. A pause or disconnection cannot recall an action already delivered.

## Choose the Mac that runs an action

In **Configure components**, select the required operations, then **Choose source…**. Check the target Mac and complete any system prompt there. Save the binding. A paired Mac can request an action, but macOS permission belongs to the Mac doing the work. Check cloud model access separately.

If a source is unavailable, sign in, unlock that Mac and open Aides. Check **System Settings → Privacy & Security** on that Mac for the relevant permission. For [Automation](https://support.apple.com/guide/mac-help/mchl07817563/mac), check the specific app under Aides. Refresh the device list and reselect a changed resource. Removing the binding leaves system permissions unchanged.

### Calendars, words and weather

- **Calendar and Reminders.** Choose the calendar or list on the target Mac. Local Aides records remain separate. Calendar write-only access allows adding events. Browsing, editing and checking a saved event need full access. Check recurring dates and time zones. System reminders use system alerts.
- **Contacts.** Choose the correct person and field. A draft or invitation preview sends nothing. Sending needs a supported channel and separate approval.
- **Dictionary and Translator.** Check the selected text and installed dictionaries. Apple Translation may require a language download on that Mac. If unavailable, explicitly choose a local or cloud model before sharing text. Saving to Flashcards needs its own binding.
- **Weather.** Check the provider for each location. A manually chosen place needs no current location. Open-Meteo remains a separate option. Apple Weather requires an eligible build and service access. Treat missing forecasts as unavailable.

### Documents, notes and shortcuts

- **Documents, Spreadsheets and Presentations.** Check that Pages, Numbers or Keynote is installed on the selected Mac. Choose a working copy and a fresh output name. Reopen exports and check layout, formulas or slide notes. The offline Office tools remain separate.
- **Notes.** Select the Apple Notes account and folder. Locked content stays private. Keep complex notes and shared originals read-only. Save selected readable content as a new note if needed. Aides notes stay separate.
- **Shortcuts.** Inspect the shortcut and its input and output before each run. Its steps can change even when its name stays the same. Check the outcome on that Mac if the run times out.

### Photos, maps, charts and music

- **Photos.** Prefer selecting a single photo. Browsing an album, editing it and exporting a photo need their own permissions. Check location metadata before sharing.
- **Maps.** Choose a place manually or explicitly allow location on the chosen Mac. Keep Apple Maps results with the map. A route estimate may be unavailable.
- **Mathematics.** Check the plotted range and numeric precision. A gap can indicate a discontinuity. Opening an existing Grapher document is a separate action.
- **Music.** Library and playlist management depends on the build, service access, subscription and cloud library state. Check an uncertain playlist change before repeating it. This component does not retrieve or play audio.

## Save a file copy

1. In **Files → Locations**, check the device, account and folder. Select an iCloud Drive item in the system picker on the Mac that owns the selection. Repeat on another Mac even if it uses the same Apple Account. A desktop sync folder and an online API connection have separate grants.
2. OneDrive, WebDAV and Google Drive each need their own component and connection. Check the selected root. WebDAV needs a trusted HTTPS endpoint. Google Drive may show only authorized files. An empty result says nothing about the rest of the drive. Export a Google document in a supported format when available. A shortcut contains no document text.
3. Check **Cloud only** before opening Quick Look or revealing a file in Finder. Confirm any download on the intended Mac. Check network, free space and iCloud Drive sign-in if it stalls. Opening a preview on another device requires a permitted transfer.
4. Where available, choose **Save a copy to…**. Review source access, export format, transfer direction and destination write access. Choose a new name on conflict. Keep the original and reopen the destination. A successful save on one Mac does not confirm iCloud sync. If the result is uncertain, check both locations before retrying.
