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
