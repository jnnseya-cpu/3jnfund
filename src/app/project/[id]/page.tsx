'use server';
import { notFound } from 'next/navigation';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { ProjectDetailsClient } from '@/components/project-details-client';
import type { Project } from '@/lib/types';
import { getPublicProject } from '@/lib/api-frontend-services';
import type { Metadata } from 'next';
import { getPlaceholderImage } from '@/lib/assets/placeholder-images';

type Props = {
  params: { id: string }
}

async function getProject(id: string): Promise<Project | null> {
    try {
        return await getPublicProject(id);
    } catch (error) {
        console.error(`OS_PROJECT_FETCH_FAULT: ${id}`, error);
        return null;
    }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getProject(params.id);
  if (!project) return { title: 'Node Not Found | 3JN OS' };

  return {
    title: `${project.title} | Sovereign Asset Node`,
    description: project.shortDescription,
  }
}

export default async function ProjectPage({ params }: Props) {
  const project = await getProject(params.id);
  if (!project) notFound();

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <ProjectDetailsClient project={project} />
      <Footer />
    </div>
  );
}
