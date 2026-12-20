const mockWriteFileSync = jest.fn();
const mockReadFileSync = jest.fn();
const mockExistsSync = jest.fn();
const mockMkdirSync = jest.fn();
const mockReaddirSync = jest.fn();
const mockCopyFileSync = jest.fn();
const mockJoin = jest.fn((...args) => args.join('/'));
const mockResolve = jest.fn((p) => p);

jest.mock('fs', () => ({
  writeFileSync: mockWriteFileSync,
  readFileSync: mockReadFileSync,
  existsSync: mockExistsSync,
  mkdirSync: mockMkdirSync,
  readdirSync: mockReaddirSync,
  copyFileSync: mockCopyFileSync,
}));

jest.mock('path', () => ({
  join: mockJoin,
  resolve: mockResolve,
  sep: '/',
  extname: (fileName) => {
    const match = /(?:^|\/)[^/]*(\.[^./]+)$/.exec(fileName);
    return match?.[1] ?? '';
  },
}));

describe('prepare-pwa', () => {
  const originalSha = process.env.GITHUB_SHA;
  const originalCwd = process.cwd;
  let pwa;

  beforeEach(() => {
    // Clear mocks
    jest.clearAllMocks();
    jest.resetModules();

    // Mock process.cwd
    process.cwd = jest.fn().mockReturnValue('/project');

    // Setup default fs mocks - everything exists by default
    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockReturnValue('<html><head></head><body></body></html>');
    mockWriteFileSync.mockImplementation(() => {});
    mockMkdirSync.mockImplementation(() => {});
    mockReaddirSync.mockImplementation((_directory, options) => {
      const prefix = options?.recursive ? 'icons/' : '';
      return [
        `${prefix}icon-32x32.png`,
        `${prefix}icon-180x180.png`,
        `${prefix}icon-192x192.png`,
        `${prefix}icon-512x512.png`,
        `${prefix}icon-192x192-maskable.png`,
        `${prefix}icon-512x512-maskable.png`,
      ];
    });
    mockCopyFileSync.mockImplementation(() => {});

    // Require module fresh for each test
    pwa = require('./prepare-pwa');
  });

  afterEach(() => {
    if (originalSha === undefined) {
      delete process.env.GITHUB_SHA;
    } else {
      process.env.GITHUB_SHA = originalSha;
    }
    process.cwd = originalCwd;
  });

  describe('cache busting helpers', () => {
    it('uses GITHUB_SHA for cache/version tags', () => {
      process.env.GITHUB_SHA = 'abc123';
      jest.resetModules();
      pwa = require('./prepare-pwa');

      expect(pwa.getCacheName()).toBe('gentle-games-abc123');
      expect(pwa.getManifestTag()).toBe('./manifest.webmanifest');
      expect(pwa.getServiceWorkerTag()).toBe('./sw.js');
    });

    it('falls back to timestamp-based version when GITHUB_SHA is missing', () => {
      delete process.env.GITHUB_SHA;
      jest.resetModules();
      pwa = require('./prepare-pwa');

      expect(pwa.getCacheName()).toMatch(/^gentle-games-\d+$/);
      expect(pwa.getManifestTag()).toBe('./manifest.webmanifest');
      expect(pwa.getServiceWorkerTag()).toBe('./sw.js');
    });
  });

  describe('writeManifest', () => {
    it('generates manifest.webmanifest with required fields and maskable icons', () => {
      pwa.writeManifest();

      const [writtenPath, writtenContent] = mockWriteFileSync.mock.calls[0];
      expect(writtenPath).toContain('manifest.webmanifest');
      const manifest = JSON.parse(writtenContent);

      expect(manifest.name).toBe('Gentle Games');
      expect(manifest.short_name).toBe('Gentle Games');
      expect(manifest.start_url).toBe('./');
      expect(manifest.display).toBe('standalone');
      expect(manifest.orientation).toBe('portrait');
      expect(manifest.background_color).toBe('#FFFEF7');
      expect(manifest.theme_color).toBe('#FFFEF7');
      expect(manifest.categories).toEqual(['games', 'kids', 'education']);
      expect(manifest.prefer_related_applications).toBe(false);
      expect(manifest.icons).toHaveLength(5);
      expect(manifest.icons.filter((icon) => icon.purpose === 'maskable')).toHaveLength(2);
    });
  });

  describe('writeServiceWorker', () => {
    it('separates core shell from hashed assets and excludes large social share images', () => {
      mockReaddirSync.mockReturnValue([
        '_expo/static/js/web/index-abc.js',
        'assets/fonts/nunito.ttf',
        'assets/sounds/pop.mp3',
        'assets/pwa/image.png',
        'icons/image.png',
        'metadata.json',
        'index.html',
      ]);

      pwa.writeServiceWorker();

      const swContent = mockWriteFileSync.mock.calls[0][1];
      expect(swContent).toContain('const CORE_SHELL = [');
      expect(swContent).toContain('./_expo/static/js/web/index-abc.js');
      expect(swContent).toContain('const ASSET_SHELL = [');
      expect(swContent).toContain('./assets/fonts/nunito.ttf');
      expect(swContent).toContain('./assets/sounds/pop.mp3');
      expect(swContent).not.toContain('./assets/pwa/image.png');
      expect(swContent).not.toContain('./icons/image.png');
      expect(swContent).not.toContain('./metadata.json');
    });

    it('includes install event handler without automatic skipWaiting and activates on explicit update message', () => {
      pwa.writeServiceWorker();

      const swContent = mockWriteFileSync.mock.calls[0][1];
      const installBlock = swContent.slice(
        swContent.indexOf("self.addEventListener('install'"),
        swContent.indexOf("self.addEventListener('activate'"),
      );
      expect(installBlock).toContain("self.addEventListener('install'");
      expect(installBlock).not.toContain('skipWaiting');
      expect(swContent).toContain("self.addEventListener('message'");
      expect(swContent).toContain('ACTIVATE_UPDATE');
      expect(swContent).toContain('self.skipWaiting()');
    });
  });

  describe('patchIndexHtml', () => {
    it('adds manifest, icons, viewport meta, and service worker tags while preserving existing content', () => {
      mockReadFileSync.mockReturnValue(
        '<html><head><title>Test</title></head><body><div>Content</div></body></html>',
      );

      pwa.patchIndexHtml();

      const [writtenPath, writtenContent] = mockWriteFileSync.mock.calls[0];
      expect(writtenPath).toContain('index.html');
      expect(writtenContent).toContain('rel="manifest"');
      expect(writtenContent).toContain('rel="apple-touch-icon"');
      expect(writtenContent).toContain('./icons/icon-180x180.png');
      expect(writtenContent).toContain('rel="icon"');
      expect(writtenContent).toContain('./icons/icon-32x32.png');
      expect(writtenContent).toContain('serviceWorker.register');
      expect(writtenContent).toContain('navigator.serviceWorker');
      expect(writtenContent).toContain(
        `<meta name="viewport" content="${pwa.VIEWPORT_CONTENT}" />`,
      );
      expect(writtenContent).toContain('apple-mobile-web-app-capable');
      expect(writtenContent).toContain('mobile-web-app-capable');
      expect(writtenContent).toContain('format-detection');
      expect(writtenContent).toContain('<title>Test</title>');
      expect(writtenContent).toContain('<div>Content</div>');
    });

    it('updates existing manifest link with version', () => {
      mockReadFileSync.mockReturnValue(
        '<html><head><link rel="manifest" href="manifest.webmanifest" /></head><body></body></html>',
      );

      pwa.patchIndexHtml();

      const writtenContent = mockWriteFileSync.mock.calls[0][1];
      expect(writtenContent).toContain('href="./manifest.webmanifest"');
    });

    it('updates an existing viewport tag instead of duplicating it', () => {
      mockReadFileSync.mockReturnValue(
        '<html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body></body></html>',
      );

      pwa.patchIndexHtml();

      const writtenContent = mockWriteFileSync.mock.calls[0][1];
      expect(writtenContent.match(/name="viewport"/g)).toHaveLength(1);
      expect(writtenContent).toContain(pwa.VIEWPORT_CONTENT);
    });

    it('deduplicates repeated theme-color tags', () => {
      mockReadFileSync.mockReturnValue(
        '<html><head><meta name="theme-color" content="#FFFFFF" /><meta name="theme-color" content="#000000" /></head><body></body></html>',
      );

      pwa.patchIndexHtml();

      const writtenContent = mockWriteFileSync.mock.calls[0][1];
      expect(writtenContent.match(/name="theme-color"/g)).toHaveLength(1);
      expect(writtenContent).toContain('content="#FFFEF7"');
    });

    it('updates existing service worker registration', () => {
      mockReadFileSync.mockReturnValue(
        '<html><head></head><body><script id="pwa-updates">navigator.serviceWorker.register("sw.js")</script></body></html>',
      );

      pwa.patchIndexHtml();

      const writtenContent = mockWriteFileSync.mock.calls[0][1];
      expect(writtenContent.match(/serviceWorker\.register\(/g)).toHaveLength(1);
      expect(writtenContent).toContain("register('./sw.js', { updateViaCache: 'none' })");
      expect(writtenContent).toContain('registration.update()');
    });
  });

  describe('run function', () => {
    let consoleLogSpy;

    beforeEach(() => {
      consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
      consoleLogSpy.mockRestore();
    });

    it('throws when dist directory is missing', () => {
      mockExistsSync.mockImplementation((filePath) => {
        if (filePath.includes('dist') && !filePath.includes('index.html')) return false;
        return true;
      });

      expect(() => {
        pwa.run();
      }).toThrow('dist directory not found');
    });

    it('throws when index.html is missing', () => {
      mockExistsSync.mockImplementation((filePath) => {
        if (filePath.includes('index.html')) return false;
        return true;
      });

      expect(() => {
        pwa.run();
      }).toThrow('dist index.html not found');
    });

    it('throws when PWA assets directory is missing', () => {
      mockExistsSync.mockImplementation((filePath) => {
        if (filePath.includes('pwa')) return false;
        return true;
      });

      expect(() => {
        pwa.run();
      }).toThrow('PWA assets directory not found');
    });

    it('throws when required PWA icon is missing', () => {
      mockExistsSync.mockImplementation((filePath) => {
        if (filePath.includes('icon-192x192.png')) return false;
        return true;
      });

      expect(() => {
        pwa.run();
      }).toThrow('PWA asset not found');
    });

    it('copies PNG icons, generates manifest and service worker, and patches index.html', () => {
      mockReaddirSync.mockReturnValue([
        'icon-32x32.png',
        'icon-180x180.png',
        'icon-192x192.png',
        'icon-512x512.png',
        'icon-192x192-maskable.png',
        'icon-512x512-maskable.png',
        'README.txt', // Non-PNG file should be skipped
      ]);

      pwa.run();

      expect(mockMkdirSync).toHaveBeenCalledWith(expect.stringContaining('icons'), {
        recursive: true,
      });
      expect(mockCopyFileSync).toHaveBeenCalledTimes(6);
      expect(mockWriteFileSync).toHaveBeenCalledWith(
        expect.stringContaining('manifest.webmanifest'),
        expect.any(String),
      );
      expect(mockWriteFileSync).toHaveBeenCalledWith(
        expect.stringContaining('sw.js'),
        expect.any(String),
      );
      expect(mockReadFileSync).toHaveBeenCalledWith(expect.stringContaining('index.html'), 'utf8');
      expect(consoleLogSpy).toHaveBeenCalledWith('PWA assets prepared in dist/');
    });
  });
});
