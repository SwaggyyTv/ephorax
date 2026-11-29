// Config ESLint unica del monorepo.
// TC-254: vieta dangerouslySetInnerHTML (15 Dati) e colori scritti a mano fuori da packages/tokens (CLAUDE.md, 10).
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export const ephoraxRules = {
  'no-restricted-syntax': [
    'error',
    {
      selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
      message: 'dangerouslySetInnerHTML è vietato (docs/15, Dati).',
    },
    {
      selector: 'Literal[value=/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]',
      message: 'Colori solo dai token (packages/tokens).',
    },
    {
      selector: 'Literal[value=/^rgba?[(]/]',
      message: 'Colori solo dai token (packages/tokens).',
    },
    { selector: 'Literal[value=/^hsla?[(]/]', message: 'Colori solo dai token (packages/tokens).' },
  ],
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**', '**/dist/**', '**/out/**', '**/.next/**', '**/.expo/**', '**/.turbo/**', '**/.wrangler/**',
      'docs/**', 'sviluppo/**', '**/db.types.ts', 'supabase/functions/**', 'Ephorax Mockup.html',
      'playwright-report/**', 'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      ...ephoraxRules,
    },
  },
  {
    // I token sono l'unico posto dove i colori sono scritti; i test e gli script di controllo possono citarli.
    files: ['packages/tokens/**', '**/__tests__/**', 'scripts/**', '**/e2e/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  prettier,
);
