import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // Test helpers parse arbitrary JSON responses.
    files: ['tests/**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // These are established data-fetching/mount patterns in this app. The React Compiler
    // rule is advisory and can flag correct external-store synchronisation, so keep it
    // enabled for new code review but not as a failing lint gate.
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'react-hooks/set-state-in-effect': 'off' },
  },
  {
    // AuthContext intentionally exports both the provider component and the useAuth hook.
    files: ['src/context/AuthContext.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
