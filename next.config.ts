import type { NextConfig } from 'next';
const config: NextConfig = {
  // Permite compilar una copia de prueba sin tocar la app que está abierta.
  distDir: process.env.CVMAKER_DIST ?? '.next',
  serverExternalPackages: ['playwright-core', 'unpdf', 'mammoth', 'docx'],
  devIndicators: false,
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
};
export default config;
