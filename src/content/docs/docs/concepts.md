---
title: 'Workspace basics'
description: 'Learn how the App Server, Home, Areas, projects and components fit together.'
---

## Where your work lives

A **workspace** holds chats, settings, component installations, bindings and managed data. Its **App Server** runs on the host Mac. That Mac stores the data, runs local models and checks permissions, even when you use a paired Mac to view the workspace.

Open **Settings → Server & Devices** to check which host you are using before importing anything. A file path on the host may refer to a different file on the viewing Mac.

## What belongs together

| Place     | What it holds                                                |
| --------- | ------------------------------------------------------------ |
| Home      | Chats without an Area                                        |
| Area      | Chats, projects, a dashboard and selected component bindings |
| Project   | Related chats in one Area                                    |
| Dashboard | Enabled widgets and links to native views                    |

A chat belongs to at most one Area. A project chat follows its project. A **component** is a package installed in a workspace. A **binding** pairs an enabled entry with a particular resource and allowed actions.

## Try two separate contexts

Create two Areas. In one, create a project and start a chat under it. Switch to the second. The project and chat should stay in the first. If a resource seems to be missing, return to its Area and inspect its binding. [Grant access](/docs/permissions) only where needed.
