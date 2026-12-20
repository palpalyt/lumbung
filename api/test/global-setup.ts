// Runs once before all tests: applies the migrations to the separate SQLite test database.
import { execSync } from 'node:child_process';
import { config } from 'dotenv';

export default function globalSetup() {
  const { parsed } = config({ path: 'test/test.env', quiet: true });
  execSync('pnpm exec prisma migrate deploy', { env: { ...process.env, ...parsed }, stdio: 'ignore' });
}
