# AR Zombie Siege (web)

An AR zombie defense game that runs in **Chrome on Android**. Your phone camera shows your real house. Zombies appear
**outside**, are hidden by your real walls, break in through the doors and windows you marked, and you shoot them.

> iPhone Safari does not support WebXR AR, so the AR mode is Android-only. **Simulator mode** works in any browser.

## 1. Setup in VS Code
1. Install **Node.js 22 LTS** and **VS Code**. Open this folder in VS Code (`File > Open Folder`).
2. Open the terminal in VS Code (`Ctrl+``) and run:
   ```bash
   npm install
   npm run dev
   ```
3. Open http://localhost:5173 on your laptop and press **SIMULATOR MODE**. Drag to look, **WASD** to move.
   This lets you test everything without a phone.
   To show your laptop webcam behind the simulator, choose **WEBCAM SIMULATOR** and allow camera access.
   The webcam is displayed locally only; it does not track movement or upload video. Use Simulator Mode if you deny camera access.

## 2. Testing in real AR on your Android phone
WebXR only works on **HTTPS or localhost**. Pick one:

**A. USB (easiest, no certificate warnings)**
1. Phone: Settings > Developer options > turn on **USB debugging**. Plug the phone into the laptop.
2. Laptop: install Android platform-tools, then run `adb reverse tcp:5173 tcp:5173`.
3. Phone Chrome: open `http://localhost:5173`, then **START AR**.

**B. Wi-Fi with HTTPS**
1. `npm run dev:https`, then open `https://<your-laptop-ip>:5173` in phone Chrome.
2. Accept the self-signed certificate warning (Advanced > Proceed), then **START AR**.

**C. Deploy to Vercel** — import this GitHub repository in Vercel, keep the default Vite build settings, and deploy. Vercel provides HTTPS automatically. Open the generated `*.vercel.app` URL in Android Chrome; WebXR requires HTTPS.

## 3. How to play
**Edit mode (once):** tape an **X** on the floor. Stand on it, face along a wall, aim the dot at the floor.
1. **SET ORIGIN**  2. **ADD CORNER** at every house corner (aim at the floor where the wall meets it)  3. **CLOSE OUTLINE**
4. **ADD DOOR / ADD WINDOW** (aim at the floor below it). The **GREEN arrow must point OUTSIDE**. Use WIDER/NARROWER to fit.  5. **SAVE**

**Play:** tick the safety checklist, stand on the same X facing the same direction, **ALIGN & START**.
Zombies bash the barricades, climb in, and chase you. Between waves use the shop (repair, heal, ammo, rifle, shotgun).
Red arrows at the screen edge point to zombies you cannot see. Use headphones for 3D groans.

## 4. Tests
`npm test` runs 26 tests: spawn rules, ghost-wall blocking in both directions, validation of bad data, HUD wiring, shop rules, ammo and
fire rate, waves. `npm run build` type-checks and builds.

## 5. Known limits (v0.1)
- Handheld only (no split-screen goggle mode). One floor. Zombies walk straight to you once inside (they can cut through interior walls).
- AR tracking drifts a little over time; re-align by restarting the round (a RE-ALIGN button is Phase 1 in `docs/ROADMAP.md`).
- Phones heat up in AR: expect 10-15 minute sessions.
- Real-phone behaviour (hit-test quality, FPS) has not been measured yet — that is the first thing to test.

## 6. Working with an AI assistant
`AGENTS.md` (read by Copilot, Claude Code, Cursor...) explains the architecture and the rules that must never break.
`docs/PROMPTS.md` has ready prompts for each next phase, each with its commit name. `docs/ROADMAP.md` is your task list.
