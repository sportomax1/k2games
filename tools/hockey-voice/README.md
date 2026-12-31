# Hockey commentary voices

`hockey-3d/voice/*.vox` holds recorded clips made ahead of time with Kokoro-82M
(weights under Apache-2.0). The game never synthesises speech in the browser.

Lines live in `hockey-3d/lines.js`, names in `hockey-3d/teams.js`. After changing
either, rebuild the affected packs:

    python build.py kokoro.onnx voices.bin --only common,t-NY
