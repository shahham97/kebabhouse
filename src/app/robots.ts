import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  const disallowed = [
    '/api/',
    '/checkout',
    '/order/',
    '/account',
    '/account/',
    '/login',
    '/review/',
  ];

  const aiAndSearchAgents = [
    '*',
    'Googlebot',
    'Bingbot',
    'Applebot',
    'DuckDuckBot',
    'Google-Extended',
    'OAI-SearchBot',
    'ChatGPT-User',
    'GPTBot',
    'PerplexityBot',
    'Perplexity-User',
    'ClaudeBot',
    'Claude-SearchBot',
    'Applebot-Extended',
  ];

  return {
    rules: aiAndSearchAgents.map((userAgent) => ({
      userAgent,
      allow: '/',
      disallow: disallowed,
    })),
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
