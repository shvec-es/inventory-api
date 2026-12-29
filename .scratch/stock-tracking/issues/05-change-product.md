# 05: Change a Product

**What to build:** An Admin changes a Product's name, SKU or Unit. The Unit is locked after the first Movement, so that recorded quantities keep their meaning. See the [spec](../spec.md), sections "API contract", "Errors" and "Consistency".

**Blocked by:** 02: Record Receipts and show Stock.

**Status:** ready-for-agent

- [ ] `PATCH /products/:id` changes only the fields that are sent and returns 200 with the Product, including `stock`.
- [ ] The fields follow the same rules as in `POST /products`. An empty object, or an invalid or unknown field, returns 400 `VALIDATION_ERROR`.
- [ ] An SKU that another Product has in any letter case returns 409 `SKU_TAKEN`. Sending the Product's own SKU, in any letter case, is not an error.
- [ ] The Unit can be changed while the Product has no Movements.
- [ ] Changing the Unit of a Product with Movements returns 409 `UNIT_LOCKED`. Sending its current Unit is not an error.
- [ ] If any field is rejected, nothing changes.
- [ ] The check for Movements and the update happen in one transaction.
- [ ] Changing the name or the SKU does not affect the Stock.
- [ ] An unknown `id` returns 404 `PRODUCT_NOT_FOUND`; an invalid `id` returns 400 `VALIDATION_ERROR`.
- [ ] The route returns 401 without a session, and 403 `FORBIDDEN` for an Employee who is not an Admin, even with invalid data.
- [ ] The README describes the route.
