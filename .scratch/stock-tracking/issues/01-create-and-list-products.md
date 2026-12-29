# 01: Create and list Products

**What to build:** An Admin creates a Product with a name, an SKU and a Unit. Every Employee can list all Products and open one of them. See the [spec](../spec.md), sections "Data", "Validation", "API contract" and "Errors".

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

The `stock` field from the spec is not part of this ticket. Ticket 02 adds it together with Movements, so do not return a placeholder.

- [ ] `POST /products` creates a Product and returns 201 with `id`, `name`, `sku`, `unit` and `createdAt`.
- [ ] The name and the SKU are trimmed, and the SKU is stored and returned in upper case.
- [ ] An SKU that another Product has in any letter case, including Cyrillic letters, returns 409 `SKU_TAKEN`.
- [ ] Two Products can have the same name.
- [ ] A missing, invalid or unknown field, including a Unit other than `pcs`, `kg`, `l` or `m`, returns 400 `VALIDATION_ERROR`.
- [ ] `GET /products` returns 200 with all Products, sorted by name in Ukrainian alphabetical order.
- [ ] `GET /products/:id` returns 200 with the Product.
- [ ] An unknown `id` returns 404 `PRODUCT_NOT_FOUND`; an invalid `id` returns 400 `VALIDATION_ERROR`.
- [ ] An Employee who is not an Admin can use both read routes, but gets 403 `FORBIDDEN` from `POST /products`, even with invalid data.
- [ ] All three routes return 401 without a session.
- [ ] A generated migration adds the Products table and leaves existing data unchanged.
- [ ] The README describes the three routes, and its introduction mentions Products.
