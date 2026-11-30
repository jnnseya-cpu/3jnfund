
import { Request, Response, NextFunction } from 'express';
import { adminAuth, adminDb } from '@/core/firebase';

export const signup = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { idToken, name, email, role } = req.body;
        if (!idToken || !name || !email || !role) {
            return res.status(400).json({ error: 'Missing required fields for signup' });
        }

        const decodedToken = await adminAuth.verifyIdToken(idToken);
        const uid = decodedToken.uid;

        // Create user document in Firestore first, with all essential fields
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
        }, { merge: true });

        // Set custom claims if needed
        await adminAuth.setCustomUserClaims(uid, { role });

        // Then, create the session cookie
        const expiresIn = 60 * 60 * 24 * 14 * 1000; // 14 days
        const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });

        const options = {
            maxAge: expiresIn,
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            path: '/',
            sameSite: 'lax' as const,
        };

        res.cookie('session', sessionCookie, options);
        res.status(201).json({ status: 'success' });

    } catch (err) {
        next(err);
    }
}


export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: 'Missing idToken' });
    }

    const expiresIn = 60 * 60 * 24 * 14 * 1000; // 14 days
    const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });

    const options = {
      maxAge: expiresIn,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      sameSite: 'lax' as const,
    };

    res.cookie('session', sessionCookie, options);
    res.status(200).json({ status: 'success' });
  } catch (err) {
    next(err);
  }
};

export const logout = (req: Request, res: Response, next: NextFunction) => {
  try {
    res.clearCookie('session');
    res.status(200).json({ status: 'success' });
  } catch (err) {
    next(err);
  }
};
