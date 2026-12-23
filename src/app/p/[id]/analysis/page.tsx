import { Suspense } from 'react';
import { AnalysisPage } from '../../../../ui/pages/AnalysisPage.tsx';
export default function Page() {
  return (
    <Suspense>
      <AnalysisPage />
    </Suspense>
  );
}
