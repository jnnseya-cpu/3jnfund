import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

/**
 * @fileOverview Institutional Integrity Test Suite.
 * Enforces the 10 Protected System Modules for Project Owners.
 */

describe("Institutional Integrity: Protected Project Owner Modules", () => {
  const protectedPaths = [
    "apps/web/src/app/dashboard/create-project/page.tsx",
    "apps/web/src/app/dashboard/niche-finder/page.tsx",
    "apps/web/src/app/dashboard/readiness/page.tsx",
    "apps/web/src/app/dashboard/suggest-terms/page.tsx",
    "apps/web/src/app/dashboard/financial-projections/page.tsx",
    "apps/web/src/app/dashboard/create-campaign/page.tsx",
    "apps/web/src/app/dashboard/wallet/page.tsx",
    "packages/backend/src/routes/ai-gateway/route.ts",
    "apps/web/src/hooks/use-autosave.ts",
    "apps/web/src/lib/persistence/autosave.ts",
  ];

  protectedPaths.forEach((filePath) => {
    it(`should ensure protected file node exists: ${filePath}`, () => {
      const fullPath = path.resolve(process.cwd(), filePath);
      expect(fs.existsSync(fullPath), `Protected module file at ${filePath} was removed.`).toBe(true);
    });
  });

  it("should ensure the AI tools are reachable from the founder dashboard navigation", () => {
    const content = fs.readFileSync(path.resolve(process.cwd(), "apps/web/src/app/dashboard/layout.tsx"), "utf-8");
    for (const tool of ["niche-finder", "readiness", "suggest-terms", "financial-projections", "create-campaign"]) {
      expect(content).toContain(`/dashboard/${tool}`);
    }
  });

  it("should ensure ACU Monetization check is present in AI Gateway", () => {
    // The route delegates to the shared gateway, which must gate on balance and debit credits.
    const route = fs.readFileSync(path.resolve(process.cwd(), "packages/backend/src/routes/ai-gateway/route.ts"), "utf-8");
    expect(route).toContain("aiGatewayPOST");
    const gateway = fs.readFileSync(path.resolve(process.cwd(), "packages/backend/src/ai-gateway.ts"), "utf-8");
    expect(gateway).toContain("INSUFFICIENT_CREDITS");
    expect(gateway).toContain("AI_DEBIT");
  });
});