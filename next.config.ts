import type {NextConfig} from 'next';
import withPWAInit from '@ducanh2912/next-pwa';

const withPWA = withPWAInit({
    dest: 'public',
    sw: 'sw.js', // This is the output filename in the public folder
    disable: true,
});

const nextConfig: NextConfig = {
  output: 'standalone',
  // Hostinger expects the build output in ./build
  distDir: 'build',
  /* config options here */
  turbopack: {
    resolveAlias: {
      'firebase/firestore': './src/lib/local-firestore-shim.ts',
    },
  },
  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      'firebase/firestore': require('path').resolve(__dirname, 'src/lib/local-firestore-shim.ts'),
    };
    return config;
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '50mb',
    },
  },
  allowedDevOrigins: ['100.89.98.69', '100.89.98.69:9002', '192.168.70.125', '192.168.70.125:9002', 'localhost', 'localhost:9002', '127.0.0.1', '127.0.0.1:9002'],
  generateBuildId: async () => {
    return 'crest-build-id-' + Date.now();
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;

