// Dev-only endpoint the browser's CsvFileLogger (app/loggers) POSTs plain CSV
// text to. The browser has no filesystem access, so this is the only way
// sim-tick data can land on disk — only exists while `yarn dev` is running; a
// production build has no server to receive it.
//
// Runs in Node inside the Vite dev server (registered in vite.config.js); it
// is never bundled into the browser build.

import { fileURLToPath, URL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const LOG_DIR = fileURLToPath(new URL('../../log', import.meta.url));

export function simCsvLoggerPlugin() {
  const sessionStamp = new Date().toISOString().replace(/[:.]/g, '-');
  const logFilePath = path.join(LOG_DIR, `${sessionStamp}-data-output.csv`);

  return {
    name: 'sim-csv-logger',
    configureServer(server) {
      server.middlewares.use('/__sim-log', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          try {
            fs.mkdirSync(LOG_DIR, { recursive: true });
            fs.appendFileSync(logFilePath, body);
          } catch {
            // Logging must never break the sim — swallow write errors.
          }
          res.statusCode = 204;
          res.end();
        });
      });
    },
  };
}
