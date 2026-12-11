# Ready prompts for your AI assistant (Copilot Chat / Claude Code / Cursor)

Open the project folder in VS Code first, so the assistant can read AGENTS.md.
Paste ONE prompt at a time. Test after each. Every prompt ends with the commit name to use.

---
## P1 — Re-align button + drift fix
Add a "RE-ALIGN" button to the play HUD. When tapped, the player stands on the taped X facing the original direction,
and the game root (the group holding the layout, walls and barricades) is moved/rotated to the new floor hit and camera yaw
WITHOUT restarting the wave. Zombies already alive must keep their world positions. Add a unit test for the root transform
maths if possible. Follow AGENTS.md rules. Run typecheck, tests and build.
Commit: `feat(zombie-ar): v0.1.1 re-align button to fix AR drift`

---
## P2 — Supabase auth + cloud layouts (security first)
Add optional Supabase email+password login (guests keep working with localStorage). Use `@supabase/supabase-js`,
env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` only. Sync layouts with the `house_layouts` table from
`supabase/migrations/0001_init.sql`. Every layout read from the network MUST pass `validateLayout`. Add a layout picker
(max 5, rename, delete). Never use a service_role key. Add tests for the sync logic with a mocked client.
Explain the RLS policies you rely on. Follow AGENTS.md.
Commit: `feat(zombie-ar): v0.2 supabase auth and layout sync with RLS`

---
## P3 — Secure leaderboard
Create a Supabase Edge Function `submit_score` (Deno) that verifies the JWT, rejects impossible values
(wave > 200, kills > wave*40), rate-limits to one submission per 30 s per user, and inserts into `scores` using the
service role INSIDE the function only. Add a Leaderboard screen (top 50). Client code must never insert into `scores` directly.
Commit: `feat(zombie-ar): v0.3 secure leaderboard via edge function`

---
## P4 — Co-op (each player in their own home)
Add rooms: 6-character code, 4 players max, expires in 4 hours. Joining only through a SECURITY DEFINER function
`join_room(code)`. Use Supabase Realtime Broadcast + Presence on a PRIVATE channel `room:{code}` with RLS so only members
can read/write. Shared state: wave, running/over, each player's name, HP, kills. Host starts waves; zombie count scales
+50% per extra alive player; dead players spectate; team game over when all are dead. Validate every realtime message
with strict type guards and ignore malformed ones. Keep game logic testable and headless.
Commit: `feat(zombie-ar): v0.4 coop rooms with realtime presence`

---
## P5 — Better zombies
Replace the box zombies with a low-poly GLB model (keep the box one as fallback if loading fails). Use an AnimationMixer
(walk, attack). Keep the 12-zombie cap, no shadows, and the invisible hit proxy for bullets. Load assets from /public.
Commit: `feat(zombie-ar): v0.5 glb zombie models with animation`

---
## Bug report template (use this when something breaks)
"Version tag: <commit name>. Device: <phone model, Chrome version>. Mode: AR or Simulator. Steps: ... Expected: ... Actual: ...
Console error (chrome://inspect): ..." — then ask the assistant to reproduce with a failing test first, then fix.
