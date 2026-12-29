# 04: Show a Product's Movement history

**What to build:** An Employee sees the Movements of one Product, newest first and in portions, with who recorded each one. See the [spec](../spec.md), section "API contract".

**Blocked by:** 03: Record Write-offs without negative Stock.

**Status:** ready-for-agent

- [ ] `GET /products/:id/movements` returns 200 with an array of Receipts and Write-offs of that Product only, ordered by `id` from the newest.
- [ ] Each Movement has the same format as in the response that recorded it.
- [ ] A Product without Movements returns an empty array.
- [ ] A rejected Write-off does not appear in the history.
- [ ] `limit` sets the number of Movements, from 1 to 200. The default is 50.
- [ ] `before` returns only Movements with a smaller `id`. Following it page by page returns every Movement exactly once and ends with an empty array.
- [ ] An invalid `limit` or `before`, or an unknown query parameter, returns 400 `VALIDATION_ERROR`.
- [ ] Movements recorded by an Employee who was deactivated later still show that Employee's `id` and name.
- [ ] No response contains an Employee's email.
- [ ] Any Employee, Admin or not, can read the history.
- [ ] An unknown Product returns 404 `PRODUCT_NOT_FOUND`; an invalid `id` returns 400 `VALIDATION_ERROR`.
- [ ] The route returns 401 without a session.
- [ ] The README describes the route and how to load older Movements.
