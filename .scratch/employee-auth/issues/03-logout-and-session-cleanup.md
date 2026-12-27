# 03: Log out and clean up sessions

**What to build:** An Employee can log out on one device and stay signed in on the others. Sessions that are no longer needed do not stay in the database. See the [spec](../spec.md), section "Sessions".

**Blocked by:** 02: Log in and require authentication by default.

**Status:** ready-for-agent

- [ ] `POST /auth/logout` returns 204, deletes the current session and clears the cookie.
- [ ] After logout, the old token returns 401, even when it is sent again by hand.
- [ ] Logout does not affect other sessions of the same Employee.
- [ ] Logout without a session returns 401 `UNAUTHENTICATED`.
- [ ] A successful login deletes the session whose token came with the request. Sessions on other devices keep working.
- [ ] A failed login does not delete the session that came with the request.
- [ ] A successful login deletes all expired sessions of all Employees, and no other sessions.
- [ ] The README describes logout.
