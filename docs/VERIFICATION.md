# Verification Record

Run from a clean checkout with Node.js 20 or newer:

```sh
npm ci
npm test
npm run check
npm run build
npm run smoke
npm run package:smoke
```

The CI workflow runs `npm ci` followed by `npm run release:check`, which covers
`npm run check`, `npm test`, `npm run build`, `npm run smoke`, and
`npm run package:smoke`.
