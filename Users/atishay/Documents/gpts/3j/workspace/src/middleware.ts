
import { NextResponse, type NextRequest } from "next/server";

// This middleware is now a no-op as authentication has been removed.
// All routes will be publicly accessible.
export async function middleware(req: NextRequest) {
  return NextResponse.next();
}

export const config = {
  // We keep the matcher to avoid running middleware on every single request,
  // even though it doesn't do anything anymore.
  matcher: [
    '/dashboard/:path*',
  ],
};
