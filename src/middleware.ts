import { NextResponse, type NextRequest } from 'next/server';

/**
 * Fast first gate: pages under these paths need a session cookie. The cookie's
 * validity and the user's role are checked by the API and by <AuthWrapper>.
 */
const SESSION_COOKIE = 'jn_session';

export function middleware(req: NextRequest) {
  if (!req.cookies.get(SESSION_COOKIE)?.value) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/admin/:path*',
    '/super-admin/:path*',
    '/investor/:path*',
    '/project-owner/:path*',
    '/kyc/:path*',
    '/kyc',
  ],
};
