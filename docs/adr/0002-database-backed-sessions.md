# Authenticate with database-backed sessions

Employees authenticate with a session stored in the SQLite database. Login creates the session and puts a random token in an `HttpOnly`, `SameSite=Strict` cookie; the database keeps only the SHA-256 hash of that token. We chose this because deleting the row revokes a session immediately, and reading a local SQLite file on each request is cheap.

A session lives for seven days from login and is never extended.

## Considered Options

- **Stateless signed tokens (JWT)**: need no database read, but cannot be revoked before they expire without a server-side list, which brings the state back.
- **Storing the raw token**: simpler to inspect, but a leaked database file or backup would contain usable sessions.

## Consequences

- Every authenticated request reads the database.
- An active employee is still logged out seven days after login.
- `SameSite=Strict` assumes that the frontend runs on the same site as the API. A frontend on another site would need a different cookie policy, CORS and separate CSRF protection.
