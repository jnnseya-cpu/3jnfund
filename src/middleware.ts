
import { NextResponse, type NextRequest } from "next/server";

/**
 * @fileOverview Sandbox Mode Gatekeeper.
 * ALL AUTHENTICATION GATES DEACTIVATED FOR DEVELOPMENT.
 */

export async function middleware(req: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/admin/:path*', '/super-admin/:path*', '/login', '/signup', '/quick-login'],
};
