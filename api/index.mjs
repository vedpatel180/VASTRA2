let cachedAppPromise = null;

async function loadApp() {
  if (!cachedAppPromise) {
    cachedAppPromise = import('./_server.mjs')
      .then((mod) => {
        const handler = mod?.default ?? mod?.app;
        if (typeof handler !== 'function') {
          throw new Error('Server bundle did not export an Express handler.');
        }
        return handler;
      })
      .catch((err) => {
        cachedAppPromise = null;
        throw err;
      });
  }
  return cachedAppPromise;
}

export default async function handler(req, res) {
  let app;
  try {
    app = await loadApp();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : 'INIT_ERROR';
    console.error('Vercel serverless initialization failed:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error: `Server startup error (${code}). ${message.slice(0, 180)}`,
        nodeVersion: process.version,
      }),
    );
    return;
  }

  await new Promise((resolve) => {
    const done = () => {
      res.off('finish', done);
      res.off('close', done);
      resolve();
    };
    res.once('finish', done);
    res.once('close', done);
    try {
      app(req, res);
    } catch (err) {
      console.error('Vercel serverless request error:', err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Server error while handling request.' }));
      }
      done();
    }
  });
}
