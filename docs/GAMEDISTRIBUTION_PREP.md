# Escape City Drift — GameDistribution preparation (2.4.27)

**Status: pre-SDK staging candidate, not publisher-approved or ready for final submission.** The developer does not yet have the GameDistribution game ID. No game ID, ad impression, or integration result has been fabricated.

## Change scope

Source: AbdulSamadAhsan/EscapeCity, branch release/publisher-ui-2.4.27, commit 26092d79dfc77b9e3631786ecc24f95c56e85fd0. This package preserves the exact game version label and build metadata. The separate publisher entry hides the fullscreen control on desktop and touch screens, removes the tester invitation inherited from the source branch, suppresses unavailable rewarded ads and the CrazyGames connection only on the publisher-marked pages, redirects the two external gameplay script references to the matching repository copies, and omits the Vercel feedback widget. The CrazyGames integration is unchanged for unmarked entry pages. The full-screen DOM element stays hidden to satisfy the unmodified engine's expectations. The F key remains available for driving actions. No save schema, game balance, simulation, graphics, physics, sound assets, vehicle model or driving controls have been changed.

Package tree:
- `site/index.html` — playable entry.
- `site/city-life/career.html` — existing City Life mode.
- `site/api/` — original Vercel room and screenshot handlers.
- `tools/dev-server.mjs` — original local development server (rooms supported; Vercel-specific screenshot endpoint needs its hosting service).

Run locally on Windows 11 with Node.js 24: extract this archive, open a terminal in the extracted folder and run `node tools/dev-server.mjs`, then open http://127.0.0.1:8042/. Use a separate browser profile for testing. Existing public site and APK installs use separate origins; their progress is not exported, reset, imported or modified by this staging build. A new origin will normally show a fresh profile.

This is a game-only source package, not an APK archive. No historical APK, historical installer or video has been changed or deleted in GitHub/production; they simply are not shipped in this publisher source package.

## Required before GameDistribution submission

1. Create the game listing in the GameDistribution developer dashboard and obtain its unique game ID. Do not use a sample ID.
2. Integrate the official GameDistribution HTML5 SDK via its documented CDN; for a separate Vercel-hosted game, follow the official self-hosted iframe wrapper requirements, including GD_SDK_REFERRER_URL. Keep the existing room backend with self-hosting rather than silently dropping private rooms on static hosting.
3. Wire SDK_GAME_PAUSE and SDK_GAME_START into the existing game lifecycle, including all driving, career and optional modes and audio; avoid loading competing ad SDKs. Exercise the real SDK and ad failure paths, and confirm publisher-required ad placement with the developer dashboard. No rewarded ad provider is enabled in this candidate.
4. Verify desktop, touch portrait and landscape, actual Android device, iframe, pause/resume, save recovery, performance, and browser console. Verify advertising and privacy disclosures and asset rights. Review the latest publisher submission specifications, listing artwork, content rating, and monetization/hosting terms.
5. Use the separate test project until final acceptance; do not replace the public site or main branch. Submit only after the SDK and QA gates pass.

Official SDK: https://github.com/GameDistribution/GD-HTML5

## Candidate QA

Source recovery: 144 game/static assets matched their listed Git blobs; 31 additional source/test/support assets matched (race reference verified separately). Exactly four game-source files altered versus reviewed publisher UI branch. Original API fixtures: 5 passed. Offline simulations: 20 optional-mode and storage checks passed; 58 world checks for main, 58 for City Life; 139 route checks; all 48 race simulation outcomes match the 2.4.27 reference. Career jobs, tours, phase 2 and profile recovery passed. The world fixture's path reader was adjusted to accept the local relative script paths; the profile fixture was adjusted to accept the candidate directory. The underlying test logic remained unchanged.

The local browser executable was missing; actual visual play, mobile horn sound, touch performance, and SDK/advertising are not certified by these tests. Separate device/iframe QA is still required.
