import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@baps-sabha/shared'],
  compress: true,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ['lucide-react', '@supabase/supabase-js'],
  },
};

export default nextConfig;
