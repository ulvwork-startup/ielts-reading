# Accounts (Phase 10)

- Better Auth, email + password (`auth.ts`). Its user model is our `users` table (`modelName: "users"`, `name` → `displayName`) plus `role` (`student` | `teacher`, chosen at sign-up, checked in the `before` hook). Tables `session`, `account`, `verification` follow its core schema; change them only together with the Better Auth version.
- Server code gets the user only from `session.ts`: `currentUser()` (cached per request), `requireUser()` / `requireUserId()` (redirect to `/login`), `requireTeacher()` (students go home). Route handlers use `getAuth().api.getSession({ headers: req.headers })` and answer 401. Every Server Action re-checks the session itself.
- `src/proxy.ts` only redirects visitors without a session cookie (public: `/` (landing page when signed out), `/login`, `/signup`, `/signal-test`, `/offline`; API routes excluded). It is not the security check.
- Layout parts that read the session (`NavDue`, `NavUser`) must use `currentUser()`, never `require*`: they also render on `/login`, where a redirect would loop.
- Legacy data: the first student account to sign up takes over the old `local` learner (`claimLegacyData` in `src/db/accounts.ts`). Add new learner tables to `LEARNER_TABLES` there.
- Base URL is dynamic: localhost on any port plus `AUTH_ALLOWED_HOSTS` (comma-separated, e.g. a LAN address for phones in class). `BETTER_AUTH_SECRET` must be set outside development; a dev fallback is used otherwise. E2E sets its own test secret in `playwright.config.ts`.
- After sign-in, sign-up and sign-out, `AuthForm` / `SignOutButton` do a full page load (`window.location.replace`), not `router.replace`: the client router can hold a cached redirect to `/login`, and a full load also clears cached pages on a shared classroom device. The form uses `onSubmit` (a form `action` resets the fields, wiping the email after a wrong password). Covered by `e2e/auth.spec.ts`.
- Rate limit for `/sign-up/email` and `/sign-in/email` is raised to 60 per minute per IP: a whole class signs up from one school IP (the default 3 per 10 s broke that).
- `/login` and `/signup` go through `AuthGate`: when someone is already signed in they show who (name, email, role) with "Continue" / "Sign out to use another account" instead of the form. Signing up while signed in used to switch accounts silently. The header shows a Student/Teacher badge for everyone.
- Form errors by code: `USER_ALREADY_EXISTS*` → "already exists" + link to sign in; `INVALID_EMAIL_OR_PASSWORD` → "Email or password is wrong". "Show password" toggle on both forms.
- No email reset yet: `setPassword` (`admin.ts`, tested) behind `npm run auth:set-password`.
- Scripts can call `createAuth(db).api.signUpEmail(...)` directly (demo seed, DB tests).
