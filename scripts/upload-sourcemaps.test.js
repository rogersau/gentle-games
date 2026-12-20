const mockExecFileSync = jest.fn();
const mockExistsSync = jest.fn();
const mockReadFileSync = jest.fn();
const mockReaddirSync = jest.fn();
const mockJoin = jest.fn((...parts) => parts.join('/'));

jest.mock('child_process', () => ({
  execFileSync: mockExecFileSync,
}));

jest.mock('fs', () => ({
  existsSync: mockExistsSync,
  readFileSync: mockReadFileSync,
  readdirSync: mockReaddirSync,
}));

jest.mock('path', () => ({
  join: mockJoin,
}));

const makeDirent = (name, isDirectory) => ({
  name,
  isDirectory: () => isDirectory,
});

const createFsTree = (entries) => {
  const tree = Object.fromEntries(
    Object.entries(entries).map(([dir, children]) => [
      dir,
      children.map(([name, isDir]) => makeDirent(name, isDir)),
    ]),
  );
  return {
    exists: (targetPath) => targetPath in tree,
    readdir: (targetPath) => tree[targetPath] ?? [],
  };
};

const applyFsTree = (entries) => {
  const fsTree = createFsTree(entries);
  mockExistsSync.mockImplementation(fsTree.exists);
  mockReaddirSync.mockImplementation(fsTree.readdir);
};

describe('upload-sourcemaps', () => {
  const originalEnv = process.env;
  const originalExit = process.exit;
  let exitSpy;
  let logSpy;
  let warnSpy;
  let errorSpy;

  const projectRoot = `${__dirname}/..`;
  const distRoot = `${projectRoot}/dist`;
  const androidRoot = `${distRoot}/android`;
  const iosRoot = `${distRoot}/ios`;
  const webAssetsRoot = `${distRoot}/_expo/static/js/web`;
  const androidAssetsRoot = `${androidRoot}/_expo/static/js/android`;
  const iosAssetsRoot = `${iosRoot}/_expo/static/js/ios`;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.resetModules();

    process.env = {
      ...originalEnv,
      SENTRY_AUTH_TOKEN: 'token',
      SENTRY_ORG: 'org',
      SENTRY_PROJECT: 'project',
    };

    exitSpy = jest.fn();
    process.exit = exitSpy;

    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockReadFileSync.mockReturnValue(JSON.stringify({ version: '1.1.0' }));
    applyFsTree({
      [distRoot]: [
        ['_expo', true],
        ['android', true],
        ['ios', true],
      ],
      [`${distRoot}/_expo`]: [['static', true]],
      [`${distRoot}/_expo/static`]: [['js', true]],
      [`${distRoot}/_expo/static/js`]: [['web', true]],
      [webAssetsRoot]: [['index.web.map', false]],
      [androidRoot]: [['_expo', true]],
      [`${androidRoot}/_expo`]: [['static', true]],
      [`${androidRoot}/_expo/static`]: [['js', true]],
      [`${androidRoot}/_expo/static/js`]: [['android', true]],
      [androidAssetsRoot]: [['index.android.map', false]],
      [iosRoot]: [['_expo', true]],
      [`${iosRoot}/_expo`]: [['static', true]],
      [`${iosRoot}/_expo/static`]: [['js', true]],
      [`${iosRoot}/_expo/static/js`]: [['ios', true]],
      [iosAssetsRoot]: [['index.ios.map', false]],
    });
  });

  afterEach(() => {
    process.env = originalEnv;
    process.exit = originalExit;
    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('imports without running uploads', () => {
    require('./upload-sourcemaps');

    expect(mockExecFileSync).not.toHaveBeenCalled();
  });

  it('does not count native artifacts when scanning the web export root', () => {
    const { uploadSourceMaps } = require('./upload-sourcemaps');

    uploadSourceMaps();

    expect(mockExecFileSync).toHaveBeenCalledTimes(3);
    expect(mockExecFileSync).toHaveBeenCalledWith(
      'npx',
      [
        'sentry-cli',
        'releases',
        '--org',
        'org',
        '--project',
        'project',
        'files',
        'gentle-games@1.1.0',
        'upload-sourcemaps',
        distRoot,
        '--url-prefix',
        '~/web',
        '--rewrite',
      ],
      { stdio: 'inherit' },
    );
  });

  it('fails the release path when no source maps exist', () => {
    const { uploadSourceMaps } = require('./upload-sourcemaps');
    applyFsTree({ [distRoot]: [] });

    expect(() => uploadSourceMaps()).toThrow('No source maps were uploaded');

    expect(mockExecFileSync).not.toHaveBeenCalled();
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('skips platforms that have no source maps in their resolved root', () => {
    const { uploadSourceMaps } = require('./upload-sourcemaps');
    applyFsTree({
      [distRoot]: [['_expo', true]],
      [`${distRoot}/_expo`]: [['static', true]],
      [`${distRoot}/_expo/static`]: [['js', true]],
      [`${distRoot}/_expo/static/js`]: [['web', true]],
      [webAssetsRoot]: [['index.web.js', false]],
    });

    expect(() => uploadSourceMaps()).toThrow('No source maps were uploaded');

    expect(mockExecFileSync).not.toHaveBeenCalled();
  });
});
