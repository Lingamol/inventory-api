# 06: Let employees change their own password

**What to build:** Any employee replaces their password by giving the current one. They stay logged in where they made the change, and their other sessions end. See `../spec.md`: "Passwords and usernames", "Login attempt limit", "API contract".

**Blocked by:** 03 (Limit failed login attempts)

**Status:** ready-for-agent

- [ ] `PUT /auth/password` with the correct `currentPassword` and a valid `newPassword` returns `204`
- [ ] Afterwards the new password works for login and the old one does not
- [ ] The current session keeps working, and all other sessions of the employee end
- [ ] The password change and the removal of sessions happen in one transaction
- [ ] A login with the old password that races with the change leaves no valid session
- [ ] The employee's current state is checked again after the current password is verified and before the new one is saved
- [ ] A wrong current password gives `401 INVALID_CREDENTIALS`, changes nothing, and keeps the current session
- [ ] Wrong current passwords and failed logins count towards one limit; a locked username gets `429 TOO_MANY_ATTEMPTS` here too
- [ ] A new password that breaks the rules gives `400 VALIDATION_ERROR`
- [ ] The README describes the endpoint and its errors
