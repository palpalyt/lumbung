// One Jest config for unit tests (src/**/*.spec.ts) and e2e tests (test/**/*.e2e-spec.ts),
// so `pnpm test:cov` measures both together against the whole backend.
module.exports = {
  rootDir: '.',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '.*\\.(spec|e2e-spec)\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/test/setup-env.ts'],
  globalSetup: '<rootDir>/test/global-setup.ts',
  testTimeout: 30000,
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/**/*.module.ts', '!src/**/*.dto.ts'],
  coverageReporters: ['text-summary', 'text', 'html'],
  coverageDirectory: 'coverage',
};
