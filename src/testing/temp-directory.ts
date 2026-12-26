import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface TempDirectory {
  path: string;
  remove: () => void;
}

export function createTempDirectory(): TempDirectory {
  const path = mkdtempSync(join(tmpdir(), 'inventory-api-'));
  return {
    path,
    remove: () => {
      rmSync(path, { recursive: true, force: true });
    },
  };
}
