# Security notes

- **Camera privacy:** the AR camera feed is composited by the browser; the game never receives camera pixels, and nothing about
  your room is uploaded. Layouts are only numbers (wall corners, door/window positions).
- **Untrusted input:** layouts from localStorage, imports and (later) the network are validated by `validateLayout`, which
  enforces limits (<= 64 corners, <= 32 openings, finite numbers, bounded sizes) and returns a clean copy with only known fields.
- **XSS:** UI text is set via `textContent` only.
- **Secrets:** `.env` is git-ignored. Only the public Supabase anon key may ever be in the frontend. A `service_role` key must
  exist only inside Edge Functions.
- **Database:** every table has RLS enabled; clients cannot insert scores directly; rooms are not listable.
- **Physical safety:** the Play screen requires a safety checklist; play in a cleared room, no stairs, no running.
