import type { AdhanBridgeApi } from '../electron/preload';

declare global {
  interface Window {
    adhanApi: AdhanBridgeApi;
  }
}
export {};
