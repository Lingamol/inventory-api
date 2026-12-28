import { Router } from 'express';
import type { Database } from '../db/database.ts';
import { validationError } from '../errors.ts';
import { parseBoolean, parseFields, parseString } from '../json-body.ts';
import { parseId } from '../path-id.ts';
import { type CreateProductInput, createProduct } from './create-product.ts';
import { listProducts } from './list-products.ts';
import { parseUnit } from './product.ts';
import { type ProductChanges, updateProduct } from './update-product.ts';

export function createProductsRouter(db: Database): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(listProducts(db));
  });

  router.post('/', (req, res) => {
    res.status(201).json(createProduct(db, parseNewProduct(req.body)));
  });

  router.patch('/:id', (req, res) => {
    const id = parseId('Product', req.params.id);
    res.json(updateProduct(db, id, parseChanges(req.body)));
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

function parseChanges(body: unknown): ProductChanges {
  const { sku, name, unit, active } = parseFields(body, [
    'sku',
    'name',
    'unit',
    'active',
  ]);
  if (
    sku === undefined &&
    name === undefined &&
    unit === undefined &&
    active === undefined
  ) {
    throw validationError('"sku", "name", "unit" or "active" is required');
  }
  return {
    ...(sku !== undefined && { sku: parseString('sku', sku) }),
    ...(name !== undefined && { name: parseString('name', name) }),
    ...(unit !== undefined && { unit: parseUnit(unit) }),
    ...(active !== undefined && { active: parseBoolean('active', active) }),
  };
}
