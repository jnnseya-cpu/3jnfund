// This directory is not used for authentication.
// It is kept to prevent Next.js from throwing errors if it expects a NextAuth handler.
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ message: 'Auth endpoint not used' }, { status: 404 });
}

export async function POST() {
  return NextResponse.json({ message: 'Auth endpoint not used' }, { status: 404 });
}

    