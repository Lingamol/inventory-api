# 07: Let admins reset an employee's password

**What to build:** An admin sets a new password for an employee who has forgotten theirs. The employee can log in with it immediately, and everyone who used the old password is logged out. See `../spec.md`: "Login attempt limit", "API contract".

**Blocked by:** 03 (Limit failed login attempts), 04 (Let admins create and list employees)

**Status:** ready-for-agent

- [ ] `PUT /employees/:id/password` with a valid `password` returns `204`
- [ ] Afterwards the new password works for login and the old one does not
- [ ] All of the employee's sessions end; this also applies to admins who reset their own password this way
- [ ] The password change and the removal of sessions happen in one transaction
- [ ] A login with the old password that races with the reset leaves no valid session
- [ ] An employee locked by failed attempts can log in immediately after the reset
- [ ] Resetting a deactivated employee's password does not activate them
- [ ] A password that breaks the rules or an invalid id gives `400 VALIDATION_ERROR`; an unknown id gives `404 EMPLOYEE_NOT_FOUND`
- [ ] A storekeeper gets `403 FORBIDDEN`
- [ ] The README describes the endpoint and its errors
