import ReactDOM from 'react-dom/client';
import { RouterProvider } from '@tanstack/react-router';

import { AppProvider } from '#/app/provider';
import { router } from '#/app/router';
import { watchSessionExpiry } from '#/app/session-expiry';
import '#/styles.css';

// `index.html` ships a title so the tab is not empty during the boot (see
// `htmlWording` in vite.config.ts). From here on the routes' `head` owns it,
// and React hoists its own `<title>` into the document head — the boot one has
// to go, or the page would carry two of them.
document.querySelector('title[data-boot-title]')?.remove();

// Subscribes to the query cache, so it has to be in place before the first
// render puts anything in it.
watchSessionExpiry();

const rootElement = document.getElementById('app')!;

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <AppProvider>
      <RouterProvider router={router} />
    </AppProvider>,
  );
}
