# Escape City Drift — beginner-friendly source code

Escape City Drift is an HTML5 driving game written in **JavaScript, HTML and CSS**.
You can run it locally for free. No Docker, database, API key or build step is needed.


## City Life Career

Choose **Cities → City Life Career** below Endless in the original GitHub game.
On the hosted version, open **Stunts · Rivals · Career → City Life Career**.
The new mode uses a separate driver profile. Your existing cars, balance, railway
progress and challenges stay in the original game. A fresh career starts with
900 credits. Choose **Work → Taxi driver** to try a first shift. Follow GPS,
stop at the marker and use the action button or Y. Press O or tap the career
panel to return to the menu. Exit returns to the main game.

Use `npm start` for solo play or private rooms. The Python static server supports
solo play only. Room state is held in memory, so a restart or change of server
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

## 1. Clone the project

First install [Git](https://git-scm.com/downloads) and either
[Node.js](https://nodejs.org/en/download) (recommended, version 18 or newer)
or [Python](https://www.python.org/downloads/).

Open **PowerShell** on Windows 11, or a terminal on macOS/Linux:

~~~powershell
git clone https://github.com/AbdulSamadAhsan/EscapeCity.git
cd EscapeCity
~~~

## 2. Run the game

**Option A — Node.js, recommended**

~~~powershell
node tools/dev-server.mjs
~~~

**Option B — Python on Windows**

~~~powershell
py -m http.server 8000 --directory web
~~~

**Option C — Python on macOS or Linux**

~~~bash
python3 -m http.server 8000 --directory web
~~~

Then visit **http://localhost:8000** in Chrome or another modern browser.
Stop the server by pressing **Ctrl + C**.

Do **not** open `web/index.html` directly with `file://`. Running a local web
server keeps scripts and browser resources on a consistent origin.

### If a command does not work

- `git is not recognized`: install Git, reopen PowerShell and retry.
- `node is not recognized`: install Node.js, reopen the terminal, then run `node -v`.
- `py is not recognized`: use Node.js or install Python with the launcher.
- `Address already in use`: stop the existing server or run
  `PORT=8001 node tools/dev-server.mjs` on macOS/Linux; on Windows PowerShell use
  `$env:PORT=8001; node tools/dev-server.mjs`.
- If assets appear stale, reload with **Ctrl + Shift + R**.

## 3. Understand the code

Start here: **[Beginner's code tour](docs/CODE_GUIDE.md)**.

| File or folder | What it does |
|---|---|
| `web/index.html` | Game screen and buttons; loads scripts in a required order |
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

**Important:** The browser uses ordinary HTML script tags and globals such as
`Chase`, `Stage` and `cityHost`, **not** ES module imports. Changing the script
order may break dependencies. The readability changes use consistent formatting,
comments and documentation rather than rewriting the physics algorithms.

## 4. Run the automated checks

Requires Node.js (no `npm install` needed):

~~~powershell
npm test
~~~

The tests check JavaScript syntax and existing race, vehicle, saving,
police, highway, fuel and related scenarios. To run a single suite:

~~~powershell
node QA/regression.cjs
node QA/features.cjs
node QA/races.cjs
~~~

### Optional: format or inspect the JavaScript style

Only the formatting tool requires installation:

~~~powershell
npm install
npm run format:check
~~~

When editing files, run `npm run format` to format JavaScript and run
`npm test` before committing.

## 5. Update your clone

~~~powershell
git pull origin main
~~~

To contribute, create your own feature branch, make one small change,
run the tests and review the game in a browser before creating a pull request.

## Existing gameplay documentation

Detailed game behavior and test notes from the earlier README are kept in
[docs/FEATURE_NOTES.md](docs/FEATURE_NOTES.md).

APK files and hosted download archives are managed separately from the source
in this repository. **Cloning the code runs the browser game, not an Android APK.**
