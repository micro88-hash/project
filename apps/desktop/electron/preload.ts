import { contextBridge, ipcRenderer } from "electron";

const api = {
  getConfig: () => ipcRenderer.invoke("app:getConfig"),
  readTextResource: (relativePath: string) => ipcRenderer.invoke("storage:readText", relativePath),
};

contextBridge.exposeInMainWorld("lolaDesktop", api);
