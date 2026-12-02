import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ContentPage } from '@/components/landing/content-page';
import { JsonLd } from '@/components/seo/json-ld';
import { backendGet } from '@/lib/backend';
import { getLang, getT } from '@/lib/i18n-server';
import { localeOf } from '@3jn/shared/i18n';
import { siteUrl } from '@3jn/shared/site';

export const dynamic = 'force-dynamic';

type Post = { slug: string; title: string; excerpt: string; metaDescription: string; heroImageUrl: string | null; publishedAt: string | null; keywords: string[] };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    alternates: { canonical: '/blog' },
    title: t('Journal: crowdfunding, investing and raising capital | 3JN Fund'),
    description: t('Guides and insights on equity and revenue-share crowdfunding: how to invest in growing businesses worldwide, and how founders raise capital from their crowd.'),
  };
}

export default async function BlogPage() {
  const t = await getT();
  const locale = localeOf(await getLang());
  const posts = (await backendGet<{ posts: Post[] }>('/v1/blog').catch(() => null))?.posts ?? [];
  const url = siteUrl();
  return (
    <ContentPage
      eyebrow={t('Journal')}
      title={t('Ideas worth backing.')}
      intro={t('Guides and insights on crowdfunding, investing in growing businesses worldwide, and raising capital from your crowd.')}
    >
      {posts.length > 0 && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'Blog',
            name: '3JN Fund Journal',
            url: `${url}/blog`,
            blogPost: posts.slice(0, 20).map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: `${url}/blog/${p.slug}`, ...(p.publishedAt ? { datePublished: p.publishedAt } : {}) })),
          }}
        />
      )}
      {posts.length === 0 ? (
        <p className="panel p-8 text-center text-[hsl(var(--lux-muted))]">{t('New articles are on their way. In the meantime, see how it works or browse the open opportunities.')}</p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {posts.map((p) => (
            <article key={p.slug} className="panel flex flex-col overflow-hidden">
              {p.heroImageUrl && !p.heroImageUrl.includes('placeholder') && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.heroImageUrl} alt="" loading="lazy" className="h-48 w-full object-cover" />
              )}
              <div className="flex flex-1 flex-col p-6">
                {p.publishedAt && <time dateTime={p.publishedAt} className="text-xs text-[hsl(var(--lux-muted))]">{new Date(p.publishedAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })}</time>}
                <h2 className="font-display mt-2 text-2xl leading-tight">
                  <Link href={`/blog/${p.slug}`} className="hover:underline">{p.title}</Link>
                </h2>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-[hsl(var(--lux-muted))]">{p.excerpt || p.metaDescription}</p>
                <Link href={`/blog/${p.slug}`} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#d9c99f] hover:underline">
                  {t('Read the article')} <ArrowRight size={14} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </ContentPage>
  );
}
