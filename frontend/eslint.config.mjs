import { createRequire } from 'node:module';
import typescript from '@typescript-eslint/eslint-plugin';
import parser from '@typescript-eslint/parser';
import configPrettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import localRules from './scripts/eslint-rules/index.js';

const hexBaseline = createRequire(import.meta.url)(
  './scripts/eslint-rules/hex-in-styles-baseline.json',
);

const config = [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'public/**',
      'storybook-static/**',
      'jest.config.js',
      'jest.setup.ts',
      'netlify.toml',
    ],
  },
  {
    files: ['src/**/*.{js,ts,jsx,tsx}'],
    languageOptions: {
      parser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      '@typescript-eslint': typescript,
      'react-hooks': reactHooks,
      local: localRules,
    },
    rules: {
      'local/no-hardcoded-event-name': 'error',
      'no-console': ['warn', { allow: ['error', 'warn'] }],
      // 구형 Android 웹뷰에는 randomUUID가 없다.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression:matches([callee.property.name='randomUUID'], [callee.property.value='randomUUID'])",
          message:
            '구형 Android 웹뷰에는 crypto.randomUUID가 없습니다. @/utils/createUuid의 createUuid를 쓰세요.',
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_' },
      ],
      // React Compiler 도입 가드레일 (Rules of React 위반 상시 감지)
      ...reactHooks.configs['recommended-latest'].rules,
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  {
    // 색은 colors 토큰으로. 기존 hex는 기준선만큼 허용 (npm run lint:hex-baseline)
    files: ['src/**/*.styles.ts'],
    rules: {
      'local/no-hex-in-styles': ['warn', { baseline: hexBaseline }],
    },
  },
  {
    files: ['**/*.stories.{js,ts,jsx,tsx}'],
    rules: {
      'no-console': 'off',
      'react-hooks/rules-of-hooks': 'off',
    },
  },
  configPrettier,
];

export default config;
