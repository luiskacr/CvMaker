import { Suspense } from 'react';
import { CareerPage } from '../../../../ui/pages/CareerPage.tsx';
export default function Page() {
  return (
    <Suspense>
      <CareerPage />
    </Suspense>
  );
}
