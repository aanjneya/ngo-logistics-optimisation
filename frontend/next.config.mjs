import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = path.dirname(fileURLToPath(import.meta.url));

/** Let Next.js resolve the shared root API contract from the repository root. */
const nextConfig = {
  experimental: { externalDir: true },
  turbopack: { root: path.resolve(frontendDir, '..') },
  env: { MOCK_MODE: process.env.MOCK_MODE ?? 'true' },
};

export default nextConfig;
