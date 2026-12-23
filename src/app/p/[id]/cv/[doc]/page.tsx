import { DocPage } from '../../../../../ui/pages/DocPage.tsx';
export default async function Page({ params }: { params: Promise<{ doc: string }> }) {
  return <DocPage doc={(await params).doc} />;
}
