---
title: 'Getting started'
description: 'Install Aides on an Apple silicon Mac, send a message and create an Area.'
---

You need a Mac with Apple silicon and macOS 15 or later. Check **Apple menu → About This Mac**. Have either space for a local model or a cloud connection ready.

## Install Aides

1. Download the DMG for your Mac from Assets on the [latest GitHub release](https://github.com/Aides-Project/aides-app/releases/latest). Follow the [installation guide](/download) to check its checksum.
2. Open the DMG, drag **Aides** to **Applications** and eject the disk image. Open Aides from Applications. If macOS blocks it, check the source and signature before proceeding.
3. Wait for the local App Server to connect. You should see Home and a blank composer. A new workspace has no components installed.

## Send a message

Open **Settings → Models** and [set up a model](/docs/models). Choose **New Chat** in Home. Pick your model beside the send button, type _Suggest three names for a reading group_ and press Return. Shift+Return starts a new line.

The reply should appear in this chat. If the send button stays inactive, make sure a model is available and the server is connected. Try a short message without attachments.

## Use tools in chat

In Aides 0.9.0, ask an ordinary question and the model can discover built-in tools and eligible tools in the current Area. Use **+** for attachments, **@** to reference a document or **/** to name a Skill. Choosing a reference leaves other eligible tools available.

Discovery does not turn on components or grant access. On the workspace host, review the proposed search terms, public HTTPS address or built-in terminal command before approving it. A shell command can read files, change them or use the network.

[Mwmbl](https://developer.mwmbl.org/) provides web search. The host sends the approved query to its anonymous endpoint, even with a local model. You do not need an account. Mwmbl applies limits by public IP address. Check the original source linked with each result. A snippet is not the full page. See the [API terms](https://developer.mwmbl.org/terms/).

## Create an Area

Right-click an empty space in the leftmost navigation rail and choose **New Area**. Give it a name such as Reading, pick an icon and confirm. Its dashboard starts empty. Choose **New Chat** here to start a separate conversation. Next, [organize a project](/docs/areas) or [try a component](/docs/components). When **Add and enable** is available, review the proposed permissions in that Area first. You can also finish setup later.
