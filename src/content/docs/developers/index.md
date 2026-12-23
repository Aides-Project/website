---
title: 'Build for Aides'
description: 'Learn how to create a Skill, describe a connector and publish an independent component.'
---

A component is a small package with an explicit manifest. Start with a [single Skill](/developers/getting-started) to learn the format. Add a connector when you need a controlled operation or a resource. Add a view or widget for a native interface.

The 30 component versions listed in the [Marketplace](/marketplace) require Aides 0.8.0 or later. Aides 0.7.4 uses an earlier catalog. Check the required version on each listing and the version running on the workspace host before testing.

## Start here

- [Create your first Skill](/developers/getting-started) using the [official GitHub template](https://github.com/Aides-Project/template-comp-repo).
- [Read the package format](/developers/components) or inspect the [JSON Schema](/schemas/v1/component.json).
- [Run the examples](/developers/examples) to compare a text-only Skill with a data-backed view.
- [Test an OAuth v1 read](/developers/oauth) in a simulated workspace (development preview).

## Ship independently

Read the [host reference](/developers/reference) before requesting permissions. The host controls credentials, approvals and delivery. A local ZIP works in the isolated debug flow. Production Aides installs only from the signed official catalog. See [publishing](/developers/publishing) for the two release workflows. For tools and agents, start at [llms.txt](/llms.txt).
