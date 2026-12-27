# Escape City Drift: code tour for beginners

This guide explains where to read the existing JavaScript and how the pieces
work together. Start the local game using [the README](../README.md).

## How one browser session works

~~~text
index.html
  |
  | loads feature scripts in order
  v
host.js --------> Saved player profile (browser storage / optional platform)
engine.js ------> Courses, cars and simulation rules
stage.js -------> Canvas drawing
roam.js --------> Free Roam world
other scripts --> Sound, driving systems, missions, police, taxi, etc.
  |
  v
game.js
  |
  +-- boot()      Restore the player's profile, show the menu, start the frame loop
  +-- action()    Respond to button and keyboard commands
  +-- start()     Begin a race or Free Roam
  +-- frame()     Advance the game and draw each frame
  +-- pause()     Stop driving while the pause screen is open
  +-- end()       Finalize a run
  +-- persist()   Ask host.js to save progress
~~~

The JavaScript is split into **feature scripts**, not ES modules. Some scripts
create global objects that later scripts use. For example, `game.js` uses
`Chase` and `Stage`. Keep the load order in `index.html` unchanged unless you
understand and test every dependency.

## The three most important values in game.js

- **`save`**: player profile that should survive reloads (credits, owned cars,
  settings and achievements).
- **`g`**: the current in-memory driving session, such as car state and road.
- **`scene`**: which game screen is active (`home`, `race`, `pause`, etc.).

This is a useful distinction: the car's instant speed should not be saved with
every frame, but money, settings and ownership must survive reopening the game.

## Reading order (a beginner path)

1. **`web/index.html`**: find the Play button, which uses `data-go="start"`.
   Follow how buttons are represented without learning every line of HTML.
2. **`web/game.js`**: search for `async function boot()` and
   `function action(cmd)`, then `function start(`, `function pause()` and
   `function frame(time)`. These explain how a click becomes gameplay.
3. **`web/engine.js`**: examine `routes` and `cars`, followed by the simulation
   functions. It is the arcade-driving logic, independent of the UI.
4. **`web/stage.js`**: the `Stage` class draws the arcade game on a canvas.
   It receives state to draw rather than handling menu buttons.
5. **`web/host.js`**: see `load()`, `save()` and the platform SDK adapter.
6. **`web/roam.js`**: maps and rules for Free Roam. This is the largest module;
   read it only after you understand the smaller arcade game.
7. Explore one feature at a time, using the map below.

## Module map

| Group | Files | Purpose |
|---|---|---|
| Core | `game.js`, `host.js`, `engine.js`, `stage.js` | Start, save, simulate, draw |
| Cars and input | `autos.js`, `drive.js`, `wheel.js`, `transmission.js`, `ignition.js`, `cockpit.js`, `mirrors.js`, `realism.js`, `fleet.js` | Vehicles and driving controls |
| City | `roam.js`, `world.js`, `north.js`, `cityscene.js`, `citylife.js`, `living.js` | Free Roam simulation |
| Road rules | `signals.js`, `traffic-police.js`, `precinct.js`, `response-fleet.js`, `junction-recovery.js`, `roadside.js`, `parking.js` | Traffic, police and services |
| Goals | `missions.js`, `challenge.js`, `trips.js`, `career.js`, `school.js` | Progress and objectives |
| Presentation | `sound.js`, `sky.js`, `weather.js`, `style.css` | Visual and audio feedback |
| Economy | `fuel.js`, `holdings.js` | Fuel and game credits |

Most modules keep their own state inside a function or expose only a small
global API. This is a good pattern to learn: a feature should not need to know
everything about the whole game.

## Example: from clicking Play to a visible frame

1. A button in `index.html` contains `data-go="start"`.
2. `game.js` listens for the input and routes it through `action(cmd)`.
3. `start()` sets up the selected drive, resets transient controls and shows the
   game screen.
4. `frame(time)` runs repeatedly through `requestAnimationFrame`, applying
   driving simulation and drawing results.
5. `pause()` prevents gameplay from advancing while a menu is open.
6. At the end of a run, `end()` updates scores and uses the save adapter.

## Editing without changing gameplay accidentally

- Change **one feature at a time**: for example, text in a menu or one
  well-contained module, not the engine and renderer together.
- Do not rename shared globals or change `web/index.html` script order blindly.
- Do not change timing constants, physics, police triggers, fuel calculations,
  saved profile keys or mobile input handling during a readability-only refactor.
- Keep sound failures from blocking gameplay.
- Run `npm test` and open the local game in both desktop and mobile-size windows.
- Check Play, pause/resume, Free Roam, gear selection, police, toll interactions,
  credits and saved progress before making any production deployment.

## Why the code was formatted instead of changing algorithms

This refactor focuses on **indentation, line wrapping, descriptive file headers,
and annotations around important functions**. The JavaScript's parsed program
structure was checked before and after formatting. That protects the original
rules far better than rebuilding a large driving game from scratch for the sole
purpose of making it easier to read.

The code may still be a difficult project for a complete beginner: first
practice JavaScript functions, objects, arrays, DOM events and canvas basics.

## CrazyGames and Android

`host.js` is the browser/platform bridge. CrazyGames integration is optional
and should not be required when running on localhost. The separate
`crazygames.html` entry is intended for platform testing. APK builds and
download packages are not generated by this repository's local server.
