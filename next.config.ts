import type { NextConfig } from 'next';

const config: NextConfig = {
  // Lets a test build run without touching the app that is open (see scripts/desktop.mjs).
  distDir: process.env.CVMAKER_DIST ?? '.next',
  // The desktop app ships a self-contained server with only what it needs.
  output: process.env.CVMAKER_STANDALONE ? 'standalone' : undefined,
  // Prompts and the market catalog are read from disk at runtime: include them in the standalone output.
  outputFileTracingIncludes: { '/api/[...path]': ['./prompts/**/*', './markets/**/*'] },
  serverExternalPackages: ['playwright-core', 'unpdf', 'mammoth', 'docx'],
  devIndicators: false,
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
};

export default config;
