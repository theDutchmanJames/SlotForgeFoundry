'use strict';
// Runs in the sandboxed page before Foundry's own code. It offers only the
// update check (Settings → Updates and the update window); no file access.
import type { DesktopBridge } from '../src/types.ts';
const { contextBridge, ipcRenderer }: typeof import('electron') = require('electron');

contextBridge.exposeInMainWorld(
  'slotforgeDesktop',
  Object.freeze({
    desktop: true,
    platform: process.platform,
    // Update check; resolves to { ok, value } or { error }.
    updateCheck: (action: string, payload?: unknown) => ipcRenderer.invoke('update:action', String(action), payload),
    onUpdateChange: (callback: () => void) => ipcRenderer.on('update:changed', () => callback()),
  } satisfies DesktopBridge),
);
