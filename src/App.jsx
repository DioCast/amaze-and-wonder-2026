import React from 'react';
import MainSite from './components/main/MainSite';
import ManagementConsole from './components/console/ManagementConsole';

export default function App() {
  const queryParams = new URLSearchParams(window.location.search);
  const normalizedPath = window.location.pathname.replace(/\/+$/, '');
  const isBetaRoute = queryParams.get('beta') === 'active';
  const isGreenroomRoute = normalizedPath === '/greenroom';

  if (isBetaRoute) {
    return <ManagementConsole env="test" />;
  }

  if (isGreenroomRoute) {
    return <ManagementConsole env="prod" />;
  }

  return <MainSite />;
}
