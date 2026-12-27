# 03: Limit failed login attempts

**What to build:** After five failed logins for one username within 15 minutes, further attempts are refused for 15 minutes, so that passwords cannot be guessed quickly. See `../spec.md`: "Login attempt limit".

**Blocked by:** 02 (Log in and protect every route by default)

**Status:** ready-for-agent

- [ ] The first five failures within 15 minutes return `401`; after that every attempt returns `429 TOO_MANY_ATTEMPTS` with a `Retry-After` header, even with the correct password
- [ ] Login works again once 15 minutes have passed since the fifth failure
- [ ] Failures older than 15 minutes do not count
- [ ] A successful login clears the count
- [ ] Attempts are counted per normalized username, so letter case does not bypass the limit and other usernames are not affected
- [ ] Usernames that do not exist are limited in the same way
- [ ] Parallel requests cannot get more than five wrong passwords checked
- [ ] Entries that no longer matter are removed, so that memory use does not grow without bound
- [ ] Existing sessions keep working while the username is locked
- [ ] Tests change the clock with the test runner's fake time
- [ ] The README describes the limit and its error
