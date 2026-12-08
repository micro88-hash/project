# Architecture

## Runtime boundaries

- The React frontend communicates only with the local REST API configured by `WEB_API_URL`.
- Electron loads packaged web assets in production and the Vite server only during development.
- The NestJS API owns validation and database access. MongoDB is never exposed to browsers or the desktop renderer.
- MongoDB stores application metadata. Redis prepares future BullMQ jobs. Large media remains in `storage/`.

## Frontend

The web application uses React, TypeScript, Vite, Tailwind CSS, shadcn-compatible component conventions, React Router, Zustand, TanStack Query, Axios, React Hook Form, Zod, and locally bundled icon packages. No remote font, image, JavaScript, or CSS source is required.

## Desktop

Electron uses `contextIsolation`, `nodeIntegration: false`, and a sandboxed renderer. The preload bridge exposes only `getConfig` and validated text-resource reads. Main-process window-open behavior denies external pages. The production window loads `resources/web/index.html`.

## API

The API uses `/api/v1` and Swagger at `/api/v1/docs`. Global validation rejects unknown properties and validates payload types. Health is available at `/api/v1/health`. Authentication persists user profiles, scrypt password hashes, expiring hashed session tokens, and onboarding/quiz results in MongoDB; other initial modules remain architectural placeholders.

## Storage

`LocalStorageAdapter` stores resources below a configured local root. An application module depends on the `StorageAdapter` interface, allowing a future cloud implementation to replace the local adapter without changing module APIs.
