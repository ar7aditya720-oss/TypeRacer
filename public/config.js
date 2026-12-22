// The frontend is static, so this URL is configured at build/source level.
// Update it if your Render service receives a different hostname.
window.TYPE_RACER_SERVER_URL =
  location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    ? location.origin
    : 'https://typeracer-backend-ar7aditya720.onrender.com';
