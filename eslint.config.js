const reactNative = require('@react-native/eslint-config/flat');

module.exports = [
  {
    ignores: [
      '**/build/**',
      'ios/**',
      'android/**',
      'node_modules/**',
      'jys/**',
    ],
  },
  ...reactNative,
  {
    plugins: { import: require('eslint-plugin-import') },
    settings: {
      'import/resolver': {
        node: { extensions: ['.js', '.jsx', '.ts', '.tsx', '.json'] },
      },
    },
    rules: {
      'import/no-unresolved': 'error',
      'react-native/no-inline-styles': 'off',
      'no-alert': 'off',
    },
  },
];
