import { lazy, StrictMode, Suspense, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import '@fontsource-variable/ibm-plex-sans/index.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import './index.css';
import { Shell } from './ui/Shell';
import { PAGES, pathOf, type PageId } from './ui/nav';
import Overview from './ui/pages/Overview';
import { connect } from './store/twin';
import { keepResults } from './store/results';
import { keepTrails } from './store/trails';
import { keepSound } from './store/sound';

const BUILT: Record<PageId, ComponentType> = {
  overview: Overview, port3d: lazy(() => import('./ui/pages/Port3D')),
  alarms: lazy(() => import('./ui/pages/AlarmsPage')), trends: lazy(() => import('./ui/pages/TrendsPage')), weather: lazy(() => import('./ui/pages/WeatherPage')),
  calls: lazy(() => import('./ui/pages/CallsPage')), vts: lazy(() => import('./ui/pages/VtsPage')), pilotage: lazy(() => import('./ui/pages/PilotagePage')), channel: lazy(() => import('./ui/pages/ChannelPage')),
  cranes: lazy(() => import('./ui/pages/CranesPage')), yard: lazy(() => import('./ui/pages/YardPage')), gate: lazy(() => import('./ui/pages/GatePage')),
  bulk: lazy(() => import('./ui/pages/BulkPage')), liquid: lazy(() => import('./ui/pages/LiquidPage')), cruise: lazy(() => import('./ui/pages/CruisePage')), services: lazy(() => import('./ui/pages/ServicesPage')),
  fire: lazy(() => import('./ui/pages/FirePage')), security: lazy(() => import('./ui/pages/SecurityPage')),
  it: lazy(() => import('./ui/pages/ItPage')), energy: lazy(() => import('./ui/pages/EnergyPage')), assets: lazy(() => import('./ui/pages/AssetsPage')), reports: lazy(() => import('./ui/pages/ReportsPage')),
  controls: lazy(() => import('./ui/pages/ControlsPage')),
  power: lazy(() => import('./ui/pages/PowerPage')), water: lazy(() => import('./ui/pages/WaterPage')), learning: lazy(() => import('./ui/pages/LearningPage')), simulation: lazy(() => import('./ui/pages/SimulationPage')), admin: lazy(() => import('./ui/pages/AdminPage')),
};
connect();
keepResults();
keepTrails();
keepSound();
const router = createBrowserRouter([{ element: <Shell />, children: [
  ...PAGES.map((id) => { const C = BUILT[id]; return { path: pathOf(id), element: <Suspense fallback={null}><C /></Suspense> }; }),
  { path: '*', element: <Navigate to="/" replace /> },
] }]);
createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('/sw.js');
