import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // the students' files: never kept in a cache on the way
  async headers() {
    return [{ source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] }];
  },
};

export default nextConfig;
