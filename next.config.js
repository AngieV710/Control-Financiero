/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: [
      '@prisma/client',
      'pdf-parse',
      'tesseract.js',
      'xmlrpc',
    ],
  },
};

module.exports = nextConfig;