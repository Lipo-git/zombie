# AR Zombie Siege — instructions for AI coding assistants

Read this file first. It applies to GitHub Copilot, Claude Code, Cursor, Codex and any other assistant.

## What this project is
A WebXR augmented-reality zombie defense game for **Android Chrome**. The phone camera shows the player's real house.
Zombies spawn **outside** the house, are hidden by invisible "ghost walls", break through barricaded doors/windows the
player marked, and the player shoots them. Stack: Vite + TypeScript + Three.js (used directly, no React). No backend yet.

## Commands
- `npm install` — once
- `npm run dev` — dev server (Simulator mode works at http://localhost:5173 on a laptop)
- `npm run dev:https` — HTTPS dev server for testing on a phone over Wi-Fi (WebXR needs HTTPS or localhost)
- `npm run typecheck` — TypeScript
- `npm test` — Vitest (must stay green)
- `npm run build` — typecheck + production build into `dist/`

## Architecture (src/)
| File | Responsibility |
|---|---|
| `main.ts` | Wires everything: three.js renderer, modes (home/menu/edit/align/play/over), main loop |
| `game/types.ts` | `HouseLayout`, `Opening`, `ZombieKind` |
| `game/geometry.ts` | Pure 2D math on the floor plane (point-in-polygon, wall snapping, path checks) |
| `game/layout.ts` | `validateLayout` (ALL untrusted data goes through it) + localStorage save/load |
| `game/layoutEditor.ts` | Edit mode: origin, corners, doors, windows, visuals |
| `game/occluders.ts` | Ghost walls: depth-only meshes (`colorWrite:false`, `DoubleSide`) that hide zombies behind real walls and block bullets |
| `game/zombies.ts` | Zombie body, stats, state machine: approach -> bash -> enter -> chase |
| `game/gameManager.ts` | Waves, spawning, barricades, shop. Implements `ZombieWorld` |
| `game/combat.ts` | `Player` (HP, points, ammo), guns, hitscan `castShot` |
| `game/audio.ts` | Synthesized WebAudio, positional groans |
| `game/xr.ts` | WebXR session + hit-test (floor under the crosshair) |
| `game/sim.ts` | Simulator mode (mouse look, WASD, fake floor) |
| `ui/hud.ts` | All DOM UI, rendered inside `#overlay` (the WebXR dom-overlay root) |

## Rules that must NEVER break (each has a test)
1. Zombies spawn **outside** the house polygon, never on the player (>= 3 m), and never via a path that crosses a wall.
2. Ghost walls use `colorWrite:false`, `depthWrite:true`, `DoubleSide`, negative `renderOrder`. Bullets must be blocked from both sides.
3. All layout data from storage/imports/network goes through `validateLayout` first.
4. All UI text uses `textContent`, never `innerHTML` with dynamic data.
5. All HUD elements live inside `#overlay`; taps on UI must not trigger XR select (`beforexrselect` is prevented).
6. Layout coordinates are layout-local meters (x, z); convert with the root group (`localToWorld` / `worldToLocal`).
7. Game logic stays separate from rendering/UI so it stays testable headless.

## Security rules (always)
- Never commit secrets. Never use or reference a Supabase `service_role` key in this repo. Only the public anon key, via `VITE_*` env vars.
- Every database table has Row Level Security enabled with explicit policies. Validate all inputs (client AND database constraints).
- No camera frames, images, or location data are ever uploaded or stored.

## Working style
- Act like a strict senior developer: small focused changes, no dead code, types everywhere, explain trade-offs briefly.
- Before saying "done": run `npm run typecheck && npm test && npm run build`. Add or update tests for every behaviour change.
- Think about failure modes (no floor detected, WebXR unsupported, storage blocked, bad JSON) and handle them with a friendly message.
- Performance budget: max 12 zombies alive, pixel ratio 1, no shadows, target 30 FPS on a mid-range Android phone.
- Suggest improvements proactively, but do not change gameplay numbers without saying so.

## Commit format
`type(scope): vX.Y short description` — e.g. `feat(zombie-ar): v0.2 supabase auth and layout sync with RLS`.
Types: feat, fix, perf, refactor, test, docs, chore. One logical change per commit so problems can be traced by tag.

## Definition of done
Typecheck clean, tests green, build passes, README/ROADMAP updated if behaviour changed, no secrets, commit message in the format above.
