// cPanel Phusion Passenger / Node.js Selector startup entrypoint
// Point "Application startup file" in cPanel Setup Node.js App to: app.cjs
process.env.NODE_ENV = process.env.NODE_ENV || 'production';

import('./dist-server/server/index.js').catch((err) => {
  console.error('Failed to start Alom English Center LMS server:', err);
  process.exit(1);
});
