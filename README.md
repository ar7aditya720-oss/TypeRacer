# TypeRacer — Offline 3D Typing Racer

TypeRacer is a browser-based 3D typing game. The default game mode is now **offline solo practice against four AI pace drivers**. It does not require a Node server, Socket.IO, accounts, API keys, or a database to play.

## Play
1. Open the deployed Vercel URL while online once.
2. Wait for the game and its core assets to load and for the offline cache to install.
3. Choose **Quick Play / Practice** to race AI opponents.
4. After the first successful load, reopen the site without an internet connection. The service worker serves the cached game shell and assets.

You can also run the static game locally by serving the `public` directory with any static web server. Do not open the HTML with a file URL because browsers do not allow service workers there.

## Offline features
- 3D garage with three vehicle models, camera controls, paint customisation and wheel animation.
- Solo typing races against four AI pace drivers.
- Easy, Medium and Hard typing text.
- Countdown, live WPM, accuracy, progress, race results and personal bests.
- Local username, race stats and recent history saved in browser localStorage.
- Installable PWA manifest and service-worker caching.

## Multiplayer note
Online rooms, friends, shared leaderboards and invite links need a running multiplayer server. They are intentionally not required by the offline game; room actions display an explanatory message instead of failing with a server error.

## Development
The original Node/Express/Socket.IO server files remain in the repository for reference, but the static offline game does not load or call them.

```bash
npm install
npm start
```

The Node server is only needed if you are separately developing the original multiplayer backend.