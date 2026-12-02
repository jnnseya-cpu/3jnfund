/**
 * Runtime compatibility, loaded before anything else in the backend.
 *
 * Newer Node.js versions removed buffer.SlowBuffer, but an old dependency of
 * Google's SDKs (buffer-equal-constant-time, via google-auth-library) still
 * reads SlowBuffer.prototype while loading, which crashed the whole backend
 * ("Cannot read properties of undefined (reading 'prototype')").
 * Buffer is the documented replacement, so it stands in for it.
 */
import buffer from 'node:buffer';

const b = buffer as unknown as { SlowBuffer?: unknown; Buffer: unknown };
if (!b.SlowBuffer) {
  try {
    b.SlowBuffer = b.Buffer;
  } catch {
    // Read-only in some environments: nothing else to do.
  }
}

export {};
