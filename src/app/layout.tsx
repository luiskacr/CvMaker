import type { Metadata } from 'next';
import type { ReactNode } from 'react';
// driver.js styles first, so globals.css can restyle the tour with the app's colors.
import 'driver.js/dist/driver.css';
import './globals.css';
// The favicon is src/app/icon.png (generated from the app icon by scripts/build-icon.mjs).
export const metadata: Metadata = { title: 'CvMaker' };
// Applies the saved theme before the first paint, so it does not flash.
// In the desktop app, marks the platform to leave room for the window buttons on Mac.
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
