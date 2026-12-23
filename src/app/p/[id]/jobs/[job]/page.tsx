import { JobPage } from '../../../../../ui/pages/JobPage.tsx';
export default async function Page({ params }: { params: Promise<{ job: string }> }) {
  return <JobPage job={(await params).job} />;
}
