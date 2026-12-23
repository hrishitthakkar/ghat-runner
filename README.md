# Ghat Runner

An original multiplayer 3D racing game: hill road, tea terraces, lake, town, eight cars, four weathers, and races for up to 6 (friends, computer rivals or both).

## Run it in Cursor
1. Install Node.js from https://nodejs.org if you don't have it.
2. In Cursor choose File > Open Folder and open this folder.
3. Open the terminal (Ctrl+` or Terminal > New Terminal) and run `npm start`.
4. Open http://localhost:3000 in your browser.

Opening index.html by double-click will not work, because browsers block game modules from plain files.

## Play with friends
Open https://hrishitthakkar.github.io/ghat-runner/ and choose **Create a room** and send the invite link. The race starts when everyone presses **I'm ready**.
Rooms use two free public relays (broker.emqx.io and broker.hivemq.com). They only carry nicknames and car positions, and they have no uptime guarantee.

## What to change
| File | What is in it |
|---|---|
| `src/cars.js` | Each car's size, colour, speed, power and grip (the `garage` list at the top), and how bodies are drawn |
| `src/world.js` | Road shape (`CONTROL` points), hills, trees, town, shop names |
| `src/main.js` | Driving feel (`drive`), weather (`skies`), camera, races, screens |
| `src/main.js`, Racing section | Rival names, cars and speed (`RIVALS`, `makePlan`), grid size, slipstream |
| `src/net.js` | Online rooms, player limit (`MAX`) |
| `src/audio.js` | Engine, tyre and rain sounds |
| `style.css` | Menu and dashboard look |

Uses three.js (MIT), loaded from jsDelivr.
