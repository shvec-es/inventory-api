# Stock tracking

Status: ready-for-agent

## Problem Statement

The API knows who works in the store's warehouse, but not what is in it. Employees cannot look up how much of a Product is left, nobody can explain how a quantity came about, and nothing stops people from taking out more than there is.

## Solution

Admins keep a list of Products, each with a name, an SKU and a Unit. Any Employee records Receipts when goods come in and Write-offs when they go out. The API shows the current Stock of every Product and the full history of Movements of any one Product, including who recorded each Movement. A Write-off larger than the Stock is rejected, so Stock is never negative.

## User Stories

### Products

1. As an Admin, I want to create a Product with a name, an SKU and a Unit, so that Employees can record its Movements.
2. As an Admin, I want a new Product to start with a Stock of 0, so that all Stock comes from recorded Receipts.
3. As an Admin, I want to be told when an SKU is already taken, in any letter case, so that one Product is not listed twice.
4. As an Admin, I want two Products to be allowed to share a name, so that variants differ only by SKU.
5. As an Admin, I want to choose the Unit from a fixed list, so that one Unit is not spelled in several ways.
6. As an Admin, I want spaces around the name and the SKU to be removed, so that typing slips do not create different values.
7. As an Admin, I want to change a Product's name, so that I can fix a mistake or follow a rename.
8. As an Admin, I want to change a Product's SKU, so that I can fix a mistake without losing the history.
9. As an Admin, I want to change only the fields I send, so that I do not have to repeat the others.
10. As an Admin, I want to change a Product's Unit before its first Movement, so that I can fix a wrong choice.
11. As an Admin, I want the Unit to be locked after the first Movement, so that recorded quantities keep their meaning.
12. As an Admin, I want invalid Product data to be rejected with an explanation, so that I can correct it.
13. As an Employee who is not an Admin, I want to be refused when I try to create or change a Product, so that the list stays under the Admins' control.

### Stock

14. As an Employee, I want to see all Products with their current Stock, so that I know what is in the warehouse.
15. As an Employee, I want Products with a Stock of 0 to be listed, so that I can see what has run out.
16. As an Employee, I want the list sorted by name in Ukrainian alphabetical order, so that I can find a Product.
17. As an Employee, I want to see one Product with its Stock, so that I can check it without loading the whole list.
18. As an Employee, I want to be told when a Product does not exist, so that I notice a wrong `id`.

### Receipts and Write-offs

19. As an Employee, I want to record a Receipt, so that Stock grows when goods come in.
20. As an Employee, I want to record a Write-off, so that Stock shrinks when goods go out.
21. As an Employee, I want to record fractional quantities of kilograms, litres and metres, so that Stock matches what I measured.
22. As an Employee, I want fractional quantities of pieces to be rejected, so that Stock never contains half a piece.
23. As an Employee, I want to add a comment to a Movement, so that others know why it happened.
24. As an Employee, I want to record a Movement without a comment, so that routine work stays quick.
25. As an Employee, I want a Write-off larger than the Stock to be rejected as a whole and to be told the current Stock, so that I can recount or correct the quantity.
26. As an Employee, I want to write off exactly the whole Stock, so that a Product can run out.
27. As an Employee, I want sums of fractional quantities to be exact, so that I can always write off everything that is there.
28. As an Employee, I want to correct a mistake with an opposite Movement, so that Stock is right and the mistake stays explainable.
29. As an Employee, I want two Write-offs sent at the same time not to take Stock below zero, so that the Stock can be trusted.
30. As an Employee, I want to receive the recorded Movement in the response, so that I can confirm what was saved.

### History

31. As an Employee, I want to see the Movements of one Product, newest first, so that I see recent changes at once.
32. As an Employee, I want to load older Movements in portions, so that a long history stays fast to read.
33. As an Employee, I want each Movement to show its type, quantity, comment and time, so that I understand what happened.
34. As an Employee, I want each Movement to show who recorded it, so that I know whom to ask.
35. As an Admin, I want the recorder to be taken from the session, so that nobody can record a Movement in someone else's name.
36. As an Admin, I want Movements by a deactivated Employee to keep their author, so that the history stays complete.
37. As an Admin, I want Movements to be impossible to change or delete, so that the history can be trusted.
38. As an Admin, I want the time to be set by the server, so that Movements cannot be backdated.
39. As an Admin, I want rejected Write-offs to leave no trace in the history, so that it contains only what really happened.

### Access

40. As the store, I want every new route to require a session, so that outsiders cannot see or change the Stock.

## Implementation Decisions

### Structure

- Follow the existing layers: routes, controllers, services, schema. Services call Drizzle directly. No new dependencies.
- Add a Product service and a Movement service, with matching controllers and routes. Register the new routes after the session check. Only the two routes that write Products need the Admin check, and it runs before the body is read.
- Reuse the existing body parsing, `id` parsing, error format and Ukrainian name ordering. Bodies are strict: an unknown field is an error.

### Data

- **Products**: id, name, SKU (unique), Unit, creation time.
- **Movements**: id, Product (reference), Employee (reference), type, quantity, optional comment, creation time. Index them by Product.
- Quantity is stored as a positive integer in thousandths of the Unit; the type gives the direction. The API takes and returns ordinary numbers. See ADR 0003.
- There is no stored Stock. It is the sum of Receipts minus the sum of Write-offs, and 0 without Movements. See ADR 0003.
- The migration is generated with the existing command and only adds tables. The server still never applies migrations itself.

### Validation

| Field      | Rule                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| `name`     | Trimmed, 1 to 100 characters. Not unique.                                                            |
| `sku`      | Trimmed, 1 to 50 characters, converted to upper case before it is stored and compared. Unique.       |
| `unit`     | One of `pcs`, `kg`, `l`, `m`.                                                                        |
| `quantity` | A JSON number greater than 0 and at most 1,000,000, with at most 3 decimal places; whole for `pcs`.  |
| `comment`  | Optional. If present: trimmed, 1 to 500 characters.                                                  |

- Convert the SKU to upper case in the application. SQLite's own case-insensitive comparison covers only ASCII, and an SKU can be Cyrillic.
- Checking decimal places must tolerate floating point: `1.005` is valid although `1.005 * 1000` is not a whole number in JavaScript.

### API contract

A Product:

```json
{
  "id": 1,
  "name": "Цукор",
  "sku": "SUGAR-1",
  "unit": "kg",
  "stock": 12.5,
  "createdAt": "2026-12-29T10:00:00.000Z"
}
```

A Movement; `type` is `receipt` or `write-off`, and `comment` is `null` if there is none:

```json
{
  "id": 7,
  "type": "write-off",
  "quantity": 1.5,
  "comment": "Damaged packaging",
  "createdAt": "2026-12-29T10:05:00.000Z",
  "employee": { "id": 2, "name": "Taras Bondar" }
}
```

| Route                           | Who      | Success                      |
| ------------------------------- | -------- | ---------------------------- |
| `POST /products`                | Admin    | `201` with the Product       |
| `PATCH /products/:id`           | Admin    | `200` with the Product       |
| `GET /products`                 | Employee | `200` with an array          |
| `GET /products/:id`             | Employee | `200` with the Product       |
| `POST /products/:id/receipts`   | Employee | `201` with the Movement      |
| `POST /products/:id/write-offs` | Employee | `201` with the Movement      |
| `GET /products/:id/movements`   | Employee | `200` with an array          |

- `POST /products` takes `name`, `sku` and `unit`, all required.
- `PATCH /products/:id` takes any of `name`, `sku` and `unit`, but at least one. Sending the current Unit is not an error, even after Movements. If any field is rejected, nothing changes.
- `GET /products` returns all Products, sorted by name, without search or pagination.
- Receipts and Write-offs take `quantity` and optionally `comment`. The Employee comes from the session and the time from the server.
- `GET /products/:id/movements` returns the newest first, ordered by `id`. Query parameters: `limit`, 1 to 200, default 50; `before`, a positive integer, which returns only Movements with a smaller `id`. The next page uses the `id` of the last Movement received. An empty array means there are no more.
- The Employee in a Movement has only the `id` and the current name. The email is not exposed, because only Admins may see emails.

### Errors

| Response                 | When                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `400 VALIDATION_ERROR`   | Invalid `id`, body or query parameter, including a fractional quantity for `pcs`              |
| `401 UNAUTHENTICATED`    | No valid session                                                                              |
| `403 FORBIDDEN`          | An Employee who is not an Admin creates or changes a Product, even with invalid data          |
| `404 PRODUCT_NOT_FOUND`  | No Product has this `id`                                                                      |
| `409 SKU_TAKEN`          | Another Product has this SKU in any letter case                                               |
| `409 UNIT_LOCKED`        | The Unit would change, but the Product has Movements                                          |
| `409 INSUFFICIENT_STOCK` | A Write-off is larger than the Stock. The message contains the current Stock. Nothing is saved |

### Consistency

- A Write-off reads the Stock and inserts the Movement in one transaction.
- A change of Unit checks for Movements and updates the Product in one transaction.
- Recording a Movement checks the quantity against the Product's Unit in the same transaction as the insert.

### Documentation

- Update the README: the introduction, the API section with the new routes, and the statement about which routes need an Admin.

## Testing Decisions

- Test at one seam that already exists: HTTP requests to the Express app, backed by an in-memory database with the real migrations. No new seams and no mocks.
- A good test sends requests and checks responses, as a client would. It checks Stock through `GET /products`, not by reading tables or calling services.
- Prior art: the Employee management tests, with their sign-in and test database helpers. Create a second Employee who is not an Admin through the API.
- Cover at least:
  - Products: creation, trimming, a taken SKU in another letter case including Cyrillic, partial changes, an empty change, the Unit before and after the first Movement, sorting.
  - Stock: 0 for a new Product, the sum after several Movements, Movements of one Product not affecting another.
  - Write-offs: more than the Stock, exactly the Stock, nothing saved after a rejection.
  - Exactness: Receipts of 0.1 and 0.2 followed by a Write-off of 0.3 leave 0; `1.005` is accepted and `1.0005` is not.
  - Units: `1.5` is rejected for `pcs` and accepted for the others.
  - Simultaneous Write-offs that together exceed the Stock: only one succeeds.
  - History: order, `limit`, `before`, author, author after deactivation, no email in the response.
  - Access: `401` on every new route without a session, `403` for Product writes by an Employee who is not an Admin.

## Out of Scope

- Several warehouses or storage places inside the warehouse
- Documents with several Products, such as supplier invoices
- Changing or deleting Movements, and backdated Movements
- Deleting or deactivating Products
- Prices, suppliers and customers
- Categories of Write-off reasons, reports and exports
- Search, filters and pagination in the list of Products
- Protection against repeated requests: a request sent twice records two Movements
- Units other than `pcs`, `kg`, `l` and `m`

## Further Notes

- The terms are defined in the glossary, and the reasons for computed Stock and integer quantities are in ADR 0003.
- A mistaken Receipt can be corrected only up to the current Stock, if part of it was already written off.
- Cyrillic and Latin letters that look the same are different characters, so `А-1` and `A-1` can become two Products. This is accepted.
