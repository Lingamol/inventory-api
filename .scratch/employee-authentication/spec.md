# Employee authentication

Status: ready-for-agent

Terms follow `GLOSSARY.md`. Sessions follow ADR-0002, database access follows ADR-0001.

## Problem Statement

Anyone who can reach the Inventory API can use every endpoint it has. The shop is about to get inventory endpoints, and there is no way to tell who is calling, to limit access to the people who work there, or to withdraw access from someone who has left. If protection has to be added to each endpoint by hand, sooner or later one will be forgotten and stay open.

## Solution

Employees log in with a username and password and get a session that lasts seven days. Everything except the health check and login requires a session, and that applies automatically to every endpoint added later.

Employees have one of two roles. Storekeepers work with the inventory. Admins also manage employees: they create them, change their role, deactivate them and reset their passwords. The first admin is created on the server with an interactive command. There is no public registration.

## User Stories

### Logging in and out

1. As an employee, I want to log in with my username and password, so that I can use the API.
2. As an employee, I want my username to work in any letter case, so that a capital letter does not stop me from logging in.
3. As an employee, I want to stay logged in for seven days, so that I do not have to log in on every visit.
4. As an employee, I want to be logged in on several devices at once, so that I can move between a phone and a computer.
5. As an employee, I want to log out on one device without affecting the others, so that I can leave a shared computer safely.
6. As an employee, I want to see who I am logged in as and what my role is, so that a frontend can show the right screens after a page reload.
7. As an employee, I want a clear response when my session has ended, so that a frontend can send me to the login form.
8. As an employee, I want a failed login to say that the credentials are wrong, so that I know to try again.
9. As an employee, I want to be told when I have made too many attempts and how long to wait, so that I do not keep trying in vain.

### Managing my own password

10. As an employee, I want to change my own password, so that the admin who created me no longer knows it.
11. As an employee, I want the change to require my current password, so that someone using my unlocked device cannot take over my access.
12. As an employee, I want a password change to end my sessions on other devices, so that a stolen session stops working.
13. As an employee, I want to stay logged in on the device where I changed my password, so that I can continue working.
14. As an employee, I want to use a long passphrase without composition rules, so that I can choose something I remember.

### Managing employees

15. As the person who runs the server, I want to create the first admin with an interactive command, so that the system can be used without public registration.
16. As the person who runs the server, I want the password hidden while I type it and confirmed by a second entry, so that it is not exposed or mistyped.
17. As the person who runs the server, I want to create another admin even if one exists, so that I can recover when the only admin has forgotten their password.
18. As the person who runs the server, I want the command to refuse a taken username and leave the existing employee unchanged, so that I cannot overwrite someone by mistake.
19. As the person who runs the server, I want a clear message when the database has not been migrated, so that I know what to do.
20. As an admin, I want to create an employee with a username, an initial password and a role, so that a new colleague can start working.
21. As an admin, I want to be told when a username is taken, so that I can choose another.
22. As an admin, I want to list all employees with their role and whether they are active, so that I can see who has access.
23. As an admin, I want to change an employee's role, so that their rights follow their duties.
24. As an admin, I want a role change to apply immediately, so that former admins lose their rights at once.
25. As an admin, I want to deactivate an employee, so that someone who has left can no longer log in.
26. As an admin, I want deactivation to end all of that employee's sessions immediately, so that they lose access at once.
27. As an admin, I want deactivated employees to stay on record, so that later inventory history can still refer to them.
28. As an admin, I want to activate a deactivated employee again, so that a returning colleague keeps their record.
29. As an admin, I want to set a new password for an employee, so that I can help someone who has forgotten theirs.
30. As an admin, I want a password reset to end all of that employee's sessions, so that whoever had the old password is logged out.
31. As an admin, I want a password reset to lift the employee's login lockout, so that they can log in immediately.
32. As an admin, I want the API to refuse to deactivate or demote the last active admin, so that there is always someone who can manage employees.

### Protecting the API

33. As the shop owner, I want every endpoint except the health check and login to require a session, so that strangers cannot reach inventory data.
34. As a developer, I want a new endpoint to be protected without any extra step, so that forgetting something does not leave it open.
35. As a developer, I want to restrict an endpoint to admins explicitly, so that the restriction is visible where the endpoint is defined.
36. As a storekeeper, I want a distinct response when I lack the rights, so that I can tell it apart from an ended session.
37. As the shop owner, I want password guessing to be slowed down, so that a weak password is not found quickly.
38. As the shop owner, I want failed logins not to reveal which usernames exist, so that attackers learn nothing from them.
39. As the shop owner, I want unknown routes to look the same as protected ones to strangers, so that the API does not reveal its routes.
40. As the shop owner, I want a leaked database file to contain neither passwords nor usable session tokens, so that a leak does not give direct access.
41. As an operator, I want the health check to work without a session, so that monitoring needs no credentials.
42. As an operator, I want to turn off the HTTPS-only cookie setting, so that the API can run on a local network without HTTPS.
43. As a client developer, I want malformed requests to get a client error in the existing error format, so that I can tell my mistake from a server fault.

## Implementation Decisions

### Access control

- One authentication check runs before all routes except `GET /health` and `POST /auth/login`. Only these two method and path pairs are public.
- Without a valid session, everything else returns `401`, including unknown routes. With a valid session, an unknown route still returns `404`.
- The authentication check runs before the request body of a protected route is parsed.
- By default an endpoint is open to any employee with a session. Admin-only is declared explicitly and returns `403` to a storekeeper. All `/employees` endpoints are admin-only.
- The employee and their role are read from the database on every request. A session is valid only if it has not expired and its employee is active.

### Schema

- **employees**: integer id, unique username stored in lower case, password hash, role (`admin` or `storekeeper`), active flag, creation time.
- **sessions**: SHA-256 hash of the token as the key, reference to the employee, expiry time, creation time.
- The role is a column on employees. There are no role or permission tables.
- The schema ships as a generated migration. It is applied manually, as today.

### Sessions and cookie

- The token is at least 32 bytes from a cryptographically secure generator. The raw token exists only in the cookie.
- The session expires exactly seven days after login and is never extended. The cookie has the same lifetime.
- The cookie is named `session` and is `HttpOnly`, `SameSite=Strict`, `Path=/`, and `Secure` by default.
- New setting `COOKIE_SECURE` accepts `true` or `false` and defaults to `true`. Any other value stops the start with an error, like the existing settings. The app factory receives this setting from its caller.
- Each login creates a new session and leaves existing ones alone.
- An expired session is always rejected. Expired rows are deleted on each successful login; there is no background timer.

### Passwords and usernames

- Passwords are hashed with the asynchronous `scrypt` from Node.js, with a random salt per password. The cost parameters follow the current OWASP recommendation and are stored with the hash, so that they can be raised later. Hashes are compared in constant time.
- Passwords are 12 to 128 characters long, with no composition rules.
- Usernames are 3 to 32 characters from `a-z`, `0-9`, `.`, `_` and `-`. Input is converted to lower case before it is checked. A username cannot be changed.
- Passwords, password hashes and tokens never appear in responses or logs.
- After a password has been verified, the change that depends on it checks the employee's current state again, because verification is asynchronous. A login that races with a deactivation or password change must not leave a valid session behind.

### Login attempt limit

- Failed attempts are counted in memory per normalized username, including usernames that do not exist.
- After five failures within 15 minutes, further attempts return `429` with a `Retry-After` header until 15 minutes have passed since the fifth failure. This applies to the correct password too.
- A successful login clears the count. So does a password reset by an admin.
- A wrong current password in `PUT /auth/password` counts towards the same limit, and a locked username gets `429` there too.
- An attempt is counted before the password is verified, so that parallel requests cannot exceed the limit.
- Entries that no longer matter are removed, so that memory use does not grow without bound.

### API contract

An employee in a response has `id`, `username`, `role` and `active`.

| Endpoint | Access | Request | Success |
| --- | --- | --- | --- |
| `POST /auth/login` | public | `username`, `password` | `200` with the employee, sets the cookie |
| `POST /auth/logout` | any employee | none | `204`, deletes the current session and clears the cookie |
| `GET /auth/me` | any employee | none | `200` with the employee |
| `PUT /auth/password` | any employee | `currentPassword`, `newPassword` | `204`, ends the employee's other sessions |
| `POST /employees` | admin | `username`, `password`, `role` | `201` with the employee |
| `GET /employees` | admin | none | `200` with an array of all employees, including deactivated ones, ordered by username |
| `PATCH /employees/:id` | admin | `role` and/or `active` | `200` with the employee |
| `PUT /employees/:id/password` | admin | `password` | `204`, ends all of the employee's sessions |

Errors use the existing JSON format:

| Status | Code | When |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Malformed JSON, or a missing, unknown or invalid field or id |
| `401` | `UNAUTHENTICATED` | No valid session |
| `401` | `INVALID_CREDENTIALS` | Unknown username, wrong password or deactivated employee at login; wrong current password |
| `403` | `FORBIDDEN` | A storekeeper calls an admin-only endpoint |
| `404` | `EMPLOYEE_NOT_FOUND` | No employee with this id |
| `409` | `USERNAME_TAKEN` | The username exists, including on a deactivated employee |
| `409` | `LAST_ADMIN` | The change would leave no active admin |
| `413` | `PAYLOAD_TOO_LARGE` | The request body exceeds the parser's limit |
| `429` | `TOO_MANY_ATTEMPTS` | The attempt limit is reached |

- The three login failures return identical responses. A login for an unknown username still performs a password hash, so that response time does not reveal it.
- Login checks only that both fields are non-empty strings within the maximum lengths. A username that breaks the format rules is simply an unknown one.
- Input is validated by hand, without a new dependency.
- The error handler currently answers every error with `500`. It will answer body parser errors with the matching client error, and everything else with `500` as now.
- The last-admin check and the change it guards happen in one transaction. Deactivation and the removal of sessions also happen in one transaction, and so do a password change and the removal of sessions.
- An admin may change themselves, subject to the last-admin rule. If they reset their own password through `/employees`, all their sessions end.

### Admin creation command

- `npm run admin:create` asks for a username and for a password, entered twice and hidden. It applies the same rules as the API.
- It always creates a new employee with the admin role and never changes an existing one.
- It exits with a non-zero code and a clear message when the input is invalid, the passwords differ, the username is taken, the database is not migrated or no interactive terminal is available.
- The password cannot be passed as an argument or environment variable.
- The terminal prompts are a thin layer over a function that creates the admin from given values.

### Dependencies and documentation

- No new packages, neither for cookies nor for hashing, validation or rate limiting.
- The README documents the new endpoints, errors, setting and command, and the setup order: migrate, create the first admin, start. The example environment file gets the new setting.

## Testing Decisions

A good test describes what a client can observe: status, body, cookie and the effect on later requests. It does not check internal calls or read tables to confirm a result that the API can show.

Two seams:

1. **HTTP requests against the app factory with a real temporary SQLite database.** This existing seam covers almost everything. Prior art: the health endpoint tests, which use supertest and the temporary directory helper. Tests apply the real migrations to the temporary database, which also checks the migrations.
2. **The function behind the admin creation command**, called with given values and a temporary database. A test then logs in over HTTP as the created admin. The terminal prompts are checked by hand.

The new setting is tested next to the existing configuration tests, in the same style.

Rules for these tests:

- Session expiry and the attempt limit are tested by changing the clock with the test runner's fake time, not by waiting or by adding a clock parameter.
- The default protection is tested with an unknown route: `401` without a session, `404` with one.
- One exception to observing only over HTTP: a test reads the database to confirm that neither the password nor the raw token is stored.
- Security behaviour gets explicit tests: identical login failures, session removal after deactivation and password changes, immediate effect of a role change, the last-admin rule, parallel login attempts, and cookie attributes with the setting on and off.

## Out of Scope

- Public registration and invitations.
- Password recovery by email, and email addresses in general.
- Forced password change at first login.
- Roles beyond admin and storekeeper, and configurable permissions.
- Deleting employees and changing usernames.
- Listing sessions, or ending one session on another device.
- Multi-factor authentication and single sign-on.
- CORS and a frontend on another site.
- An audit log of logins and employee changes.
- Attempt limits per IP address, and limits that survive a restart.
- Inventory endpoints.

## Further Notes

- The attempt limit has accepted drawbacks: it resets when the server restarts, and an outsider can lock someone's login for 15 minutes by failing on purpose.
- Until an employee changes their initial password, the admin who set it knows it.
- With `Secure` on, a browser does not keep the cookie over plain HTTP. Some browsers make an exception for `localhost`, others do not, so local development may need `COOKIE_SECURE=false`.
- The health check must keep working on a database that has not been migrated.
