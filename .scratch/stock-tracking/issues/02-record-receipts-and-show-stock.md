# 02: Record Receipts and show Stock

**What to build:** An Employee records a Receipt of a Product, and every Product shows its current Stock. See the [spec](../spec.md), sections "Data", "Validation", "API contract" and "Consistency", and ADR 0003.

**Blocked by:** 01: Create and list Products.

**Status:** ready-for-agent

- [ ] `POST /products/:id/receipts` records a Receipt and returns 201 with the Movement in the format from the spec.
- [ ] Any Employee, Admin or not, can record a Receipt.
- [ ] The Movement's Employee comes from the session and its time from the server; sending either in the body returns 400 `VALIDATION_ERROR`.
- [ ] The Employee in the response has only `id` and `name`, without the email.
- [ ] The comment is optional and trimmed. Without one, the response has `comment: null`. An empty comment or one longer than 500 characters returns 400.
- [ ] A quantity that is 0, negative, greater than 1,000,000, not a number, or has more than 3 decimal places returns 400. `1.005` is accepted and `1.0005` is not.
- [ ] A fractional quantity returns 400 for `pcs` and is accepted for `kg`, `l` and `m`.
- [ ] Every response with a Product, including the one from `POST /products`, has `stock`. It is 0 without Movements.
- [ ] Stock is computed from the Movements and is not stored. Movements of one Product do not affect another.
- [ ] Quantities are stored as integers in thousandths, so Receipts of 0.1 and 0.2 give a Stock of exactly 0.3.
- [ ] An unknown Product returns 404 `PRODUCT_NOT_FOUND`; an invalid `id` returns 400 `VALIDATION_ERROR`.
- [ ] The route returns 401 without a session.
- [ ] A generated migration adds the Movements table with an index by Product and leaves existing data unchanged.
- [ ] The README describes the route and the `stock` field.
