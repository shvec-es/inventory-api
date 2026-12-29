# 03: Record Write-offs without negative Stock

**What to build:** An Employee records a Write-off of a Product. A Write-off larger than the Stock is rejected as a whole, so Stock is never negative. See the [spec](../spec.md), sections "API contract", "Errors" and "Consistency".

**Blocked by:** 02: Record Receipts and show Stock.

**Status:** done

- [x] `POST /products/:id/write-offs` records a Write-off, returns 201 with the Movement, and reduces the Stock.
- [x] Any Employee, Admin or not, can record a Write-off.
- [x] A Write-off larger than the Stock, including one of a Product without Movements, returns 409 `INSUFFICIENT_STOCK`. The message contains the current Stock, and the Stock does not change.
- [x] A Write-off of exactly the whole Stock succeeds and leaves 0, also after Receipts of 0.1 and 0.2 and a Write-off of 0.3.
- [x] The Stock check and the insert happen in one transaction. Of two simultaneous Write-offs that together exceed the Stock, only one succeeds.
- [x] The quantity, comment, Employee and time follow the same rules as for a Receipt.
- [x] An unknown Product returns 404 `PRODUCT_NOT_FOUND`; an invalid `id` returns 400 `VALIDATION_ERROR`.
- [x] The route returns 401 without a session.
- [x] The README describes the route and how to correct a mistake with an opposite Movement.
