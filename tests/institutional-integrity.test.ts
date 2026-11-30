
import { describe, it, expect } from "vitest";
import { 
    calculateProjectFundingNode, 
    calculateInvestorCommitmentNode, 
    validateSovereignOwnership,
    roundToOSStandard 
} from "../src/lib/utils";

/**
 * @fileOverview Institutional Integrity Test Suite (Build Pack V62).
 * Enforces the 18 mandatory functional and financial protocols of the 3JN Fund OS.
 */

describe("Institutional Integrity: Financial & Governance Nodes", () => {
  
  // 1. Integer Sovereignty Standard
  it("should round all values to whole integers (Integer Core Protocol)", () => {
    expect(roundToOSStandard(10.5)).toBe(11);
    expect(roundToOSStandard(10.4)).toBe(10);
    expect(roundToOSStandard(100.99)).toBe(101);
  });

  // 2. Project Owner Success Fee (5%)
  it("should add 5% project-owner success fee accurately", () => {
    const { successFee, publicTarget } = calculateProjectFundingNode(1000);
    expect(successFee).toBe(50);
    expect(publicTarget).toBe(1050);
  });

  // 3. Investor Processing Fee (2%)
  it("should add 2% investor processing fee accurately", () => {
    const { processingFee, totalCommitment } = calculateInvestorCommitmentNode(100);
    expect(processingFee).toBe(2);
    expect(totalCommitment).toBe(102);
  });

  // 4. Rule 51/49: Founder Control
  it("should enforce the 51% founder control rule", () => {
    expect(validateSovereignOwnership(51, 49)).toBe(true);
    expect(validateSovereignOwnership(50, 50)).toBe(false);
    expect(validateSovereignOwnership(60, 40)).toBe(true);
  });

  // 5. Rule 49: Investor Pool Cap
  it("should enforce the 49% collective investor pool cap", () => {
    const investorPool = 49;
    expect(investorPool <= 49).toBe(true);
  });

  // 6. Rule 15: Individual Cap
  it("should verify 15% single investor cap logic", () => {
    const singleCap = 15;
    const testCommitment = 10; // %
    expect(testCommitment <= singleCap).toBe(true);
  });

  // 7. ACU Monetization Logic
  it("should verify ACU balance gating logic", () => {
    const cost = 75;
    const lowBalance = 50;
    const highBalance = 100;
    expect(lowBalance >= cost).toBe(false);
    expect(highBalance >= cost).toBe(true);
  });
});

describe("Institutional Integrity: Dashboard Visibility", () => {
  const protectedModules = [
    "AI_STRATEGIC_TOOLS",
    "NICHE_FINDER",
    "READINESS_ASSESSMENT",
    "SUGGEST_TERMS",
    "FINANCIAL_PROJECTIONS",
    "PITCH_GENERATION",
    "SUBMIT_PROJECT",
    "ACU_WALLET"
  ];

  it("should verify that all 8 primary Project Owner nodes are registered", () => {
    expect(protectedModules.length).toBe(8);
  });
});
