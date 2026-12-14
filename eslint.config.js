const spfxProfile = require('@microsoft/eslint-config-spfx/lib/flat-profiles/react');

module.exports = [
  // Local UI preview (mock data) is not part of the SPFx package.
  { ignores: ['preview/**', 'sharepoint/**', 'dist/**', 'lib/**', 'lib-commonjs/**', 'lib-dts/**', 'lib-esm/**', 'temp/**', 'teams/**', 'jest-output/**'] },
  ...spfxProfile,
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: __dirname,
        project: './tsconfig.json'
      }
    }
  }
];
