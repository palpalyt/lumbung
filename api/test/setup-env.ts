// Runs before every test file: loads test/test.env so tests never touch the development database.
import { config } from 'dotenv';

config({ path: 'test/test.env', override: true, quiet: true });

if (!process.env.DATABASE_URL?.includes('test')) {
  throw new Error('Refusing to run tests: DATABASE_URL does not point at a test database.');
}
