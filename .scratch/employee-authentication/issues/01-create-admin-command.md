# 01: Create an admin from the command line

**What to build:** The person who runs the server runs `npm run admin:create`, enters a username and a hidden password twice, and gets an admin stored in the database. This introduces employees, their first migration, and the username, password and hashing rules that later tickets reuse. See `../spec.md`: "Schema", "Passwords and usernames", "Admin creation command".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] A generated migration creates employees as described in the spec; it is still applied only with `npm run db:migrate`
- [ ] The command creates an active employee with the admin role, and can be run again to create another admin
- [ ] The username is converted to lower case and checked against the format rules; the password must be 12 to 128 characters
- [ ] The password is hidden while typed, entered twice, and cannot be passed as an argument or environment variable
- [ ] A taken username, in any letter case, is refused and the existing employee stays unchanged
- [ ] Invalid input, differing passwords, a taken username, an unmigrated database and a missing interactive terminal each give a clear message and a non-zero exit code
- [ ] The password is stored only as a salted `scrypt` hash together with its cost parameters; a test confirms that the database does not contain the password
- [ ] Tests call the function behind the command with given values and a temporary database that has the real migrations applied
- [ ] `GET /health` still works on an unmigrated database
- [ ] The README describes the command and the setup order: migrate, create the first admin, start
- [ ] No new packages are added
