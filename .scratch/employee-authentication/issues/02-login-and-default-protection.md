# 02: Log in and protect every route by default

**What to build:** An employee logs in with a username and password, sees who they are, and logs out. Everything except `GET /health` and `POST /auth/login` requires a session, including any endpoint added later. See `../spec.md`: "Access control", "Sessions and cookie", "API contract", and ADR-0002.

**Blocked by:** 01 (Create an admin from the command line)

**Status:** ready-for-agent

- [ ] A generated migration creates sessions as described in the spec
- [ ] `POST /auth/login` returns `200` with the employee and sets the `session` cookie; the username works in any letter case
- [ ] `GET /auth/me` returns the current employee
- [ ] `POST /auth/logout` returns `204`, clears the cookie and ends only the current session; the old token then gets `401`, while a session on another client keeps working
- [ ] Without a valid session, every other method and path returns `401 UNAUTHENTICATED`, including unknown routes; with a session, an unknown route returns `404`
- [ ] A protected route rejects a request without a session before it parses the body
- [ ] `GET /health` works without a session
- [ ] A session stops working seven days after login and is not extended by use; expired rows are deleted on each successful login
- [ ] An unknown username, a wrong password and a deactivated employee give identical `401 INVALID_CREDENTIALS` responses, and each of them performs a password hash
- [ ] The employee's current state is checked again after the password is verified and before the session is created
- [ ] The cookie is `HttpOnly`, `SameSite=Strict`, `Path=/`, lasts seven days, and is `Secure` unless `COOKIE_SECURE=false`
- [ ] `COOKIE_SECURE` defaults to `true`, and any value other than `true` or `false` stops the start with an error; this is tested with the other configuration tests
- [ ] The database keeps only the SHA-256 hash of the token; a test confirms that the raw token is not stored
- [ ] Malformed JSON and missing, unknown or invalid fields give `400 VALIDATION_ERROR`; an oversized body gives `413 PAYLOAD_TOO_LARGE`; unexpected errors still give `500`
- [ ] A test logs in over HTTP as an admin created by the function from ticket 01
- [ ] The README and the example environment file describe the new endpoints, errors and setting
- [ ] No new packages are added
