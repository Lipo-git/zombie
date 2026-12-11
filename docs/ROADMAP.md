# Roadmap (copy these into Linear as issues)

Legend: [x] done in v0.1, [ ] to do.

## Phase 0 — Core (v0.1) ✅
- [x] WebXR session, floor hit-test, simulator mode
- [x] Layout editor: origin, corners, doors, windows, outward arrows, save/load with validation
- [x] Ghost walls (depth-only) + two-sided bullet blocking
- [x] Outside-only spawning, barricades, waves, 3 zombie kinds
- [x] Guns, shop, synthesized positional audio, threat arrow, safety checklist
- [x] 26 automated tests (rules proven by mutation checks)

## Phase 1 — Real-phone testing and tuning (do this first)
- [ ] Test on your Android phone (see README). Record: FPS, heat after 10 min, drift after 5 min
- [ ] Tune gameplay numbers (zombie speed, spawn distance, damage) after real play
- [ ] Add "re-align" button during play (fixes AR drift without restarting)
- [ ] Fix any bugs found; one commit per fix

## Phase 2 — Accounts and cloud layouts (Supabase)
- [ ] Email/password auth (optional login, guests still work)
- [ ] Sync layouts to `house_layouts` (see supabase/migrations/0001_init.sql), RLS verified
- [ ] Multiple named layouts (max 5) with a picker

## Phase 3 — Leaderboard
- [ ] Edge Function `submit_score` with plausibility checks and rate limit
- [ ] Leaderboard page (top 50)

## Phase 4 — Co-op with a friend (each in their own home)
- [ ] Rooms with 6-character codes (join through a SECURITY DEFINER function)
- [ ] Supabase Realtime private channel: shared wave, teammates' HP/kills via Presence
- [ ] Host starts waves; zombie count scales with players; team game over

## Phase 5 — Polish
- [ ] Real zombie models (GLB) + animations, keeping the 12-zombie cap
- [ ] Haptics (`navigator.vibrate`), settings (volume, difficulty)
- [ ] Installable PWA, deploy to Hostinger via GitHub
