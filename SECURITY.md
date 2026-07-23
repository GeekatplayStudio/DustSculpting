# Security policy

## Supported versions

DustForge is an experimental project. Security updates are applied only to the
latest commit on `main`; older commits and forks are not maintained.

## Reporting a vulnerability

Please report suspected vulnerabilities privately through the repository’s
GitHub **Security** tab by creating a private security advisory. Include:

- affected commit or version
- reproduction steps or a proof of concept
- expected and observed behavior
- likely impact
- any suggested mitigation

Do not open a public issue for an undisclosed vulnerability. If private
reporting is unavailable, open a minimal issue asking the maintainers for a
private contact method without including vulnerability details.

Maintainers should acknowledge a report as soon as practical, validate its
scope, prepare a fix, and coordinate disclosure with the reporter.

## Security considerations

- The current particle model and history remain in browser memory.
- No sculpting data is sent to a backend by the implemented product flow.
- Optional OpenAI Sites identity must be validated server-side through the
  provided header helpers; client claims are not trusted.
- Future D1 routes must validate input, enforce authorization, and avoid
  returning implementation details.
- Forwarded host values used for metadata are restricted to a safe hostname
  pattern.
- Dependency changes must retain a clean `npm audit` result.

Never commit API keys, GitHub tokens, Cloudflare credentials, `.env` files, or
local Wrangler state.
