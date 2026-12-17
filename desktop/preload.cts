'use strict';
// Runs in the sandboxed page before Foundry's own code. It offers only the
// update check (Settings → Updates and the update window) and the line to
// Foundry's native geometry engine; no file access.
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
    // The native engine: its port comes back below, as a window message.
    engineConnect: (token: number) => ipcRenderer.send('engine:connect', Number(token)),
    // Ends that engine at once, even in the middle of a calculation (Cancel).
    engineStop: (token: number) => ipcRenderer.send('engine:stop', Number(token)),
  } satisfies DesktopBridge),
);

// A port to a native engine process (desktop/main.cts) goes to the page as a window message; the page's engine
// client (src/native/engine-client.ts) takes it. A process that stopped on its own is told the same way.
// (The desktop typecheck has no DOM types, hence the cast.)
const page = globalThis as unknown as { postMessage(message: unknown, origin: string, transfer?: unknown[]): void };
ipcRenderer.on('engine:port', (event, message: { token: number; unavailable?: string }) =>
  page.postMessage({ foundryEnginePort: message.token, unavailable: message.unavailable }, '*', event.ports),
);
ipcRenderer.on('engine:stopped', (_event, message: { token: number; code: number }) =>
  page.postMessage({ foundryEngineStopped: message.token, code: message.code }, '*'),
);
