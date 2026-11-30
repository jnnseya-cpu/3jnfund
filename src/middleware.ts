
import { NextResponse, type NextRequest } from "next/server";

// This middleware is a simple pass-through.
// Route protection is now handled client-side by AuthWrapper.
export async function middleware(req: NextRequest) {
  return NextResponse.next();
}

export const config = {
  // We match all routes to ensure middleware runs, but it won't block anything.
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};
