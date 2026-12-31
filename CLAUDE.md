# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with
code in this repository.

## Project Overview

- React-based rich text editor using Lexical
- Accessibility-focused implementation with ARIA attributes
- i18n support via react-i18next

## Commands

- Install: `npm install` (run `bash scripts/bootstrap.sh` first on a fresh clone
  — it installs trufflehog/osv-scanner/semgrep/lychee/actionlint/shellcheck via
  Homebrew).
- Change the lockfile: npm 10 ignores `min-release-age`, so add
  `--before=<date 7 days ago>` to the command; `.npmrc` has the details.
- Start dev server: `npm start`
- Build package: `npm run build`
- Analyze bundle: `npm run build:analyze` (writes `reports/bundle-stats.html`)
- Run tests: `npm test`
- Run tests with watch: `npm run test:watch`
- Smoke-test the built bundles: `npm run test:dist` (needs `npm run build` first
  — it mounts the real `dist/` ESM and CJS artifacts in jsdom, which the source
  suite cannot do)
- Lint code: `npm run lint` (JS), `npm run lint:css`, `npm run lint:md`
- Lint workflows: `npm run lint:workflows` (`scripts/lint-workflows.sh`:
  actionlint, or a YAML-parse fallback without it). `pr-check.yml` calls the
  same script, so the check runs locally before a push.
- Format: `npm run format`
- Check bundle size: `npm run size`
- Full local gate: `npm run check:all` (runs check + workflow lint + test +
  build + dupes + size + license + audit + secrets)

## Tooling

- ESLint flat config in `eslint.config.mjs` — includes react, sonarjs, security,
  unicorn, import-x, promise, n, jsdoc, no-secrets. Structural rules
  (complexity, max-depth, cognitive-complexity) are **warnings** so pre-existing
  code smell doesn't block new work; the errors tier is reserved for correctness
  and security.
- Babel presets live **only** in `babel.config.js` — never re-declare them in
  `rollup.config.js`'s `babel()` options. Babel merges same-named presets and
  the programmatic options win, so repeating `@babel/preset-react` there
  silently drops `runtime: 'automatic'` and compiles the bundles to a bare
  `React.createElement` with nothing bound in scope (issue #80).
- Prettier config in `.prettierrc.json` (note: MD049 in
  `.markdownlint-cli2.jsonc` aligns with Prettier's default underscore
  emphasis).
- Stylelint a11y rules are set to `severity: warning` for the same reason as
  ESLint.
- Husky hooks: `pre-commit` (lint-staged + trufflehog), `commit-msg`
  (commitlint), `pre-push` (`npm run check`, plus `npm run lint:workflows` when
  actionlint is installed), `post-merge` (audit on lockfile change).

## Git Workflow

This project follows **Git Flow**. You MUST adhere to this branching strategy:

- **`main`** — Production-ready code only. Never commit directly to main.
- **`develop`** — Integration branch. All feature work merges here first.
- **`feature/*`** — Branch off `develop` for new work. Name:
  `feature/<issue#>-<short-description>` (e.g.,
  `feature/7-repo-standardization`).
- **`hotfix/*`** — Branch off `main` for urgent production fixes. Merge back
  into both `main` and `develop`.
- **`release/*`** — Branch off `develop` when preparing a release. Merge into
  both `main` and `develop`.

### Rules

1. Always create a feature branch off `develop` before making changes.
2. Never push directly to `main` or `develop` — always use pull requests.
3. PR target for features: `develop`. PR target for hotfixes: `main`.
4. Delete feature branches after merging.

## Code Style Guidelines

- Use functional React components with hooks
- Import order: React/core libraries → third-party → local files
- File/component naming: PascalCase for components, camelCase for utilities
- Use destructuring for props and state
- Maintain accessibility features (ARIA roles, labels, keyboard support)
- Error handling: Use try/catch for async operations
- Ensure proper aria-\* attributes on interactive elements
- Follow i18n patterns using react-i18next's useTranslation hook
- Always provide alt text for images and proper ARIA attributes

## Reviewing PRs

Whenever I ask to review a PR (pull request), use the `pr-review` skill.

## axe-core is banned

**`axe-core` must never be used in this project — directly or transitively.**

- Do not add `axe-core` or any `@axe-core/*` package.
- Do not add any dependency that pulls in `axe-core` transitively — this
  includes `eslint-plugin-jsx-a11y`, `lighthouse` / `@lhci/cli`, `pa11y`,
  `@storybook/addon-a11y`, `jest-axe`, `cypress-axe`, and similar.
- Before adding any new dependency, verify with `npm ls axe-core` that it does
  not introduce axe-core into the tree. If it does, do not add it.
- Use `@afixt/a11y-assert` for accessibility checks instead.

The ban is enforced, not just documented:

- The `overrides` entry in `package.json` maps `axe-core` to an empty stub
  package, so even a transitive request resolves to nothing installable.
- `npm run security:banned-deps` (in `check:all`, `security`, and the
  `Banned Dependencies` CI job) fails and names the dependency chain that
  requested it — the override alone would only produce a confusing runtime
  breakage in whichever tool wanted axe-core.
- `npm run check:no-axe` (`scripts/check-no-axe.mjs`, #158; part of
  `npm run check`, so of the pre-push hook, and a step in CI's lint job) reads
  `package-lock.json` and `package.json` only — no network, no `node_modules`.
  It fails if any `axe-core` or `@axe-core/*` lockfile entry (matched by install
  path, by real name under an npm alias, or by tarball) is anything other than
  the `empty-npm-package` alias — a registry tarball, git or `file:` source, a
  bundled copy, or an entry with no `resolved` all fail (dropping the override
  produces the first) — or if `package.json` declares `axe-core`, `@axe-core/*`,
  `jest-axe`, `@types/jest-axe`, `vitest-axe`, `cypress-axe`, `axe-playwright`
  or `axe-puppeteer` in any dependency field, under its own name or as an `npm:`
  alias. It exits 2, never 0, when it cannot read either file or the lockfile
  has no `packages` map. An `axe-core` entry aliased to `empty-npm-package` is
  the override working and passes; it still means something requests axe-core,
  and `npm ls axe-core` shows what.

To ban another package, add it to `BANNED` in `scripts/check-banned-deps.mjs`
and add a matching `overrides` entry.

## CI policy: no scheduled GitHub Actions

**No GitHub Actions workflow in this repository may use a `schedule:` (cron)
trigger, and no scheduled workflow that has been removed may be added back.**
This is a standing constraint, not a default to be traded away for convenience.

A timer-triggered check reports a problem hours or days after it entered the
codebase, attributes it to no one, and gets ignored. The same check run against
a pull request blocks the defect at the point of introduction.

### Rules

- No `on: schedule:` and no `- cron:` in any file under `.github/workflows/`.
- No `.github/dependabot.yml` — Dependabot is a scheduled updater and is covered
  by this policy (removed in #98). Dependabot **security alerts** and
  **automated security fixes** are switched off at the repository level too —
  verified by API on 2026-08-16.
- Dependabot's one real job here — refreshing the SHA-pinned action references —
  is owned by the `Action Pin Freshness` job in `security.yml`
  (`npm run security:action-pins` locally). It is `workflow_dispatch` only:
  dispatch it periodically; a red run means an upstream tag moved, usually to
  ship a fix.
- Every check a scheduled job would have performed runs in the pull-request
  pipeline instead, or as an explicit `workflow_dispatch` sweep when it reports
  upstream drift that no pull request should block on.
- `workflow_dispatch` is allowed. A manual, on-demand run is not a scheduled
  run.
- Event-driven triggers (`push`, `pull_request`, `release`,
  `repository_dispatch`, `workflow_call`) are allowed and preferred.
- Genuinely periodic _product_ work — batch jobs, data pipelines, report
  generation — does not belong in GitHub Actions at all. Run it on real
  infrastructure with its own scheduler, alerting, and retries.

### If you think you need an exception

You do not add the cron. Raise it with the repository owner first.
