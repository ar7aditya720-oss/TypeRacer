// Multiplayer backend runs on a persistent WebSocket-capable Node host.
window.TYPE_RACER_SERVER_URL =
  location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    ? location.origin
    : 'https://typeracer-backend-ar7aditya720.onrender.com';
