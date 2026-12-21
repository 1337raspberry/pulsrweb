// The dev server's end of keeping rolls by hand: the page posts a saved roll and it is
// added to rolls/saved.jsonl (desktop/rolls.js). A built page has no server to post to;
// the desktop app run from the repo keeps them itself.
import { join } from 'node:path';
import { MOST_LINE, SAVED_ROLLS_FILE, SAVE_ROLL_PATH, keepRoll } from '../desktop/rolls.js';

export function saveRolls() {
  return {
    name: 'pulsr-save-rolls',
    apply: 'serve',
    configureServer(server) {
      const file = join(server.config.root, SAVED_ROLLS_FILE);
      server.middlewares.use(SAVE_ROLL_PATH, (req, res) => {
        const answer = (status, body) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return answer(405, { error: 'POST a saved roll' });
        // Only the dev server's own page may keep a roll. Any other page open in the browser
        // can post here too, and a plain form post needs no leave from the browser to cross
        // origins; one sent as JSON does, and a browser always names the origin it comes from.
        const origin = req.headers.origin;
        if (origin && origin !== `http://${req.headers.host}`) return answer(403, { error: 'not from this page' });
        if (!String(req.headers['content-type']).startsWith('application/json')) return answer(415, { error: 'send JSON' });
        let body = '';
        req.setEncoding('utf8');
        req.on('data', (chunk) => {
          body += chunk;
          if (body.length > MOST_LINE) req.destroy();
        });
        req.on('end', () => {
          const kept = keepRoll(file, body);
          if (!kept.ok) return answer(400, { error: kept.why });
          answer(200, { count: kept.count, already: kept.already });
        });
      });
    },
  };
}
