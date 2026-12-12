module.exports = {
  root: true,
  env: { browser: true, es2020: true },
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:react-hooks/recommended',
    // Accessibility rules for JSX (accessible-part-mixer-controls 2.1).
    'plugin:jsx-a11y/recommended',
  ],
  ignorePatterns: ['dist', '.eslintrc.cjs'],
  parser: '@typescript-eslint/parser',
  plugins: ['react-refresh', 'jsx-a11y'],
  rules: {
    'react-refresh/only-export-components': [
      'warn',
      { allowConstantExport: true },
    ],
  },
  overrides: [
    {
      // Colours come from the design tokens (src/theme/tokens.ts) through the theme, so that both schemes and
      // their contrast checks cover every colour on screen. Use palette roles ("primary.main", "text.secondary")
      // or theme callbacks instead of literals.
      files: ['src/**/*.ts', 'src/**/*.tsx'],
      excludedFiles: ['src/theme/**', 'src/**/*.test.ts', 'src/**/*.test.tsx', 'src/**/testing/**'],
      rules: {
        'no-restricted-syntax': [
          'error',
          {
            selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]',
            message: 'Colour literal: use a theme palette role (tokens in src/theme/tokens.ts).',
          },
          {
            selector: 'Literal[value=/^(rgb|rgba|hsl|hsla)\\(/]',
            message: 'Colour literal: use a theme palette role (tokens in src/theme/tokens.ts).',
          },
          {
            selector: 'TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b|(rgb|rgba|hsl|hsla)\\(/]',
            message: 'Colour literal: use a theme palette role (tokens in src/theme/tokens.ts).',
          },
          {
            selector: 'Literal[value=/^(grey|common)\\./]',
            message: 'MUI default palette colour: use a palette role from the tokens instead.',
          },
        ],
      },
    },
  ],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    project: ['./tsconfig.json', './tsconfig.node.json', './e2e/tsconfig.json'],
    tsconfigRootDir: __dirname,
  },
}
