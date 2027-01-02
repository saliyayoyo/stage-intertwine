const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  getState: () => ipcRenderer.invoke('desktop:state'),
  setOnline: (value) => ipcRenderer.invoke('desktop:set-online', value),
  setTunnelProvider: (value) => ipcRenderer.invoke('desktop:set-tunnel-provider', value),
  installTailscale: () => ipcRenderer.invoke('desktop:install-tailscale'),
  refreshTailscale: () => ipcRenderer.invoke('desktop:refresh-tailscale'),
  openTunnelSetup: () => ipcRenderer.invoke('desktop:open-tunnel-setup'),
  startTunnel: () => ipcRenderer.invoke('desktop:tunnel-start'),
  stopTunnel: () => ipcRenderer.invoke('desktop:tunnel-stop'),
  copy: (text) => ipcRenderer.invoke('desktop:copy', text),
  open: (url) => ipcRenderer.invoke('desktop:open', url),
  onState: (callback) => {
    const handler = (_event, state) => callback(state);
    ipcRenderer.on('desktop:state', handler);
    return () => ipcRenderer.removeListener('desktop:state', handler);
  },
});