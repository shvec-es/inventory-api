# Inventory

Inventory of a small store and the people who work with it.

## Language

**Employee**:
A person who works in the store's warehouse and signs in with their own email. Employees never register themselves.
_Avoid_: User, worker, account

**Admin**:
An Employee who can also manage other Employees: register them, activate or deactivate them, and set their passwords. There can be several Admins.
_Avoid_: Administrator, manager, superuser
