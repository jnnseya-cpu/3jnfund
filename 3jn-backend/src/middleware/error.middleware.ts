
import { Request, Response, NextFunction } from 'express';

/**
 * @fileOverview Institutional Error Translation Node (V29).
 * Standardizes raw technical faults into structured OS telemetry.
 */

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  // 1. Technical Forensic Logging (For Admin Triage)
  console.error("OS_ERROR_SIGNAL:", {
    message: err.message,
    stack: process.env.NODE_ENV === 'production' ? 'REDACTED' : err.stack,
    providerCode: err.code || err.type || 'UNKNOWN',
    path: req.path,
    timestamp: new Date().toISOString()
  });

  // 2. Default Operational State
  let statusCode = 500;
  let responseNode = {
    code: 'SIG_OS_500',
    message: 'An internal operational fault occurred in the Intelligence Layer.',
    actionRequired: 'Synchronize your node and retry the command in 60 seconds.'
  };

  // 3. Provider Abstraction Gating
  
  // Stripe Faults
  if (err.type && err.type.startsWith('Stripe')) {
    statusCode = err.statusCode || 400;
    responseNode = {
      code: 'CAPITAL_TRANSIT_FAULT',
      message: 'The capital deployment node was rejected by the payment gateway.',
      actionRequired: 'Verify your payment credentials or contact your banking institution.'
    };
  }

  // Firebase Auth Faults
  if (err.code && err.code.startsWith('auth/')) {
    statusCode = 401;
    responseNode = {
      code: 'AUTH_NODE_FAULT',
      message: 'Your authorization node has lost synchronization.',
      actionRequired: 'Re-authorize your session via the login gateway.'
    };
  }

  // Permission Faults
  if (err.message === 'FORBIDDEN: Insufficient Governance Clearances') {
    statusCode = 403;
    responseNode = {
      code: 'GOVERNANCE_LOCK',
      message: 'Your stakeholder role is not authorized for this technical node.',
      actionRequired: 'Contact a Root Admin to request elevated clearance.'
    };
  }

  // Validation Faults (Zod/Request)
  if (err.name === 'ZodError' || err.status === 400) {
    statusCode = 400;
    responseNode = {
      code: 'NODE_VALIDATION_ERROR',
      message: 'The submitted technical annex contains incompatible parameters.',
      actionRequired: 'Review your input data for compliance with the technical specification.'
    };
  }

  res.status(statusCode).json(responseNode);
};
