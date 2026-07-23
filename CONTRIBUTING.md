# Contributing

Thanks for helping improve DustForge.

## Before you start

For substantial behavior or architecture changes, open an issue describing the
problem, proposed outcome, and user impact. Small fixes and documentation
improvements can go directly to a pull request.

By contributing, you confirm that you have the right to submit the work. No
separate contributor license agreement is currently required.

## Development workflow

1. Fork or clone the repository.
2. Create a focused branch from `main`.
3. Install dependencies with `npm install`.
4. Make one coherent change.
5. Update documentation and tests when behavior changes.
6. Run the quality checks.
7. Open a pull request with a clear summary and validation notes.

```bash
npm run lint
npm test
npm audit
```

The lint, production build, smoke test, and dependency audit must pass.

## Pull request guidance

Keep pull requests reviewable and include:

- what changed and why
- user-visible impact
- screenshots or a short recording for visual changes
- performance implications for rendering changes
- checks run and their results
- known limitations or follow-up work

Do not commit generated `dist/`, `.next/`, local Wrangler state, credentials, or
unrelated formatting changes.

## Style

- Use TypeScript for application code.
- Keep types explicit at boundaries.
- Prefer small named helpers for reusable calculations.
- Clean up browser listeners, observers, timers, and animation frames.
- Preserve accessible labels and keyboard behavior.
- Document prototype-only UI and avoid presenting simulated infrastructure as
  production behavior.

## Reporting security issues

Do not disclose a vulnerability in a public issue. Follow
[SECURITY.md](SECURITY.md) instead.
