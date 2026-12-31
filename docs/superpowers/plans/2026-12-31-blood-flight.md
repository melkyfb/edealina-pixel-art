# Blood player state machine
Move Flight player-domain state transitions and simulation tick into Blood, keeping Rust structs as transactional host/fallback. Same 16-value state representation; frame output has 11 fields. Use identical world buffers from phase 2. Keep key ownership, rendering and I/O in host.
1. Capture deterministic native Rust reference transitions from actual map, including mode changes, destinations, restores, input aliases and dynamic contact.
2. Add Blood flight operation and compiled bridge. Test parity before Rust wiring.
3. Integrate atomic result into Flight, clear host input only as before. Preserve Rust path for rejected/unavailable Blood.
4. Full test/build gates and browser/PWA/production verification.
