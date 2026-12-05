# Node.js support

The package supports Node.js 20 and newer (`engines.node` is `>=20`). CI exercises the current compatibility matrix of Node.js 20, 22, 24, and 25 on pull requests and pushes to `main` and `release-candidate/**`. The engine range is the install-time minimum, while the CI matrix is the set of runtime versions actively verified; a matrix entry is not an upper bound. New even-numbered LTS releases should be added to CI when adopted, and the matrix should be reviewed when a new Node.js major ships.

To verify locally on a supported Node.js version, run:

```sh
npm ci
npm run release:check
```

CI runs `bash scripts/validate.sh` and `npm run release:check` for every matrix entry. Keep `.github/workflows/ci.yml`'s `node-version` matrix at Node 20 or newer so it remains consistent with `package.json`'s engine minimum. The matrix versions document tested compatibility, not a claim that intermediate or future versions have been tested.
