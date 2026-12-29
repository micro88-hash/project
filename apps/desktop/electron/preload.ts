/** All that the page can ask of the PC. The rest is the web version. */
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('lolaDesktop', {
  version: process.argv.find((a) => a.startsWith('--lola-version='))?.slice('--lola-version='.length) ?? '',
  saveFile: (name: string, bytes: Uint8Array): Promise<boolean> => ipcRenderer.invoke('file:save', name, bytes),
  openFile: (extensions: string[]): Promise<{ name: string; bytes: Uint8Array } | null> => ipcRenderer.invoke('file:open', extensions),
  focus: (): Promise<void> => ipcRenderer.invoke('window:focus'),
  remind: (plan: { at: number; title: string; text: string }[]): Promise<void> => ipcRenderer.invoke('reminder:set', plan),
});
