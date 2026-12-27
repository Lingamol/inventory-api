# 01: Create and list products

**What to build:** An employee creates a product with an SKU, a name and a unit, and sees all products in one list. A taken SKU and text that is not in the Latin script are refused. See `../spec.md`: "Products", "Documents" (rules for text), "API contract".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `POST /products` accepts `sku`, `name` and `unit`, and returns `201` with `id`, `sku`, `name`, `unit` and `active: true`. The `stock` field comes with ticket 02.
- [ ] The SKU is stored and returned in upper case. An SKU that exists in any letter case gives `409 SKU_TAKEN` and creates nothing.
- [ ] The SKU has 1 to 32 of the allowed characters, the name has 1 to 200 characters, and the unit is from the fixed list. Two products may have the same name.
- [ ] Spaces at both ends of the SKU and the name are removed before the checks
- [ ] Cyrillic letters in the SKU or the name are refused, including one that looks like a Latin letter. Accented Latin letters, digits, punctuation and symbols are accepted in the name.
- [ ] `GET /products` returns `200` with all products in English alphabetical order by name without regard to letter case, then by id
- [ ] Missing, unknown and invalid fields give `400 VALIDATION_ERROR`
- [ ] A storekeeper can use both endpoints. Without a session both give `401 UNAUTHENTICATED`.
- [ ] The products table ships as a generated migration
- [ ] The README describes both endpoints, the new error and the new module, and no longer says that there are no inventory endpoints
