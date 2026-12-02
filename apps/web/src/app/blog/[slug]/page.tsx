import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import { ArrowLeft } from 'lucide-react';
import { ContentPage, CallToAction } from '@/components/landing/content-page';
import { JsonLd, breadcrumbLd } from '@/components/seo/json-ld';
import { backendGet } from '@/lib/backend';
import { getLang, getT } from '@/lib/i18n-server';
import { localeOf } from '@3jn/shared/i18n';
import { siteUrl } from '@3jn/shared/site';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };
type Post = {
  slug: string; title: string; language: string; metaTitle: string; metaDescription: string; keywords: string[]; excerpt: string;
  contentMarkdown: string; heroImageUrl: string | null; publishedAt: string | null; updatedAt: string; status: string;
};

async function load(slug: string) {
  return backendGet<Post>(`/v1/blog/${encodeURIComponent(slug)}`, { asVisitor: true }).catch(() => null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await load((await params).slug);
  if (!post) return { title: 'Article not found | 3JN Fund', robots: { index: false } };
  const url = `${siteUrl()}/blog/${post.slug}`;
  return {
    title: post.metaTitle,
    description: post.metaDescription,
    keywords: post.keywords,
    alternates: { canonical: url },
    // Drafts (previewed by staff) must never be indexed.
    ...(post.status !== 'published' ? { robots: { index: false, follow: false } } : {}),
    openGraph: { type: 'article', title: post.metaTitle, description: post.metaDescription, url, siteName: '3JN Fund', ...(post.publishedAt ? { publishedTime: post.publishedAt } : {}), modifiedTime: post.updatedAt },
    twitter: { card: 'summary_large_image', title: post.metaTitle, description: post.metaDescription },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const post = await load((await params).slug);
  if (!post) notFound();
  const t = await getT();
  const locale = localeOf(await getLang());
  const url = siteUrl();
  // The article's own first heading is the page title; drop it from the body to avoid two titles.
  const body = post.contentMarkdown.replace(/^\s*#\s+[^\n]*\n+/, '');
  return (
    <ContentPage
      eyebrow={t('Journal')}
      title={post.title}
      intro={post.publishedAt ? <time dateTime={post.publishedAt}>{new Date(post.publishedAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</time> : undefined}
    >
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: post.title,
            description: post.metaDescription,
            keywords: post.keywords.join(', '),
            inLanguage: post.language,
            mainEntityOfPage: `${url}/blog/${post.slug}`,
            ...(post.publishedAt ? { datePublished: post.publishedAt } : {}),
            dateModified: post.updatedAt,
            author: { '@type': 'Organization', name: '3JN Fund', url },
            publisher: { '@id': `${url}/#organization` },
          },
          breadcrumbLd([{ name: t('Journal'), path: '/blog' }, { name: post.title, path: `/blog/${post.slug}` }]),
        ]}
      />
      <article lang={post.language} className="prose-lux max-w-3xl space-y-5 text-lg leading-relaxed text-[hsl(var(--lux-text)/0.9)] [&_a]:text-[#d9c99f] [&_a]:underline [&_h2]:font-display [&_h2]:mt-10 [&_h2]:text-3xl [&_h3]:mt-8 [&_h3]:text-xl [&_h3]:font-bold [&_li]:ml-6 [&_ol]:list-decimal [&_strong]:text-white [&_ul]:list-disc">
        <ReactMarkdown>{body}</ReactMarkdown>
      </article>
      <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#d9c99f] hover:underline">
        <ArrowLeft size={14} /> {t('All articles')}
      </Link>
      <CallToAction />
    </ContentPage>
  );
}
