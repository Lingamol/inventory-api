import { Router } from 'express';
import type { Database } from '../db/database.ts';
import { parseFields, parseString } from '../json-body.ts';
import { type CreateProductInput, createProduct } from './create-product.ts';
import { listProducts } from './list-products.ts';
import { parseUnit } from './product.ts';

export function createProductsRouter(db: Database): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(listProducts(db));
  });

  router.post('/', (req, res) => {
    res.status(201).json(createProduct(db, parseNewProduct(req.body)));
  });

  return router;
}

function parseNewProduct(body: unknown): CreateProductInput {
  const { sku, name, unit } = parseFields(body, ['sku', 'name', 'unit']);
  return {
    sku: parseString('sku', sku),
    name: parseString('name', name),
    unit: parseUnit(unit),
  };
}
