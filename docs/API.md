# API

> The former server version. Since version 1.0 the web and PC apps do not use it: the tutor runs inside the app
> (see [ARCHITECTURE.md](ARCHITECTURE.md)).

All endpoints use `/api/v1`.

## Conventions

- JSON request and response bodies
- `GET` for reads and `POST`/`PUT`/`PATCH`/`DELETE` for mutations
- Validation through DTO-style class-validator rules
- Unknown properties rejected
- Errors include the HTTP status and descriptive NestJS response

## Health

`GET /api/v1/health`

```json
{
  "status": "ok",
  "timestamp": "2026-11-30T00:00:00.000Z",
  "mongodb": "connected"
}
```

## Authentication

The API stores normalized user profiles in the `users` collection and password hashes (scrypt) instead of plaintext passwords. Successful registration and login set an HttpOnly, SameSite=Lax session cookie; its server-side token hash is stored in `auth_sessions` and expires after seven days.

- `POST /api/v1/auth/register` — create an account from `name`, `username`, `email`, `phoneNumber`, and `password`; signs in the new account.
- `POST /api/v1/auth/login` — accepts `usernameOrEmail` and `password`.
- `GET /api/v1/auth/me` — returns the signed-in user from the session cookie.
- `POST /api/v1/auth/logout` — revokes the current session and clears the cookie.
- `PATCH /api/v1/auth/onboarding/progress` — saves the current quiz step and that step’s validated values, so progress can be restored after refresh.
- `POST /api/v1/auth/onboarding` — saves the user's learning preferences and English-check answers, computes the score on the API, then marks onboarding complete.

New accounts and accounts without a completed onboarding record are sent to `/start` at first sign-in. The next quiz steps use `/name`, `/personalPlan`, `/level`, `/how`, `/learningEfficiencyFocus`, `/why`, and `/goodHands1`. Usernames and email addresses are unique and case-insensitive. Password reset is not implemented.

## Swagger

Open `http://127.0.0.1:3001/api/v1/docs`.

## Initial routes

- `/api/v1/auth`
- `/api/v1/users`
- `/api/v1/courses`
- `/api/v1/episodes`
- `/api/v1/progress`
- `/api/v1/pronunciation`
- `/api/v1/health`

Authentication routes are implemented; the other initial routes remain placeholders until their schemas and behaviors are implemented.
