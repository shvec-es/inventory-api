# 06: Set an Employee's password

**What to build:** An Admin sets a new password for an Employee who forgot theirs. The old password and all sessions of that Employee stop working. See the [spec](../spec.md), sections "Sessions", "Passwords and input" and "API contract".

**Blocked by:** 04: Register and list Employees.

**Status:** done

- [x] `PUT /employees/:id/password` returns 204. The new password works for login, and the old one does not.
- [x] The change deletes all sessions of that Employee, and nobody else's, in the same transaction.
- [x] A login with the old password that is in progress during the change does not get a session.
- [x] An Admin can set another Admin's password.
- [x] An Admin can set their own password. Their current session ends, and they must log in again.
- [x] Setting a password does not change whether the Employee is active.
- [x] A password shorter than 12 or longer than 128 characters, an unknown field or malformed JSON returns 400 `VALIDATION_ERROR`, and the old password and sessions keep working.
- [x] An unknown `id` returns 404 `EMPLOYEE_NOT_FOUND`; an invalid `id` returns 400 `VALIDATION_ERROR`.
- [x] The route returns 401 without a session and 403 for an Employee who is not an Admin.
- [x] The README describes the route and how to recover when the only Admin forgets their password.
