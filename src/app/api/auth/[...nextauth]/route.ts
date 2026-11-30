// This file is intentionally left blank as it is not used in this architecture.
// Authentication is handled via session cookies and a backend service.
// This prevents NextAuth from trying to handle auth routes.
export const GET = () => new Response("Not Found", { status: 404 });
export const POST = () => new Response("Not Found", { status: 404 });
