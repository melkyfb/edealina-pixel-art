# Blood world migration
Preserve Rust as reference/fallback. Move road projection, roof support, vertical actor contacts, escape from overlap, bounded step and swept ground/drone motion into Blood.
1. Test compiled bridge against fixture and reference; include roof pitch, narrow gap, car corridor, dynamic escape and sweep.
2. Pack identical validated Rust geometry once for static world and per-frame for dynamic actors; cache only in Blood linear memory. Reject invalid lengths and fall back on errors. Keep host buffers bounded.
3. Use Blood-first calls in Flight, preserving all state, UI and multiplayer behavior.
4. Run Blood test/check/lint, build, compiled parity, Rust/JS/server regression, and browser/PWA release verification before main publication.
