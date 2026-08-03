/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@diffit/ui"],
  output: "export",
  eslint: {
    ignoreDuringBuilds: true, // TODO: fix pre-existing import ordering issues then set to false
  },
  typescript: {
    ignoreBuildErrors: false,
  },
};

export default nextConfig;
