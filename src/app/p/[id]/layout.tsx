import type { ReactNode } from 'react';
import { Shell } from '../../../ui/shell.tsx';
export default async function Layout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  return <Shell id={(await params).id}>{children}</Shell>;
}
