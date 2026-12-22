# TypeRacer

A 3D typing-racing game built with Three.js, Express and Socket.IO. The frontend is a static Vercel site; the multiplayer server runs as a persistent Node service (Render or another WebSocket-capable host).

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

Open http://localhost:3000. To test on a phone on the same Wi-Fi, open the LAN address printed by the server.

## Deploy the frontend to Vercel

The `vercel.json` configuration serves only the static files in `public/`. This avoids trying to run a persistent Socket.IO server inside a Vercel Serverless Function.

## Deploy the multiplayer backend

1. In Render, choose **New → Blueprint** and connect this repository.
2. Render reads `render.yaml` and creates the `typeracer-backend-ar7aditya720` web service.
3. Wait until its deploy is live, then open `https://YOUR-RENDER-SERVICE.onrender.com/api/health`. It should return JSON with `"ok": true`.
4. If Render assigns a different hostname, update `TYPE_RACER_SERVER_URL` in `public/config.js` to that exact HTTPS origin.
5. Commit the config change. Vercel will redeploy the static frontend automatically.

The Render service allows the production Vercel origin and local development origins. If you use another frontend domain, set `CLIENT_ORIGIN` in Render to that origin (comma-separated for multiple domains).

## Important hosting note

Vercel serverless functions are not a suitable host for this app's long-lived Socket.IO room server. Keep the frontend on Vercel and the multiplayer backend on a persistent Node/WebSocket host. Free Render services may sleep when idle, so the first connection after inactivity can take a little longer.

## Features

- 3D car garage and race scene
- Public/private rooms with invite codes
- 2–5 player races and solo practice
- 250, 500 and 1000-word races
- Live WPM, accuracy, progress and results
- Leaderboard and recent race history (stored in the backend's local JSON file)
- Responsive mobile layout and touch-friendly typing input
