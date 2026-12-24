import React, { lazy, Suspense } from 'react';
import MainSite from './components/main/MainSite';

const ManagementConsole = lazy(() =>
  import('./components/console/ManagementConsole')
);

const ConsoleLoadingFallback = (
  <div className="min-h-screen bg-[#121212] text-gray-300 flex items-center justify-center text-sm">
    Loading Management Console...
  </div>
);

export default function App() {
  const queryParams = new URLSearchParams(window.location.search);
  const normalizedPath = window.location.pathname.replace(/\/+$/, '');
  const isBetaRoute = queryParams.get('beta') === 'active';
  const isGreenroomRoute = normalizedPath === '/greenroom';

  if (isBetaRoute || isGreenroomRoute) {
    return (
      <Suspense fallback={ConsoleLoadingFallback}>
        <ManagementConsole env={isBetaRoute ? 'test' : 'prod'} />
      </Suspense>
    );
  }

  return <MainSite />;
}
