# API

The web and PC apps use `health`, `auth` (without `onboarding`) and `progress`; how, is in
[ARCHITECTURE.md](ARCHITECTURE.md#account-and-saved-progress). The rest is from the version before 1.0.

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

The API stores normalized user profiles in the `users` collection and password hashes (scrypt) instead of plaintext passwords. Successful registration and login set an HttpOnly, SameSite=Lax session cookie; its server-side token hash is stored in `auth_sessions` and expires seven days after the last use.

- `POST /api/v1/auth/register` — create an account from `name`, `username`, `email`, `phoneNumber`, and `password`; signs in the new account.
- `POST /api/v1/auth/login` — accepts `usernameOrEmail` and `password`.
- `GET /api/v1/auth/me` — returns the signed-in user from the session cookie.
- `POST /api/v1/auth/logout` — revokes the current session and clears the cookie.
- `PATCH /api/v1/auth/onboarding/progress` — saves the current quiz step and that step’s validated values, so progress can be restored after refresh.
- `POST /api/v1/auth/onboarding` — saves the user's learning preferences and English-check answers, computes the score on the API, then marks onboarding complete.

Usernames and email addresses are unique and case-insensitive. Password reset is not implemented.

## Progress

Both need the session cookie; without it the answer is 401.

- `GET /api/v1/progress?after=<revision>` — what was saved after this revision (0: everything), the oldest first:
  `{ "changes": [{ "kind": "word_progress_info", "key": "7", "data": { … } }], "revision": 12, "more": false }`.
  `data` is `null` for a deleted row. With `more: true` ask again with the new `revision`.
- `POST /api/v1/progress` with `{ "base": 12, "changes": [ … ] }` — saves up to 500 rows and answers `{ "revision": 13 }`.
  `base` is the last revision that the device knows. When another device saved since, the answer is 409: load first.

`data` is a flat object of texts, numbers and `null`. A request can have 8 MB.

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

`auth`, `progress` and `health` are implemented; the other initial routes are placeholders.
