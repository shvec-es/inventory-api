# 05: Deactivate and activate Employees

**What to build:** An Admin removes an Employee's access immediately and can give it back later. At least one active Admin always remains. See the [spec](../spec.md), sections "Sessions" and "API contract".

**Blocked by:** 04: Register and list Employees.

**Status:** ready-for-agent

- [ ] `POST /employees/:id/deactivate` returns 204, also when the Employee is already inactive.
- [ ] Deactivation deletes all sessions of that Employee, and nobody else's, in the same transaction.
- [ ] Every authenticated request requires an active Employee, even when a session row still exists.
- [ ] Login of a deactivated Employee returns the same 401 `INVALID_CREDENTIALS` response as a wrong password.
- [ ] An Employee deactivated while their login is in progress does not get a session.
- [ ] A deactivated Employee stays in the list with `isActive` set to false, and their email stays taken.
- [ ] `POST /employees/:id/activate` returns 204, also when the Employee is already active.
- [ ] After activation, the Employee can log in with the previous password, but old sessions do not work.
- [ ] An Admin can deactivate another Admin.
- [ ] An Admin who tries to deactivate themselves gets 409 `CANNOT_DEACTIVATE_SELF` and stays active and signed in.
- [ ] An unknown `id` returns 404 `EMPLOYEE_NOT_FOUND`; an invalid `id` returns 400 `VALIDATION_ERROR`.
- [ ] Both routes return 401 without a session and 403 for an Employee who is not an Admin.
- [ ] The README describes both routes.
