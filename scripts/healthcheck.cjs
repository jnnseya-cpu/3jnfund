
const fs = require('fs');
const path = require('path');

/**
 * @fileOverview Institutional Non-Removal Healthcheck.
 * Verifies existence of protected Project Owner modules.
 * Builds will fail if these technical nodes are dissociated.
 */

const PROTECTED_NODES = [
  'apps/web/src/app/dashboard/create-project/page.tsx',
  'apps/web/src/app/dashboard/niche-finder/page.tsx',
  'apps/web/src/app/dashboard/readiness/page.tsx',
  'apps/web/src/app/dashboard/suggest-terms/page.tsx',
  'apps/web/src/app/dashboard/financial-projections/page.tsx',
  'apps/web/src/app/dashboard/create-campaign/page.tsx',
  'apps/web/src/app/dashboard/wallet/page.tsx',
  'packages/backend/src/routes/ai-gateway/route.ts',
  'apps/web/src/lib/persistence/autosave.ts',
  'apps/web/src/hooks/use-acu-gate.ts'
];

console.log("OS_HEALTHCHECK: Initializing non-removal protocol scan...");

let faultDetected = false;

PROTECTED_NODES.forEach(node => {
  const fullPath = path.resolve(process.cwd(), node);
  if (!fs.existsSync(fullPath)) {
    console.error(`CRITICAL_FAULT: Protected system module dissociated: ${node}`);
    faultDetected = true;
  }
});

// The six founder AI tools must stay reachable from the dashboard sidebar.
const navPath = path.resolve(process.cwd(), 'apps/web/src/app/dashboard/layout.tsx');
const nav = fs.existsSync(navPath) ? fs.readFileSync(navPath, 'utf8') : '';
for (const href of ['/dashboard/niche-finder', '/dashboard/readiness', '/dashboard/suggest-terms', '/dashboard/financial-projections', '/dashboard/create-campaign', '/dashboard/create-project']) {
  if (!nav.includes(`'${href}'`)) {
    console.error(`CRITICAL_FAULT: Protected AI tool no longer linked from the founder sidebar: ${href}`);
    faultDetected = true;
  }
}

if (faultDetected) {
  console.error("OS_INTEGRITY_VIOLATION: Build authorization denied.");
  process.exit(1);
} else {
  console.log("✅ OS_HEALTHCHECK: All protected modules synchronized and verified.");
  process.exit(0);
}
