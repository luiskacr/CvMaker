import { redirect } from 'next/navigation';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/p/${(await params).id}/career?tab=linkedin`);
}
