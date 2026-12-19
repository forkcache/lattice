import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installBootGate, installTooltips } from '@lattice/ui/core';
import { App } from './App';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
installTooltips();
installBootGate();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
