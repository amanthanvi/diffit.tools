import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * Have the browser refuse every request a script tries to make, so that not even
 * a dependency could send what is compared somewhere. The policy is written into
 * the page itself, which means a self-hosted copy has it as well.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const inline = [...html.matchAll(/<script>(.*?)<\/script>/gs)].map(
          ([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
        );
        const policy = [
          "default-src 'none'",
          `script-src 'self' ${inline.join(' ')}`,
          "worker-src 'self'",
          // CodeMirror adds its styles from JavaScript.
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self'",
          "manifest-src 'self'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; ');
        return html.replace(
          '<meta charset="utf-8" />',
          `$&\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
        );
      },
    },
  };
}

/** Write a service worker that knows which files this build is made of. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const files = Object.values(bundle);
        const essential = files
          .filter(
            (file) =>
              // The last one reads old links, which has to work offline as well.
              /\.css$|worker|lz-string/.test(file.fileName) || ('isEntry' in file && file.isEntry),
          )
          .map((file) => `/${file.fileName}`)
          .filter((name) => !name.endsWith('.html'));
        const page = files.find((file) => file.fileName === 'index.html');
        if (page?.type !== 'asset') throw new Error('The page is missing from the build');
        // The names contain a hash of what is in the files. The page's name does not.
        const version = createHash('sha256')
          .update(essential.join())
          .update(page.source)
          .digest('hex')
          .slice(0, 12);
        const source = readFileSync('src/service-worker.js', 'utf8')
          .replace("'__VERSION__'", JSON.stringify(version))
          .replace("['__FILES__']", JSON.stringify(essential));
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}

export default defineConfig({
  plugins: [contentSecurityPolicy(), offline()],
  build: { target: 'es2023', modulePreload: { polyfill: false } },
  worker: { format: 'es' },
  test: { include: ['src/**/*.test.ts'] },
});
