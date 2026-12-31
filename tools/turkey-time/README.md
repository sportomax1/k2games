# Turkey Time
Original K2 browser bowling game, refactored into a fully rendered Three.js alley. Open the root `turkey-time.html` through a static web server or GitHub Pages. No build or paid service is required for local gameplay.

## Controls
- Aim with the position, target and hook sliders; release the oscillating power meter by clicking Bowl, pressing Space, or pressing A/Cross or right trigger on a gamepad. Swipe up on the lane to bowl, or tap it to aim.
- Optional same-device motion: open Motion here, enable permission, calibrate, hold the swing control, gently swing the phone and release your thumb.
- Optional remote: open Phone on the main screen, scan its QR code or enter its eight-character code at `turkey-time.html?controller=1` on the phone, approve the request on the main screen, then start a game. The phone can use manual sliders and fixed power or motion controls. Hold the device securely and never throw it.
- Pairing uses vendored PeerJS and QR code libraries: the public PeerJS discovery service connects a single approved controller directly over WebRTC. HTTPS and internet access are required (local web development works on localhost); some restricted networks, devices, or in-app browsers may prevent pairing. No game data is stored on a pairing backend. Local controls remain available.
- Career data is stored in the game browser's local storage. Original career totals are migrated; the single legacy best score is retained in the Classic record.
- Pin simulation is fixed-step, with meter-scaled lane geometry, planar collision dynamics and visual 3D tipping; it is not a full rigid-body physics solver. A basic fallback renderer is available when WebGL is unsupported.

## Verify
Run `node tools/turkey-time/engine.test.mjs` from the repository root, and serve the root with `python3 -m http.server 8765` to check the game in a browser.
