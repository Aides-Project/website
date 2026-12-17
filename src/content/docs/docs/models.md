---
title: 'Models'
description: 'Choose local MLX inference or a cloud connection and check what leaves the host.'
---

## Download a local model

On the host Mac, check free disk space and memory. Open **Settings → Models** and choose **Add local model**. Pick a model sized for this Mac. Wait for download and verification to finish, then select it in a new chat. The host Mac downloads the weights and runs inference. A paired Mac can use that same model.

If the model runs out of memory, reduce the context window in its settings or choose a smaller model. For pictures, choose a model with image input. Chat file attachments require a compatible local model.

## Use a cloud model

1. Open **Settings → Models → Add Models** and choose a provider.
2. Pick the connection method you intend to use. Enter an API key in the connection form or follow the supported sign-in flow. Keep credentials out of chat.
3. Enable that connection. Check the provider, plan and selected model before sending a short test prompt. A saved connection may still be disabled.

The provider receives the request content, which may include permitted history and reference excerpts. Plan limits and usage charges depend on the chosen connection. Aides keeps the selected route. If a model is unavailable, explicitly pick another eligible model or reconnect.

## Check the route

Compare the model beside the send button with the enabled connection. Changing the interface language only changes labels. State a preferred response language in your message. See [Privacy](/privacy) for the difference between model requests and component operations.
