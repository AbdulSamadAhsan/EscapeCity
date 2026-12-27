// Add explanatory comments to the original, unformatted source. Logic is untouched.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'web');
const notes = {
  "autos.js": [
    "Vehicle artwork and colors",
    "Defines the 2D car body drawing data and paint choices."
  ],
  "career.js": [
    "Career activities",
    "Contains career tasks and progression in Free Roam."
  ],
  "challenge.js": [
    "Driving challenges",
    "Handles optional in-game driving challenges."
  ],
  "citylife.js": [
    "City life",
    "Adds people and activity to the simulated city."
  ],
  "cityscene.js": [
    "City scenery",
    "Draws visual details surrounding roads and buildings."
  ],
  "cockpit.js": [
    "Dashboard and cockpit",
    "Controls the cockpit and related driver feedback."
  ],
  "drive.js": [
    "Vehicle upgrades and driving helpers",
    "Supports installed car upgrades and advanced driving effects."
  ],
  "engine.js": [
    "Arcade race rules and vehicle physics",
    "Contains route and vehicle definitions and the racing simulation."
  ],
  "fleet.js": [
    "Car fleet",
    "Controls selection, ownership and car-related helpers."
  ],
  "fuel.js": [
    "Fuel system",
    "Calculates fuel, stops, purchases and refueling."
  ],
  "game.js": [
    "Main game controller",
    "Connects menus, saved profile, input, audio and the animation loop."
  ],
  "holdings.js": [
    "Credits and holdings",
    "Tracks game economy and related assets."
  ],
  "host.js": [
    "Save and platform adapter",
    "Loads and saves the profile; integrates CrazyGames only where enabled."
  ],
  "ignition.js": [
    "Engine ignition",
    "Controls realistic vehicle starting and stopping."
  ],
  "junction-recovery.js": [
    "Traffic junction recovery",
    "Handles road congestion and related recovery logic."
  ],
  "living.js": [
    "Living city",
    "Provides city ambient behavior and simulation state."
  ],
  "mirrors.js": [
    "Vehicle mirrors",
    "Supports mirror views and mirror settings."
  ],
  "missions.js": [
    "Daily challenges",
    "Defines race objectives and daily rewards."
  ],
  "north.js": [
    "Northern city area",
    "Defines northern Free Roam district behavior."
  ],
  "parking.js": [
    "Parking",
    "Handles parking places and parking interactions."
  ],
  "precinct.js": [
    "Police precinct",
    "Handles precinct-related Free Roam content."
  ],
  "realism.js": [
    "Realistic driving settings",
    "Provides realistic vehicle systems and preferences."
  ],
  "response-fleet.js": [
    "Emergency response vehicles",
    "Controls response and assistance vehicle helpers."
  ],
  "roadside.js": [
    "Roadside activities",
    "Handles roadside and assistance interactions."
  ],
  "roam.js": [
    "Free Roam city simulation",
    "Contains city roads and the open-world driving simulation."
  ],
  "school.js": [
    "Driving school",
    "Provides training and related challenges."
  ],
  "signals.js": [
    "Traffic signals",
    "Controls traffic light logic."
  ],
  "sky.js": [
    "Sky and background",
    "Draws sky and background details."
  ],
  "sound.js": [
    "Game audio",
    "Produces sound effects and audio state."
  ],
  "stage.js": [
    "Canvas renderer",
    "Draws the arcade track and car visuals on the canvas."
  ],
  "traffic-police.js": [
    "Traffic police",
    "Processes traffic enforcement and incident response."
  ],
  "transmission.js": [
    "Gearbox",
    "Handles automatic and manual gear selection."
  ],
  "trips.js": [
    "Taxi trips",
    "Contains taxi requests, pickup and drop-off rules."
  ],
  "weather.js": [
    "Weather",
    "Simulates environmental weather effects."
  ],
  "wheel.js": [
    "Touch steering wheel",
    "Interprets on-screen steering wheel input."
  ],
  "world.js": [
    "Open world helpers",
    "Contains shared simulation helpers for the world."
  ]
};
const gameNotes = {
  "const routes=Chase.routes": "// Shared definitions: courses and available cars come from engine.js.\n",
  "let save,scene=": "// Game state: save = permanent player profile, scene = visible screen, g = current drive.\n",
  "function persist(){": "// Save to browser storage via host.js. Never drop a save on an error.\n",
  "function dialog(page,title,content,closable=true){": "// Show a menu/dialog without changing the underlying vehicle simulation.\n",
  "function audio(){": "// Keep audio output and the sound button in sync with current settings.\n",
  "function heads(){": "// Render the dashboard (HUD) using the current driving state.\n",
  "function start(city=level,endless=false,roam=false,continueTrip=false){": "// Enter a race or Free Roam. This is where a new driving session begins.\n",
  "function pause(){": "// Freeze gameplay and open the pause menu.\n",
  "function end(){": "// Resolve a completed or lost run and update the player profile.\n",
  "function action(cmd){": "// Central input dispatcher: the HTML data-go buttons arrive here as commands.\n",
  "function frame(time){": "// Main animation frame: update time, advance simulation and draw the result.\n",
  "async function boot(){": "// Startup order: restore profile, set initial UI and start requestAnimationFrame.\n"
};

for (const [fileName, [title, purpose]] of Object.entries(notes)) {
  const filename = path.join(root, fileName);
  let source = fs.readFileSync(filename, 'utf8');
  const description =
    '/**\n' +
    ' * ' + fileName + ' — ' + title + '.\n' +
    ' * ' + purpose + '\n' +
    ' * Beginner guide: docs/CODE_GUIDE.md. Script load order is defined in web/index.html.\n' +
    ' */\n';

  // The explanatory comment is safe to add repeatedly, without duplicates.
  if (!source.startsWith(description)) source = description + source;

  const extra = fileName === 'game.js'
    ? gameNotes
    : fileName === 'engine.js'
      ? {
          'const routes=[': '// These five routes are the progression through the arcade campaign.\n',
          'const cars=[': '// Vehicle statistics and special powers shown in the garage.\n',
        }
      : {};

  for (const [needle, comment] of Object.entries(extra)) {
    if (source.includes(comment)) continue;
    if (source.split(needle).length !== 2) {
      throw new Error('Expected one anchor in ' + fileName + ': ' + needle);
    }
    source = source.replace(needle, comment + needle);
  }

  fs.writeFileSync(filename, source);
}
console.log('Added beginner-friendly comments to ' + Object.keys(notes).length + ' modules');
