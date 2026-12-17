---
title: 'Components'
description: 'Install an official, community or local package and control its access per Area.'
---

You need a host with Component v1 support. Start in **Settings → Components**. Check the host and workspace before confirming any installation.

## Choose a source

- **Official**. Open the [Marketplace](/marketplace) or browse in Settings. On supported versions, **Open in Aides** asks the app to look up a candidate. Read the native confirmation and check the publisher, version and permissions. If the app does not open, search in Settings.
- **GitHub**. Choose **Install directly from GitHub**. Enter the community publisher’s `owner/repository` and a version, or review the latest release. Verify that it is the publisher you intended.
- **Local**. Import a verified ZIP or select a supported component folder on the host. A local copy has its own identity, even if it shares a name with an official component.

## Bind one resource

In **Area Settings → Add Components**, choose the installation. Enable only the entries you need. For a connector, pick a specific account, collection or folder and allow just the operations required. Select the same binding for dependent views. A manual Skill is available under **Skills and references** in chat.

## Update, repair or remove

Network installs offer Manual, Notify and Automatic updates. Automatic installation is limited to pure version changes without active grants. Review affected bindings after any change. If the app warns that a package is damaged, use **Repair** and check the source and version. If the source has changed or verification fails, stop and check the publisher.

Uninstalling removes bindings. Retained collections remain in **Workspace data** for export or explicit reassociation. A new installation gets a new identity. [Check access and export data](/docs/permissions) before removing anything.
