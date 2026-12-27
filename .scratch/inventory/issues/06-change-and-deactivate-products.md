# 06: Change and deactivate products

**What to build:** An employee corrects a product's name, SKU or unit, deactivates a product the shop no longer works with, and activates it again if it returns. Recorded quantities keep their meaning, and goods on the shelf cannot be hidden. See `../spec.md`: "Products", "Order of checks", "API contract".

**Blocked by:** 05 (Cancel documents)

**Status:** ready-for-agent

- [ ] `PATCH /products/:id` accepts one or more of `sku`, `name`, `unit` and `active`, and returns `200` with the product, including `stock`
- [ ] The name and the SKU follow the rules for a new product and can change at any time, also on a deactivated product. Documents then show the new name and SKU.
- [ ] An SKU that belongs to another product in any letter case gives `409 SKU_TAKEN`, also when that product is deactivated. A product may keep its own SKU.
- [ ] The unit can change while the product has no movements. After that a different unit gives `409 UNIT_LOCKED`, also when all its documents are cancelled. Sending the current unit is accepted.
- [ ] Deactivating a product with stock gives `409 PRODUCT_HAS_STOCK`
- [ ] A deactivated product stays in `GET /products` with `active: false`, and its SKU stays taken
- [ ] A new receipt or issue with a deactivated product, and the cancellation of a document that contains one, give `409 PRODUCT_DEACTIVATED`, name the SKU and change nothing
- [ ] After activation all of this works again
- [ ] A repeated request with the key of an existing document still gives `200` after one of its products was deactivated
- [ ] When one of several fields is refused, no field is changed
- [ ] An unknown id gives `404 PRODUCT_NOT_FOUND`; an invalid id, an empty body and unknown or invalid fields give `400 VALIDATION_ERROR`
- [ ] A storekeeper can use the endpoint. Without a session it gives `401 UNAUTHENTICATED`.
- [ ] The README describes the endpoint and its errors
