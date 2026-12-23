import { Suspense } from 'react';
import { SearchPage } from '../../../../ui/pages/SearchPage.tsx';
export default function Page() {
  return (
    <Suspense>
      <SearchPage />
    </Suspense>
  );
}
