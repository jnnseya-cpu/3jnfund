
'use client';

import React from 'react';

/**
 * @fileOverview Sandbox Identity Wrapper.
 * AUTHENTICATION GATING DEACTIVATED.
 */

export function AuthWrapper({ children }: { children: React.ReactNode }) {
    // Sandbox mode: Always render children regardless of auth state
    return <>{children}</>;
}
