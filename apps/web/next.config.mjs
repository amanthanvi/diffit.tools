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
  webpack: (config) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true,
    };

    config.module.rules.push({
      test: /\.wasm$/,
      type: "webassembly/async",
    });

    return config;
  },
};

export default nextConfig;
