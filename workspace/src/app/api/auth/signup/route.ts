// src/app/api/auth/signup/route.ts
import { NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import type { UserRole } from '@/lib/types';
import slugify from 'slugify';

export async function POST(req: Request) {
  try {
    const { email, password, name, role } = (await req.json()) as {
      email: string;
      password?: string;
      name: string;
      role: UserRole;
    };

    if (!email || !name || !role) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }
    
    // For password-based creation
    let userRecord;
    if (password) {
        userRecord = await adminAuth.createUser({
            email,
            password,
            displayName: name,
        });
    } else {
        // If no password, assume it's coming from an external provider
        // and a user record with this email may already exist.
        try {
            userRecord = await adminAuth.getUserByEmail(email);
        } catch (e: any) {
            if (e.code === 'auth/user-not-found') {
                 userRecord = await adminAuth.createUser({
                    email,
                    displayName: name,
                });
            } else {
                throw e;
            }
        }
    }


    const { uid } = userRecord;

    await adminAuth.setCustomUserClaims(uid, { role });

    await adminDb.collection('users').doc(uid).set({
      id: uid,
      name,
      email,
      role,
      createdAt: new Date().toISOString(),
      status: 'active',
      kycStatus: 'not_started',
      fallbackKycStatus: 'not_required',
      payoutBlocked: false,
      avatarHint: `person ${slugify(name, { lower: true })}`,
    }, { merge: true });

    return NextResponse.json({ uid });

  } catch (err: any) {
    console.error('Signup API error', err);
    let errorMessage = 'Internal server error';
    let statusCode = 500;
    if (err.code === 'auth/email-already-exists') {
      errorMessage = 'The email address is already in use by another account.';
      statusCode = 409;
    }
    return NextResponse.json({ error: errorMessage }, { status: statusCode });
  }
}
