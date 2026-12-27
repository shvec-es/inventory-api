# 04: Register and list Employees

**What to build:** An Admin registers an Employee with an initial password and sees everyone in a list. The new Employee can log in, but cannot manage Employees. See the [spec](../spec.md), sections "Access rules", "Passwords and input" and "API contract".

**Blocked by:** 02: Log in and require authentication by default.

**Status:** done

- [x] `POST /employees` returns 201 with the new Employee, who is active, is not an Admin and can log in.
- [x] `GET /employees` returns 200 with an array of all Employees sorted by name, without pagination.
- [x] No response contains a password hash.
- [x] A taken email, in any letter case, returns 409 `EMAIL_TAKEN`.
- [x] Two simultaneous registrations with one email create one Employee, and the other request returns 409.
- [x] Invalid fields, unknown fields and malformed JSON return 400 `VALIDATION_ERROR`. This includes any request with `isAdmin`.
- [x] A password of 12 or 128 characters is accepted; 11 or 129 is rejected.
- [x] Both routes return 401 without a session.
- [x] Both routes return 403 `FORBIDDEN` for an Employee who is not an Admin, even when the request data is invalid.
- [x] The README describes both routes.
