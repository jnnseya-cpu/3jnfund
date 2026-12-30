
import { siteUrl } from '@3jn/shared/site';
import { MetadataRoute } from 'next';
import { backendGet } from '@/lib/backend';

// Built per request from live data (a cheap query), so new raises appear at once.
export const dynamic = 'force-dynamic';

type Entry = { slug: string; updatedAt: Date };

/** Every public raise and published article. */
async function fetchDynamic(): Promise<{ projects: Entry[]; posts: Entry[] }> {
  try {
    const data = await backendGet<{ projects: { slug: string; updatedAt: string }[]; posts?: { slug: string; updatedAt: string }[] }>('/v1/sitemap');
    const map = (xs: { slug: string; updatedAt: string }[] = []) => xs.map((p) => ({ slug: p.slug, updatedAt: new Date(p.updatedAt) }));
    return { projects: map(data?.projects), posts: map(data?.posts) };
  } catch {
    return { projects: [], posts: [] };
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteUrl();

  const { projects, posts } = await fetchDynamic();

  const projectUrls = projects.map((project) => ({
    url: `${baseUrl}/projects/${project.slug}`,
    lastModified: project.updatedAt,
    changeFrequency: 'daily' as const,
    priority: 0.8,
  }));

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/projects`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/how-it-works`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/fee-policy`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/learn`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
  ];

  const postUrls = posts.map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: post.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }));

  const morePages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/blog`, lastModified: posts[0]?.updatedAt ?? new Date(), changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/signup`, changeFrequency: 'yearly', priority: 0.6 },
    { url: `${baseUrl}/security`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/risks`, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${baseUrl}/terms`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
  ];

  return [...staticPages, ...morePages, ...projectUrls, ...postUrls];
}
