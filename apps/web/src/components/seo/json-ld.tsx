import { siteUrl } from '@3jn/shared/site';

/** Structured data for search engines (schema.org JSON-LD). */
export function JsonLd({ data }: { data: object | object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

/** The platform itself, for search engines' knowledge panels and sitelinks. */
export function organizationLd() {
  const url = siteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${url}/#organization`,
    name: '3JN Fund',
    url,
    logo: `${url}/icons/icon-512.png`,
    description: 'A worldwide equity and revenue-share crowdfunding platform. Investors own real shares or a share of revenue in vetted, AI risk-rated businesses.',
    sameAs: [] as string[],
  };
}

/** The website, with a search box that searches the opportunities. */
export function websiteLd() {
  const url = siteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${url}/#website`,
    name: '3JN Fund',
    url,
    publisher: { '@id': `${url}/#organization` },
    potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${url}/projects?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  const url = siteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${url}${it.path}` })),
  };
}
