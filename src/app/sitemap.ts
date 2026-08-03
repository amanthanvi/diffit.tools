import type { MetadataRoute } from 'next';

const siteUrl = 'https://diffit.tools';

// Required by Next 16 for metadata routes under `output: "export"`.
export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: siteUrl, changeFrequency: 'monthly', priority: 1 },
    { url: `${siteUrl}/diff`, changeFrequency: 'monthly', priority: 0.8 },
  ];
}
