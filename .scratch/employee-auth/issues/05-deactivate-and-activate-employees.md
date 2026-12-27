# 05: Deactivate and activate Employees

**What to build:** An Admin removes an Employee's access immediately and can give it back later. At least one active Admin always remains. See the [spec](../spec.md), sections "Sessions" and "API contract".

**Blocked by:** 04: Register and list Employees.

**Status:** done

- [x] `POST /employees/:id/deactivate` returns 204, also when the Employee is already inactive.
- [x] Deactivation deletes all sessions of that Employee, and nobody else's, in the same transaction.
- [x] Every authenticated request requires an active Employee, even when a session row still exists.
- [x] Login of a deactivated Employee returns the same 401 `INVALID_CREDENTIALS` response as a wrong password.
- [x] An Employee deactivated while their login is in progress does not get a session.
- [x] A deactivated Employee stays in the list with `isActive` set to false, and their email stays taken.
- [x] `POST /employees/:id/activate` returns 204, also when the Employee is already active.
- [x] After activation, the Employee can log in with the previous password, but old sessions do not work.
- [x] An Admin can deactivate another Admin.
- [x] An Admin who tries to deactivate themselves gets 409 `CANNOT_DEACTIVATE_SELF` and stays active and signed in.
- [x] An unknown `id` returns 404 `EMPLOYEE_NOT_FOUND`; an invalid `id` returns 400 `VALIDATION_ERROR`.
- [x] Both routes return 401 without a session and 403 for an Employee who is not an Admin.
- [x] The README describes both routes.
