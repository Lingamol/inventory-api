# 04: Let admins create and list employees

**What to build:** An admin creates employees with a username, an initial password and a role, and sees everyone in a list. The new employee can log in right away. Storekeepers cannot do either. See `../spec.md`: "Access control", "API contract".

**Blocked by:** 02 (Log in and protect every route by default)

**Status:** ready-for-agent

- [ ] `POST /employees` returns `201` with the new active employee, who can then log in and sees their role in `GET /auth/me`
- [ ] Both roles, `admin` and `storekeeper`, can be created; any other role gives `400 VALIDATION_ERROR`
- [ ] Usernames and passwords follow the same rules as in the admin creation command, and violations give `400 VALIDATION_ERROR`
- [ ] A taken username, in any letter case, gives `409 USERNAME_TAKEN`
- [ ] `GET /employees` returns all employees ordered by username, with `id`, `username`, `role` and `active`
- [ ] No response contains a password or password hash
- [ ] A storekeeper gets `403 FORBIDDEN` on every `/employees` endpoint; a request without a session gets `401`
- [ ] Admin-only access is declared explicitly where the endpoints are defined, and other endpoints stay open to any employee with a session
- [ ] The README describes the endpoints, roles and errors
