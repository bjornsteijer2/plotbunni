import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'

export default [
  // Built output: an object with only `ignores` applies to everything.
  { ignores: ['dist', 'mac-build', 'electron/static', 'graphify-out'] },
  {
    files: ['**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: { react: { version: '18.3' } },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react/jsx-no-target-blank': 'off',
      // `React` is imported by habit; the JSX transform does not need it.
      'no-unused-vars': ['error', { varsIgnorePattern: '^(React$|_)', ignoreRestSiblings: true }],
      // The project does not use prop types.
      'react/prop-types': 'off',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
  {
    // Run by Node. The browser tests also hold code that runs in the page.
    files: ['e2e/**', 'electron/**', 'src/**/*.test.js', '*.config.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
]
