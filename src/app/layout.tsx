import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
export const metadata: Metadata = { title: 'CvMaker', icons: { icon: 'data:,' } };
// Aplica el tema guardado antes de pintar, para que no parpadee.
// En la app de escritorio marca la plataforma, para dejar espacio a los botones de la ventana en Mac.
const THEME =
  "try{var t=localStorage.getItem('cvmaker.theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;if(/CvMakerDesktop/.test(navigator.userAgent))document.documentElement.dataset.desktop=/Mac/.test(navigator.platform)?'mac':'other'}catch(e){}";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
