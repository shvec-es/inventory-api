# Inventory

Inventory of a small store and the people who work with it.

## Language

**Employee**:
A person who works in the store's warehouse and signs in with their own email. Employees never register themselves.
_Avoid_: User, worker, account

**Admin**:
An Employee who can also manage other Employees (register them, activate or deactivate them, and set their passwords) and create or change Products. There can be several Admins.
_Avoid_: Administrator, manager, superuser

**Product**:
A kind of goods that the store keeps in its single warehouse. A Product is never deleted, because its Movements must stay explainable.
_Avoid_: Item, article, goods

**SKU**:
The code that people assign to a Product to identify it. No two Products share an SKU, and letter case does not matter.
_Avoid_: Article number, product code, barcode

**Unit**:
What a Product's quantity is measured in: pieces, kilograms, litres or metres. Pieces are always whole; the others can be fractional.
_Avoid_: Measure, unit of measure

**Movement**:
A permanent record that a quantity of one Product entered or left the warehouse, and which Employee recorded it. It is either a Receipt or a Write-off; a mistake is corrected by an opposite Movement.
_Avoid_: Transaction, operation, entry

**Receipt**:
A Movement that brings a quantity of a Product into the warehouse.
_Avoid_: Delivery, arrival, income

**Write-off**:
A Movement that takes a quantity of a Product out of the warehouse for any reason: sale, damage, loss or correction.
_Avoid_: Issue, shipment, expense

**Stock**:
The quantity of a Product in the warehouse now: all its Receipts minus all its Write-offs. It is never negative.
_Avoid_: Balance, remainder, inventory level
