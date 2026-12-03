/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    config.resolve.alias.canvas = false; // pdfjs: tidak butuh node-canvas di browser
    return config;
  },
};
export default nextConfig;
