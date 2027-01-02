/** 桌面版（Electron）桥接类型与访问器；Web 版下为 null。 */

export interface DesktopState {
  online: boolean;
  port: number;
  lanUrl: string | null;
  tunnelUrl: string | null;
  tunnelProvider: 'cloudflare' | 'tailscale';
  tunnelBusy: boolean;
  hasCloudflared: boolean;
  hasTailscaleInstaller: boolean;
  tailscaleInstalled: boolean;
  tailscaleDns: string | null;
  tailscaleActionUrl: string | null;
  error?: string;
  version: string;
}

export interface DesktopBridge {
  getState: () => Promise<DesktopState>;
  setOnline: (value: boolean) => Promise<DesktopState>;
  setTunnelProvider: (value: 'cloudflare' | 'tailscale') => Promise<DesktopState>;
  installTailscale: () => Promise<DesktopState>;
  refreshTailscale: () => Promise<DesktopState>;
  openTunnelSetup: () => Promise<boolean>;
  startTunnel: () => Promise<DesktopState>;
  stopTunnel: () => Promise<DesktopState>;
  copy: (text: string) => Promise<boolean>;
  open: (url: string) => Promise<boolean>;
  onState: (callback: (state: DesktopState) => void) => () => void;
}

export function getDesktop(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { desktop?: DesktopBridge }).desktop;
  return bridge ?? null;
}

/** 把 http(s) 页面地址换成对应的 WebSocket 中继地址 */
export function relayWsUrl(pageUrl: string | null): string {
  if (!pageUrl) return '';
  return `${pageUrl.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:')}/ws`;
}