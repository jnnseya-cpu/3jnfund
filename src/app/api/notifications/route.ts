import { NextResponse } from 'next/server';
import type { Notification } from '@/lib/types';
import { initializeFirebase } from '@/firebase';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { adminAuth } from '@/lib/firebase-admin';

/**
 * @fileOverview Next.js Notification Node (Parity Layer).
 * Synchronized with the express backend for resilient ingest.
 */

async function fetchNotificationsForUser(firestore: any, userId: string): Promise<Notification[]> {
  const notificationsRef = collection(firestore, 'notifications');
  const q = query(notificationsRef, where('userId', '==', userId));
  const querySnapshot = await getDocs(q);
  const notifications: Notification[] = [];
  querySnapshot.forEach((doc) => {
    notifications.push({ id: doc.id, ...doc.data() } as Notification);
  });
  
  // Resilient sort Cycle
  return notifications.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export async function GET(request: Request) {
  try {
    const idToken = request.headers.get('Authorization')?.split('Bearer ')[1] || '';
    if (!idToken) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const decodedToken = await adminAuth.verifyIdToken(idToken);
    const userId = decodedToken.uid;
    
    const { firebaseApp } = initializeFirebase();
    const firestore = (await import('firebase/firestore')).getFirestore(firebaseApp);

    const allNotifications = await fetchNotificationsForUser(firestore, userId);
    return NextResponse.json(allNotifications.slice(0, 20));
  } catch (error) {
    console.error('OS_API_NOTIF_FAULT:', error);
    if ((error as any).code?.includes('auth/')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
