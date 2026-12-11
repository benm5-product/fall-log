import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Writes dist/sw.js after each web build. The service worker saves every file
 * of the app on the phone, so it opens and works with no signal at all.
 * Its cache name comes from the files' contents, so each update replaces the
 * saved copy, and an unchanged build changes nothing.
 */
export function serviceWorker(): Plugin {
  let outDir = 'dist';
  let enabled = true;
  return {
    name: 'fall-log-service-worker',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
      enabled = c.mode !== 'native'; // the Android app has its files built in
    },
    async closeBundle() {
      if (!enabled) return;
      const files: string[] = [];
      const hash = createHash('sha256');
      async function walk(dir: string) {
        for (const d of await readdir(dir, { withFileTypes: true })) {
          const p = join(dir, d.name);
          if (d.isDirectory()) await walk(p);
          else if (!/\.(txt|map)$/.test(d.name) && d.name !== 'sw.js') {
            files.push(relative(outDir, p).split('\\').join('/'));
            hash.update(p).update(await readFile(p));
          }
        }
      }
      await walk(outDir);
      files.sort();
      const version = hash.digest('hex').slice(0, 12);
      const src = (await readFile(new URL('./sw-template.js', import.meta.url), 'utf8'))
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')], null, 1));
      await writeFile(join(outDir, 'sw.js'), src);
    },
  };
}
