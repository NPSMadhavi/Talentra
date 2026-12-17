#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

# Load .env if present and not already exported by Plesk
if [[ -f ".env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source ".env"
  set +a
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL must be set in .env or the Plesk environment before deploying." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js and npm must be available in the Plesk deployment environment." >&2
  exit 1
fi

node -e '
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 22)) {
  console.error(`Node.js 22.22 or newer is required; found ${process.versions.node}.`);
  process.exit(1);
}
'

echo "1. Installing dependencies..."
npm ci --include=dev

echo "2. Generating Master & Company Prisma clients..."
npm run db:generate

echo "3. Building shared packages, frontend, and backend..."
npm run build --workspace=@verity/proctoring-contracts --workspace=@verity/shared
npm run build --workspace=@verity/candidate-portal
npm run build --workspace=@verity/backend

echo "4. Syncing Master DB & migrating all Tenant DBs..."
npm run db:migrate:tenants
npm run db:master:sync-admins --workspace=@verity/backend

echo "5. Validating Plesk deployment..."
npm run validate:plesk

echo "Plesk deployment completed and validated successfully."
