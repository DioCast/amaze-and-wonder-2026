import React from 'react';
import MainSite from './components/main/MainSite';
import ManagementConsole from './components/console/ManagementConsole';

export default function App() {
  const queryParams = new URLSearchParams(window.location.search);
  const showManagementConsole = queryParams.get('beta') === 'active';

  // Route to the authenticated console when ?beta=active is present; otherwise serve the public site
  return showManagementConsole ? <ManagementConsole /> : <MainSite />;
}