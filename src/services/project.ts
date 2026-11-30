// src/services/project.ts
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDocs,
  query,
  where,
  limit,
  type Firestore,
} from 'firebase/firestore';
import type { Project } from '@/lib/types';
import slugify from 'slugify';

/**
 * @fileOverview Institutional Asset Orchestrator.
 * Standardizes high-readiness data ingestion for the Intelligence OS.
 */

export async function createProject(
  firestore: Firestore,
  data: Partial<Project>
): Promise<string> {
  if (!firestore) throw new Error("OS_PERSISTENCE_OFFLINE");

  const projectsCollectionRef = collection(firestore, 'projects');
  const slug = slugify(data.title || 'new-asset', { lower: true, strict: true });

  const projectData = {
    ...data,
    slug,
    status: data.status || 'DRAFT',
    raisedAmount: 0,
    investorCount: 0,
    aiReadinessScore: data.aiReadinessScore || 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const docRef = await addDoc(projectsCollectionRef, projectData);
  await updateDoc(docRef, { id: docRef.id });

  return docRef.id;
}

export async function getProjectBySlug(
  firestore: Firestore,
  slug: string
): Promise<Project | null> {
  const projectsCollectionRef = collection(firestore, 'projects');
  const q = query(projectsCollectionRef, where('slug', '==', slug), limit(1));
  const querySnapshot = await getDocs(q);

  if (querySnapshot.empty) return null;

  const projectDoc = querySnapshot.docs[0];
  return { id: projectDoc.id, ...projectDoc.data() } as Project;
}

export async function listLiveProjects(firestore: Firestore): Promise<Project[]> {
    const q = query(collection(firestore, 'projects'), where('status', '==', 'LIVE'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Project));
}
