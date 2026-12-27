# 05: Change an employee's role and deactivate them

**What to build:** An admin changes an employee's role, deactivates someone who has left, and activates them again if they return. Each change applies immediately, and the last active admin is protected. See `../spec.md`: "Access control", "API contract".

**Blocked by:** 04 (Let admins create and list employees)

**Status:** ready-for-agent

- [ ] `PATCH /employees/:id` accepts `role`, `active` or both, and returns `200` with the employee
- [ ] A role change applies to the employee's next request in an existing session, without a new login
- [ ] Deactivation ends all of the employee's sessions immediately, and login then gives the same `401 INVALID_CREDENTIALS` as a wrong password
- [ ] A login that races with deactivation leaves no valid session
- [ ] A deactivated employee stays in `GET /employees`, and their username stays taken
- [ ] A reactivated employee can log in with the same password; their old sessions stay ended
- [ ] Demoting or deactivating the last active admin gives `409 LAST_ADMIN` and changes nothing; deactivated admins do not count as active
- [ ] An admin can demote or deactivate themselves while another active admin exists
- [ ] The last-admin check, the change and the removal of sessions happen in one transaction
- [ ] An unknown id gives `404 EMPLOYEE_NOT_FOUND`; an invalid id, an empty body and unknown or invalid fields give `400 VALIDATION_ERROR`
- [ ] A storekeeper gets `403 FORBIDDEN`
- [ ] The README describes the endpoint and its errors
