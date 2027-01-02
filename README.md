# Escape City Drift

**Latest game version: 2.4.27**

Production game: [Play Escape City Drift](https://escape-city-drift.vercel.app/). The current reviewed runtime is in `site/`; version 2.4.19 is retained as the legacy engine.

## Run the reviewed game

Use Node.js 24 and a current browser. Start in the directory that contains this README. No dependency installation, API key or Vercel account is needed to play locally.

~~~sh
npm start
~~~

Open **http://127.0.0.1:8042/** for the 2.4.27 game. Press Ctrl+C to stop the server. Use **Play** to try Sunset Bay or **Stunts · Rivals · Career** to enter City Life. The two external gameplay scripts use matching local copies during local development. The hosted files stay intact.

For the earlier 2.4.19 game, run `npm run start:legacy` and visit **http://127.0.0.1:8000/**. Keep the same hostname and port when returning to a local profile. Player progress stays with the browser origin.

- [Review, release differences and handoff guide](docs/RELEASE_REVIEW.md)
- [Separate Test game](https://escape-city-drift-test.vercel.app/)
- [Draft pull request #5](https://github.com/AbdulSamadAhsan/EscapeCity/pull/5)

## Get the review branch

~~~sh
git clone --depth 1 --branch release/live-2.4.27-review https://github.com/AbdulSamadAhsan/EscapeCity.git
cd EscapeCity
npm run test:site
npm start
~~~

If you use GitHub’s Download ZIP option, extract the entire branch before starting. The full checkout includes large historical downloads and video files. Use a local web server to load the game.

## City Life Career

Choose **Cities → City Life Career** below Endless in the original GitHub game.
On the hosted version, open **Stunts · Rivals · Career → City Life Career**.
The new mode uses a separate driver profile. Your existing cars, balance, railway
progress and challenges stay in the original game. A fresh career starts with
900 credits. Choose **Work → Taxi driver** to try a first shift. Follow GPS,
stop at the marker and use the action button or Y. Press O or tap the career
panel to return to the menu. Exit returns to the main game.

Use `npm start` for solo play or private rooms. Room state is held in memory, so a restart or change of server
can end a room. Progress stays on the current browser and site.

The original engine is 2.4.19. The optional mode in `web/city-life/` uses an
isolated 2.4.27 engine with its own scripts and save keys. The launcher is the
only new script on the original page. The same City Life directory can be
included beside the hosted 2.4.27 menu without replacing its other files.

Run the City Life checks from the repository root with Node 22 or newer.

~~~sh
node QA/city-life/profile.cjs
node QA/city-life/jobs.cjs
node QA/city-life/phase2.cjs
node --test QA/city-life/network-test.mjs QA/city-life/preview-test.mjs
~~~

## Understand the code

The reviewed runtime lives in `site/`. Start with `site/index.html` to see its script order. The [beginner code guide](docs/CODE_GUIDE.md) and the following table describe the earlier readable source in `web/`. Editing that earlier source alone will not update the active 2.4.27 bundles.

| File or folder | What it does |
|---|---|
| `web/index.html` | Game screen, buttons and script order |
| `web/style.css` | Visual layout, controls and responsive styling |
| `web/game.js` | Main menus, input handling, game states and animation loop |
| `web/engine.js` | Courses, cars, driving rules and the race simulation |
| `web/stage.js` | Canvas drawing for races |
| `web/roam.js` | Free Roam city simulation |
| `web/traffic-police.js` | Traffic police and incidents |
| `web/host.js` | Saved progress and CrazyGames platform adapter |
| `web/trips.js` | Taxi requests and deliveries |
| `web/sound.js` | Audio |
| `QA/` | Regression checks |
| `tools/dev-server.mjs` | Small local development server using only Node.js |

Other feature modules (fuel, tolls, weather, mirrors, gears, parking, etc.)
are documented in the code tour and their own header comments.

## Check both versions

~~~sh
npm run test:site
npm test
~~~

The first command checks the 2.4.27 snapshot and the second runs the earlier game tests. Both run without an install. For optional source formatting tools use `npm ci` followed by `npm run format:check`. Do not reformat the captured distribution.

The existing [feature notes](docs/FEATURE_NOTES.md) describe earlier game behavior. The repository includes compiled APKs and historical downloads. It does not include an Android signing key or a verified native rebuild pipeline.
