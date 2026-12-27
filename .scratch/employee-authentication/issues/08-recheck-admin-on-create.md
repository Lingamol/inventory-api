# 08: Recheck the admin's rights before saving a new employee

**What to build:** An admin who is demoted, deactivated or logged out while their `POST /employees` request is in progress can no longer create an employee with it. Today the rights are checked only before the password is hashed, and hashing is asynchronous. A former admin can therefore still create an employee, even another admin whose password they know. `PUT /employees/:id/password` (ticket 07) already repeats the check in the transaction that saves the change. See `../spec.md`: "Access control", and user stories 24 and 26.

**Blocked by:** 07 (Let admins reset an employee's password)

**Status:** ready-for-agent

- [ ] If the calling admin is demoted while the password is being hashed, the response is `403 FORBIDDEN` and no employee is created
- [ ] If the calling admin is deactivated or their session ends while the password is being hashed, the response is `401 UNAUTHENTICATED` and no employee is created
- [ ] The repeated check and the insert happen in one transaction
- [ ] When the caller has lost their rights and the username is taken, the response is `401` or `403`, not `409 USERNAME_TAKEN`
- [ ] The repeated check is shared with the password reset, not duplicated
- [ ] `npm run admin:create` still works without a session
- [ ] Tests over HTTP cover demotion, deactivation and a session that ends during hashing, and fail without the fix
