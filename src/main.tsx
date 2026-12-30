import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/opsz.css';
import './styles/base.css';
import './styles/setup.css';
import './styles/app.css';
import { App } from './App';
import { applyTheme, setCustomThemes } from './lib/themes';
import { hasScene, useStore } from './lib/store';
import { Setup } from './setup/Setup';

const applyLook = () => {
  const { settings } = useStore.getState();
  const { theme, accent, glass, motion, customThemes } = settings;
  setCustomThemes(customThemes);
  applyTheme(theme, accent);
  document.documentElement.toggleAttribute('data-solid', !glass);
  document.documentElement.toggleAttribute('data-still', !motion);
  document.documentElement.toggleAttribute('data-scene', hasScene(settings));
};
applyLook();
useStore.subscribe((s, prev) => s.settings !== prev.settings && applyLook());

createRoot(document.getElementById('root')!).render(
  <StrictMode>{location.hash === '#app' ? <App /> : <Setup />}</StrictMode>,
);