import type { MetadataRoute } from 'next';

const siteUrl = 'https://diffit.tools';

// Required by Next 16 for metadata routes under `output: "export"`.
export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  // One surface. /diff still resolves for old share links but is marked
  // noindex and canonicalised to the root, so it does not belong here.
  return [{ url: siteUrl, changeFrequency: 'monthly', priority: 1 }];
}
