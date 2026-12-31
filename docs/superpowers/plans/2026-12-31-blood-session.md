# Blood session domain
Move pure numeric domain rules (virtual spawn, timing and pose normalization) into Blood shared module. Keep tokens/hash, alias moderation, input schema, CORS, rate limiter, Redis CAS, network and storage in Node/JS. Defense in depth for policy boundaries. Test exact boundaries and parity, then publish only after suite/browser and synthetic two-session production check.
