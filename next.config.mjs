/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.bytepluses.com' },
      { protocol: 'https', hostname: '**.byteplus.com' },
      { protocol: 'https', hostname: '**.volces.com' },
    ],
  },
};

export default nextConfig;
