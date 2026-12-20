const jestExpoPreset = require('jest-expo/jest-preset');

// Transform dynamic import() to Promise.resolve().then(() => require(...)) in Jest's CJS runner
// while keeping native import() intact for Metro production async chunks.
const dynamicImportToRequire = ({ types: t }) => ({
  visitor: {
    CallExpression(path) {
      if (path.node.callee.type !== 'Import') return;
      const req = t.callExpression(t.identifier('require'), path.node.arguments);
      const resolved = t.callExpression(
        t.memberExpression(t.identifier('Promise'), t.identifier('resolve')),
        [],
      );
      path.replaceWith(
        t.callExpression(t.memberExpression(resolved, t.identifier('then')), [
          t.arrowFunctionExpression([], req),
        ]),
      );
    },
  },
});

const [, expoBabelOpts] = jestExpoPreset.transform['\\.[jt]sx?$'];

module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/.worktrees/'],
  transform: {
    ...jestExpoPreset.transform,
    '\\.[jt]sx?$': [
      'babel-jest',
      {
        ...expoBabelOpts,
        plugins: [...(expoBabelOpts.plugins ?? []), dynamicImportToRequire],
      },
    ],
  },
};
