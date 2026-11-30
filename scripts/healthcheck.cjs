
const fs = require('fs');
const path = require('path');

/**
 * @fileOverview Institutional Non-Removal Healthcheck.
 * Verifies existence of protected Project Owner modules.
 * Builds will fail if these technical nodes are dissociated.
 */

const PROTECTED_NODES = [
  'src/app/dashboard/create-project/page.tsx',
  'src/app/dashboard/niche-finder/page.tsx',
  'src/app/dashboard/readiness/page.tsx',
  'src/app/dashboard/suggest-terms/page.tsx',
  'src/app/dashboard/financial-projections/page.tsx',
  'src/app/dashboard/create-campaign/page.tsx',
  'src/app/dashboard/wallet/page.tsx',
  'src/app/api/ai-gateway/route.ts',
  'src/lib/persistence/autosave.ts',
  'src/hooks/use-acu-gate.ts'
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

const dashboardPath = path.resolve(process.cwd(), 'src/components/dashboards/project-owner-dashboard.tsx');
if (fs.existsSync(dashboardPath)) {
    const content = fs.readFileSync(dashboardPath, 'utf8');
    if (!content.includes('AI_STRATEGIC_TOOLS') || !content.includes('SUBMIT_PROJECT')) {
        console.error("CRITICAL_FAULT: Strategic Tool anchors removed from Project Owner HUD.");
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
