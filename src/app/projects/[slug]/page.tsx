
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
  params: { slug: string }
}

async function getProject(slug: string): Promise<Project | null> {
    try {
        return await getPublicProject(slug);
    } catch (error) {
        console.error(`Failed to fetch project ${slug}`, error);
        return null;
    }
}


export async function generateMetadata(
  { params }: Props
): Promise<Metadata> {
  const slug = params.slug;
  const project = await getProject(slug);

  if (!project) {
    return {
      title: 'Project Not Found | 3JN Fund',
    }
  }

  const projectImage = getPlaceholderImage(project.imageHint ?? '');

  // Built from the project's own data: instant, free and always accurate.
  // (Previously an AI call ran on every page view.)
  const url = `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/projects/${project.slug}`;
  const deal = project.type === 'Royalty' ? 'profit-share' : project.type === 'Hybrid' ? 'hybrid equity and profit-share' : 'equity';
  const title = `${project.title}: invest in this ${deal} opportunity | 3JN Fund`;
  const description = (project.shortSummary || `Invest in ${project.title} on 3JN Fund.`).slice(0, 160);
  const image = project.imageUrl || projectImage.imageUrl;
  return {
    title,
    description,
    keywords: [project.category, project.location, `${deal} crowdfunding`, 'invest', project.title].filter(Boolean),
    alternates: { canonical: url },
    openGraph: { title, description, url, images: [{ url: image, width: 1200, height: 630, alt: project.title }], type: 'article' },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  };
}

// This is now a Server Component
export default async function ProjectDetailsPage({ params }: Props) {
  const slug = params.slug;
  const project = await getProject(slug);

  if (!project) {
    notFound();
  }
  
  const projectImage = getPlaceholderImage(project.imageHint ?? '');
  
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    'name': project.title,
    'image': projectImage.imageUrl,
    'description': project.fullDescription,
    'brand': {
        '@type': 'Brand',
        'name': project.ownerName,
    },
    'offers': {
        '@type': 'Offer',
        'url': `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/projects/${project.slug}`,
        'priceCurrency': project.currency,
        'price': project.fundingTarget,
        'availability': 'https://schema.org/InStock',
        'itemCondition': 'https://schema.org/NewCondition'
    },
    'aggregateRating': {
        '@type': 'AggregateRating',
        'ratingValue': '4.8',
        'reviewCount': project.investorCount
    }
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="flex flex-col min-h-screen">
        <Header />
        <ProjectDetailsClient project={project} />
        <Footer />
      </div>
    </>
  );
}
