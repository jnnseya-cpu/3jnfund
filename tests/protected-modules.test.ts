import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

/**
 * @fileOverview Institutional Integrity Test Suite.
 * Enforces the 10 Protected System Modules for Project Owners.
 */

describe("Institutional Integrity: Protected Project Owner Modules", () => {
  const protectedPaths = [
    "src/app/dashboard/create-project/page.tsx",
    "src/app/dashboard/niche-finder/page.tsx",
    "src/app/dashboard/readiness/page.tsx",
    "src/app/dashboard/suggest-terms/page.tsx",
    "src/app/dashboard/financial-projections/page.tsx",
    "src/app/dashboard/create-campaign/page.tsx",
    "src/app/dashboard/wallet/page.tsx",
    "src/app/api/ai-gateway/route.ts",
    "src/hooks/use-autosave.ts",
    "src/lib/persistence/autosave.ts",
  ];

  protectedPaths.forEach((filePath) => {
    it(`should ensure protected file node exists: ${filePath}`, () => {
      const fullPath = path.resolve(process.cwd(), filePath);
      expect(fs.existsSync(fullPath), `Protected module file at ${filePath} was removed.`).toBe(true);
    });
  });

  it("should ensure AI Strategic Tools section is active in Project Owner Dashboard", () => {
    const dashboardPath = path.resolve(process.cwd(), "src/components/dashboards/project-owner-dashboard.tsx");
    const content = fs.readFileSync(dashboardPath, "utf-8");
    expect(content).toContain("AI Strategic Tools");
  });

  it("should ensure ACU Monetization check is present in AI Gateway", () => {
    const gatewayPath = path.resolve(process.cwd(), "src/app/api/ai-gateway/route.ts");
    const content = fs.readFileSync(gatewayPath, "utf-8");
    expect(content).toContain("ACU Balance Gate");
    expect(content).toContain("acuToCharge");
  });
});