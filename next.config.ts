import type { NextConfig } from 'next';
const config: NextConfig = {
  // Permite compilar una copia de prueba sin tocar la app que está abierta.
  distDir: process.env.CVMAKER_DIST ?? '.next',
  // La app de escritorio lleva un servidor autónomo con solo lo necesario.
  output: process.env.CVMAKER_STANDALONE ? 'standalone' : undefined,
  serverExternalPackages: ['playwright-core', 'unpdf', 'mammoth', 'docx'],
  devIndicators: false,
  poweredByHeader: false,
  turbopack: { root: import.meta.dirname },
};
export default config;
