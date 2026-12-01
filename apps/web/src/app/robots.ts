
import { siteUrl } from '@3jn/shared/site';
import { MetadataRoute } from 'next';
 
export default function robots(): MetadataRoute.Robots {
  const baseUrl = siteUrl();
  
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/dashboard/', '/admin/'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
