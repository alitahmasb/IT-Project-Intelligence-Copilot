# Google AI Studio preview backend

This is a minimal Bun-compatible process entry point so a runner that executes
`bun install` from the repository root has a valid root `package.json` and a
startable service. It currently exposes only `GET /health`; it is not the
product API and does not connect to Gemini, SQL Server, Outlook, or project
data.

The product architecture remains .NET Core for the API/backend (ADR-002) and
Python for AI services (ADR-004). Treat this Bun server as a preview/bootstrap
adapter only; do not move product business logic into it without an approved
architecture decision.

## Requirements

- Bun 1.x
- Development-only dependencies (`@types/bun` and TypeScript) are installed by `bun install`; the server has no runtime package dependencies.
- No API credentials are required.
- Optional `PORT` environment variable (default `3000`, range `1`–`65535`).

## Run

From the repository root:

```sh
bun install
bun run dev
```

For a non-watch run, use `bun run start`. The health endpoint returns
`{"status":"ok"}`. Other paths return HTTP 404. Set the Google AI Studio
backend working directory to the repository root so `bun install` finds
`package.json`.

Run `bun run check` to type-check the server without starting it.

## Scope and next integration gate

Before adding chat, Gemini API access, persistence, or project endpoints,
approve the backend/runtime boundary, authentication, API contract, secret
management, and data authorization. Never commit an API key; inject one through
the platform's approved secret mechanism when an AI integration is implemented.
