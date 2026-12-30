import { contextBridge, ipcRenderer } from 'electron';

const listen = (channel: string) => (cb: (value: any) => void) => {
  const fn = (_: unknown, value: unknown) => cb(value);
  ipcRenderer.on(channel, fn);
  return () => ipcRenderer.off(channel, fn);
};

contextBridge.exposeInMainWorld('orion', {
  invoke: (channel: string, payload?: unknown) => ipcRenderer.invoke('orion', channel, payload),
  onWindowState: listen('window-state'),
  onInstallProgress: listen('install-progress'),
});
