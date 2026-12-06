import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/dist/**','**/node_modules/**','**/.wrangler/**','**/.astro/**','.local/**','playwright-report/**','test-results/**'] },
  {
    files: ['**/*.{mjs,js,ts,tsx}'],
    rules: { 'no-debugger':'error','no-duplicate-imports':'error','no-unreachable':'error','no-unsafe-finally':'error','no-empty-pattern':'error' },
  },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser:tseslint.parser },
    plugins: { '@typescript-eslint':tseslint.plugin },
    rules: { '@typescript-eslint/no-explicit-any':'error','@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_',varsIgnorePattern:'^_'}] },
  },
];
