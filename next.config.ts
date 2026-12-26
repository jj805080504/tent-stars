import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // 빌드 작업자마다 GenRank 를 따로 부르면 429 가 나서 정적 쪽이 스냅샷으로 굳는다
  experimental: { cpus: 1 },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
