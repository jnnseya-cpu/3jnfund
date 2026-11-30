import { adminDb } from '@/core/firebase';
import type { Project } from '@/core/types';
import slugify from 'slugify';

/**
 * Creates a new project document in Firestore.
 * @param data - The project data to save.
 * @returns The created project data including its new ID.
 */
export async function createProject(
  data: Partial<Project>
): Promise<Project> {
  const slug = slugify(data.title || 'new-project', { lower: true, strict: true });

  const docRef = adminDb.collection('projects').doc();
  
  const projectData: Project = {
    id: docRef.id,
    slug,
    status: 'submitted',
    raisedAmount: 0,
    investorCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...data,
  } as Project;

  await docRef.set(projectData);

  return projectData;
}

/**
 * Updates a project document in Firestore.
 * @param projectId - The ID of the project to update.
 * @param data - The data to update.
 */
export async function updateProject(
  projectId: string,
  data: Partial<Project>
): Promise<void> {
  const projectDocRef = adminDb.collection('projects').doc(projectId);
  await projectDocRef.update({
    ...data,
    updatedAt: new Date().toISOString(),
  });
}
