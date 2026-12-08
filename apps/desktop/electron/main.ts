import { app, BrowserWindow, ipcMain, Menu, shell } from "electron";
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { homedir } from "node:os";
import { appendFile } from "node:fs/promises";

const isDevelopment = !app.isPackaged;
let mainWindow: BrowserWindow | undefined;

function log(message: string) {
  const logPath = join(app.getPath("userData"), "lolaspeak.log");
  void appendFile(logPath, `${new Date().toISOString()} ${message}\n`).catch(() => undefined);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 390,
    minHeight: 600,
    webPreferences: {
      preload: resolve(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: { ...details.responseHeaders,
      "Content-Security-Policy": ["default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' http://127.0.0.1:3001; font-src 'self';"]
    }});
  });

  if (isDevelopment) {
    void mainWindow.loadURL(process.env.WEB_URL || "http://127.0.0.1:5173");
  } else {
    const indexPath = join(process.resourcesPath, "web", "index.html");
    if (!existsSync(indexPath)) throw new Error(`Packaged frontend not found: ${indexPath}`);
    void mainWindow.loadFile(indexPath);
  }
  mainWindow.on("closed", () => { mainWindow = undefined; });
}

function createMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "Lola Speak", submenu: [
      { role: "reload" }, { role: "toggleDevTools", visible: isDevelopment }, { role: "quit" },
    ]},
  ]));
}

ipcMain.handle("app:getConfig", () => ({
  apiUrl: process.env.API_URL || "http://127.0.0.1:3001/api/v1",
  localConfigDirectory: app.getPath("userData"),
}));

ipcMain.handle("storage:readText", async (_event, relativePath: unknown) => {
  if (typeof relativePath !== "string" || !/^[a-zA-Z0-9._/-]+$/.test(relativePath) || relativePath.includes("..")) {
    throw new Error("Invalid storage path");
  }
  const root = resolve(homedir(), ".lolaspeak", "storage");
  const { readFile } = await import("node:fs/promises");
  return readFile(resolve(root, relativePath), "utf8");
});

app.whenReady().then(() => {
  createMenu();
  createWindow();
  log("Application started");
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
