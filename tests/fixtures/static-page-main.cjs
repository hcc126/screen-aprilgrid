"use strict";

const path = require("node:path");
const { app, BrowserWindow } = require("electron");

const pagePath = process.env.APRILGRID_STATIC_PAGE_PATH;
if (!pagePath || !path.isAbsolute(pagePath)) {
  throw new Error("APRILGRID_STATIC_PAGE_PATH must be an absolute path");
}

let mainWindow = null;

app.enableSandbox();
app.whenReady().then(() => {
  mainWindow = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  void mainWindow.loadFile(pagePath);
});

app.on("window-all-closed", () => app.quit());
