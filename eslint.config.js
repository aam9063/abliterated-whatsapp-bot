import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const PROCESS_ENV_ACCESS = {
  selector: "MemberExpression[object.name='process'][property.name='env']",
  message: 'Read process.env only in src/config/, through the validated config module.',
};

const RUNTIME_BANNED_IMPORTS = {
  paths: [
    { name: 'node:child_process', message: 'Runtime code never spawns processes.' },
    { name: 'child_process', message: 'Runtime code never spawns processes.' },
  ],
};

export default tseslint.config(
  { ignores: ['node_modules/**', 'coverage/**', 'dist/**', '.evidence/**'] },
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': 'allow-with-description', 'ts-ignore': true, 'ts-nocheck': true },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-console': 'error',
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-implied-eval': 'error',
      'no-restricted-imports': ['error', RUNTIME_BANNED_IMPORTS],
      'no-restricted-syntax': ['error', PROCESS_ENV_ACCESS],
    },
  },
  {
    files: ['src/config/**/*.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['src/features/**/*.ts'],
    ignores: ['src/features/**/*.test.ts'],
    rules: {
      'no-magic-numbers': [
        'error',
        { ignore: [0, 1, 2, -1], ignoreArrayIndexes: true, enforceConst: true },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.ts', 'vitest.config.ts'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off', 'no-restricted-imports': 'off' },
  },
);
