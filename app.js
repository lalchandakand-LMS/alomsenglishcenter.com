process.env.NODE_ENV = process.env.NODE_ENV || 'production';
import('./dist-server/server/index.js')
  .then(async ({ createLmsApp }) => {
    const { ENV } = await import('./dist-server/server/config/env.js');
    const app = await createLmsApp();
    const port = Number(process.env.PORT || ENV.port || 3000);
    app.listen(port, '0.0.0.0', () => {
      console.log(`[cPanel Passenger] Alom's English Center service started on port ${port}`);
    });
  })
  .catch((err) => {
    console.error('[cPanel Passenger] Startup error:', err);
    process.exit(1);
  });
