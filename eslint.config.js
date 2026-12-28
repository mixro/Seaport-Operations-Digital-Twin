import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';

// Browsers may round these differently, which would break exact repeat. Use core/math instead.
const inexact = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'exp', 'log', 'log2', 'log10', 'pow', 'hypot', 'sinh', 'cosh', 'tanh', 'cbrt', 'expm1', 'log1p', 'random'];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'public', 'scripts'] },
  ...tseslint.configs.recommended,
  { files: ['src/**/*.{ts,tsx}'], plugins: { 'react-hooks': hooks }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' } },
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }], '@typescript-eslint/no-this-alias': 'off' } },
  {
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-properties': ['error',
        ...inexact.map((property) => ({ object: 'Math', property, message: 'Use src/engine/core/math.ts or the seeded random stream.' })),
        { object: 'Date', property: 'now', message: 'The engine only knows simulated time.' }],
      'no-restricted-globals': ['error', 'performance', 'window', 'document'],
      'no-restricted-syntax': ['error', { selector: "BinaryExpression[operator='**']", message: 'Use powi or pow from core/math.' }],
    },
  },
);
