# Inventory

The inventory of a small shop and the people who work with it.

## Language

**Employee**:
A person who works with the inventory and can log in. Every employee has exactly one role.
_Avoid_: User, account, worker

**Role**:
What an employee is allowed to do: either admin or storekeeper.
_Avoid_: Permission, group

**Admin**:
An employee whose role allows them to manage other employees.
_Avoid_: Administrator, manager, superuser

**Storekeeper**:
An employee who works with the inventory but does not manage other employees.
_Avoid_: Warehouse worker, clerk

**Deactivated employee**:
An employee who can no longer log in, for example because they left the shop. They stay on record and an admin can activate them again.
_Avoid_: Deleted employee, blocked employee

**Session**:
The period during which one employee stays logged in on one client. It ends seven days after login, or earlier at logout, when the employee's password changes, or when the employee is deactivated. An employee who changes their own password keeps the session they did it in.
_Avoid_: Login, token

**Product**:
A kind of item the shop keeps in its inventory, identified by its SKU and counted in one unit.
_Avoid_: Item, good, article

**SKU**:
The code that identifies a product to the shop's employees.
_Avoid_: Article number, product code

**Unit**:
What a product's quantity is measured in, for example pieces or kilograms.
_Avoid_: Measure, dimension

**Deactivated product**:
A product the shop no longer works with. It stays on record with its movements, and an employee can activate it again.
_Avoid_: Deleted product, archived product

**Document**:
A record of products entering or leaving the inventory together: either a receipt or an issue. It has one or more movements and names the employee who recorded it.
_Avoid_: Invoice, transaction, operation

**Receipt**:
A document that brings products into the inventory.
_Avoid_: Delivery, purchase, income

**Issue**:
A document that takes products out of the inventory, whatever the cause. Selling and breaking an item are both issues.
_Avoid_: Write-off, sale, expense

**Movement**:
One line of a document: the quantity of one product that enters or leaves the inventory.
_Avoid_: Transaction, operation, item

**Reason**:
Why a document was recorded, for example a supplier delivery for a receipt or damage for an issue. Every document has exactly one.
_Avoid_: Document type, category

**Document number**:
The number on the paper that confirms a document, such as a supplier's invoice, a till receipt or a stocktake report. Every receipt has one; different suppliers may use the same number.
_Avoid_: Document id, reference

**Document date**:
The date on the paper that confirms a document. It can be earlier than the moment the document was recorded, which is when stock changes.
_Avoid_: Movement date, recording time

**Cancelled document**:
A document recorded by mistake, whose movements no longer count towards stock. It stays in the history, names the employee who cancelled it, and cannot be restored.
_Avoid_: Deleted document, reversal, correction

**Stock**:
The quantity of a product that the inventory holds now. It is never negative.
_Avoid_: Balance, remainder
