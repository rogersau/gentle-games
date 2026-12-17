const fs = require('fs');
const path = require('path');

const projectRoot = process.cwd();
const distDir = path.join(projectRoot, 'dist');
const pwaAssetsDir = path.join(projectRoot, 'assets', 'pwa');
const iconsOutDir = path.join(distDir, 'icons');
const indexPath = path.join(distDir, 'index.html');
const manifestPath = path.join(distDir, 'manifest.webmanifest');
const swPath = path.join(distDir, 'sw.js');
const buildVersion = process.env.GITHUB_SHA || Date.now().toString();
const VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';

const requiredPwaFiles = [
  'icon-32x32.png',
  'icon-180x180.png',
  'icon-192x192.png',
  'icon-512x512.png',
  'icon-192x192-maskable.png',
  'icon-512x512-maskable.png',
];

const manifestIcons = [
  { src: './icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
  { src: './icons/icon-384x384.png', sizes: '384x384', type: 'image/png' },
  { src: './icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
  {
    src: './icons/icon-192x192-maskable.png',
    sizes: '192x192',
    type: 'image/png',
    purpose: 'maskable',
  },
  {
    src: './icons/icon-512x512-maskable.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'maskable',
  },
];

const ensureExists = (filePath, label) => {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} not found: ${filePath}`);
  }
};

const getCacheName = () => `gentle-games-${buildVersion}`;
const getManifestTag = () => './manifest.webmanifest';
const getServiceWorkerTag = () => './sw.js';

const PRECACHE_EXTENSIONS = new Set([
  '.html',
  '.ico',
  '.js',
  '.json',
  '.mp3',
  '.png',
  '.ttf',
  '.webmanifest',
]);

const getPrecacheEntries = () => {
  const generatedFiles = fs.readdirSync(distDir, { recursive: true });
  const generatedEntries = generatedFiles
    .filter((fileName) => typeof fileName === 'string')
    .map((fileName) => fileName.replaceAll(path.sep, '/'))
    .filter((fileName) => fileName !== 'sw.js' && PRECACHE_EXTENSIONS.has(path.extname(fileName)))
    .map((fileName) => `./${fileName}`);

  return [...new Set(['./index.html', './manifest.webmanifest', ...generatedEntries])].sort();
};

const writeManifest = () => {
  const manifest = {
    name: 'Gentle Games',
    short_name: 'Gentle Games',
    description: 'Calm, sensory-friendly games for kids.',
    lang: 'en',
    dir: 'ltr',
    start_url: './',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FFFEF7',
    theme_color: '#FFFEF7',
    categories: ['games', 'kids', 'education'],
    prefer_related_applications: false,
    icons: manifestIcons,
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
};

const writeServiceWorker = () => {
  const cacheEntries = getPrecacheEntries();

  const serviceWorker = `const CACHE_NAME = '${getCacheName()}';
const NAVIGATION_FALLBACK = './index.html';
const APP_SHELL = ${JSON.stringify(cacheEntries, null, 2)};

self.addEventListener('install', (event) => {
  const requests = APP_SHELL.map((url) => new Request(url, {
    cache: /[a-f0-9]{32}/.test(url) ? 'default' : 'reload',
  }));
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(requests)));
  // The browser activates this release once all windows using the old one close.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('gentle-games-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'ACTIVATE_UPDATE') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // Serve the HTML and its assets from the same, fully installed release.
  const key = event.request.mode === 'navigate' ? NAVIGATION_FALLBACK : request;
  event.respondWith(
    caches.match(key, { cacheName: CACHE_NAME }).then((cached) => cached || fetch(request))
  );
});
`;

  fs.writeFileSync(swPath, serviceWorker);
};

const patchIndexHtml = () => {
  let html = fs.readFileSync(indexPath, 'utf8');

  const upsertHeadTag = (currentHtml, matcher, tag) => {
    const withoutExisting = currentHtml.replace(matcher, '');
    return withoutExisting.replace('</head>', `  ${tag}\n</head>`);
  };

  html = upsertHeadTag(
    html,
    /<meta[^>]+name=["']viewport["'][^>]*>\s*/gi,
    `  <meta name="viewport" content="${VIEWPORT_CONTENT}" />`,
  );
  html = upsertHeadTag(
    html,
    /<meta[^>]+name=["']theme-color["'][^>]*>\s*/gi,
    '  <meta name="theme-color" content="#FFFEF7" />',
  );
  html = upsertHeadTag(
    html,
    /<meta[^>]+name=["']apple-mobile-web-app-capable["'][^>]*>\s*/gi,
    '  <meta name="apple-mobile-web-app-capable" content="yes" />',
  );
  html = upsertHeadTag(
    html,
    /<meta[^>]+name=["']mobile-web-app-capable["'][^>]*>\s*/gi,
    '  <meta name="mobile-web-app-capable" content="yes" />',
  );
  html = upsertHeadTag(
    html,
    /<meta[^>]+name=["']apple-mobile-web-app-title["'][^>]*>\s*/gi,
    '  <meta name="apple-mobile-web-app-title" content="Gentle Games" />',
  );
  html = upsertHeadTag(
    html,
    /<meta[^>]+name=["']apple-mobile-web-app-status-bar-style["'][^>]*>\s*/gi,
    '  <meta name="apple-mobile-web-app-status-bar-style" content="default" />',
  );
  html = upsertHeadTag(
    html,
    /<meta[^>]+name=["']format-detection["'][^>]*>\s*/gi,
    '  <meta name="format-detection" content="telephone=no" />',
  );

  if (html.includes('manifest.webmanifest')) {
    html = html.replace(/href="[^"]*manifest\.webmanifest[^"]*"/, `href="${getManifestTag()}"`);
  } else {
    html = html.replace(
      '</head>',
      `  <link rel="manifest" href="${getManifestTag()}" />\n  <link rel="apple-touch-icon" href="./icons/icon-180x180.png" />\n  <link rel="icon" type="image/png" sizes="32x32" href="./icons/icon-32x32.png" />\n</head>`,
    );
  }

  // Replace the generated registration block when preparing an existing export again.
  html = html.replace(/<script id="pwa-updates">[\s\S]*?<\/script>/g, '');
  const registration = `<script id="pwa-updates">
    if ('serviceWorker' in navigator) {
      let checking = false;
      async function checkForUpdate() {
        if (checking || document.visibilityState === 'hidden') return;
        checking = true;
        try {
          const registration = await navigator.serviceWorker.register('${getServiceWorkerTag()}', { updateViaCache: 'none' });
          if (registration.active && !registration.installing) await registration.update();
        } catch {
          // Keep the installed release available offline. Retry on return or reconnection.
        } finally {
          checking = false;
        }
      }
      window.addEventListener('load', checkForUpdate);
      window.addEventListener('online', checkForUpdate);
      document.addEventListener('visibilitychange', checkForUpdate);
    }
  </script>`;
  html = html.replace('</body>', registration + '\n</body>');

  fs.writeFileSync(indexPath, html);
};

const run = () => {
  ensureExists(distDir, 'dist directory');
  ensureExists(indexPath, 'dist index.html');
  ensureExists(pwaAssetsDir, 'PWA assets directory');

  fs.mkdirSync(iconsOutDir, { recursive: true });

  for (const requiredFile of requiredPwaFiles) {
    ensureExists(path.join(pwaAssetsDir, requiredFile), 'PWA asset');
  }

  const pwaFiles = fs
    .readdirSync(pwaAssetsDir)
    .filter((fileName) => fileName.toLowerCase().endsWith('.png'));

  for (const fileName of pwaFiles) {
    const source = path.join(pwaAssetsDir, fileName);
    const destination = path.join(iconsOutDir, fileName);
    fs.copyFileSync(source, destination);
  }

  writeManifest();
  writeServiceWorker();
  patchIndexHtml();

  console.log('PWA assets prepared in dist/');
};

if (require.main === module) {
  run();
}

module.exports = {
  getCacheName,
  getManifestTag,
  getPrecacheEntries,
  getServiceWorkerTag,
  VIEWPORT_CONTENT,
  writeManifest,
  writeServiceWorker,
  patchIndexHtml,
  run,
};
