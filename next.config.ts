import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';
/**
 * The page may only talk to CvMaker itself: even if untrusted text (a posting, an email, an AI answer) ever
 * got into the page, it could not send personal data anywhere else, load scripts or be framed by a website.
 * No 'upgrade-insecure-requests': the app is served over http://localhost.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws:' : ''}`,
  "media-src 'self' blob:",
  "frame-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');
const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), payment=(), usb=(), microphone=(self)' },
];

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
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  turbopack: { root: import.meta.dirname },
};

export default config;
