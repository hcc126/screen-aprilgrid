"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const {
  DEFAULT_TARGET_SPEC_ID,
  TARGET_SPECS
} = require("../shared/core.js");
const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  net,
  protocol,
  screen
} = require("electron");

const APP_ID = "io.github.hcc126.screen-aprilgrid";
const MAX_YAML_BYTES = 16 * 1024;
const APP_SCHEME = "aprilgrid";
const APP_HOST = "app";
const APP_ROOT = app.getAppPath();
const SOURCE_ROOT = path.join(APP_ROOT, "src");
const APP_RESOURCES = new Map([
  ["/index.html", "renderer/index.html"],
  ["/styles.css", "renderer/styles.css"],
  ["/shared/core.js", "shared/core.js"],
  ["/app.js", "renderer/app.js"]
]);

let mainWindow = null;
let displayUpdateTimer = null;
const fullscreenWindows = new WeakSet();

app.enableSandbox();
app.setAppUserModelId(APP_ID);
protocol.registerSchemesAsPrivileged([{
  scheme: APP_SCHEME,
  privileges: {
    standard: true,
    secure: true
  }
}]);

function registerAppProtocol() {
  protocol.handle(APP_SCHEME, (request) => {
    const url = new URL(request.url);
    const relativePath = url.host === APP_HOST ? APP_RESOURCES.get(url.pathname) : null;
    if (!relativePath) {
      return new Response("Not found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }

    return net.fetch(pathToFileURL(path.join(SOURCE_ROOT, relativePath)).toString());
  });
}

function configureApplicationMenu() {
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
    return;
  }

  const menu = Menu.buildFromTemplate([
    {
      label: app.name,
      submenu: [
        { role: "about" },
        { type: "separator" },
        { role: "services" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" }
      ]
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" }
      ]
    },
    {
      label: "View",
      submenu: [{ role: "togglefullscreen" }]
    },
    {
      label: "Window",
      submenu: [
        { role: "minimize" },
        { role: "zoom" },
        { type: "separator" },
        { role: "front" }
      ]
    }
  ]);
  Menu.setApplicationMenu(menu);
}

function windowFromEvent(event) {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) {
    throw new Error("The application window is no longer available");
  }
  return window;
}

function setWindowFullscreen(window, enabled) {
  if (enabled) {
    fullscreenWindows.add(window);
  } else {
    fullscreenWindows.delete(window);
  }
  window.setFullScreen(enabled);
}

function displayInfoFor(window) {
  const display = screen.getDisplayMatching(window.getBounds());
  return Object.freeze({
    id: String(display.id),
    label: display.label || `Display ${display.id}`,
    logicalWidth: display.size.width,
    logicalHeight: display.size.height,
    nativeWidth: Math.round(display.size.width * display.scaleFactor),
    nativeHeight: Math.round(display.size.height * display.scaleFactor),
    scaleFactor: display.scaleFactor,
    rotation: display.rotation
  });
}

function sendDisplayInfo(window) {
  if (!window || window.isDestroyed() || window.webContents.isDestroyed()) {
    return;
  }
  window.webContents.send("aprilgrid:display-changed", displayInfoFor(window));
}

function scheduleDisplayInfo(window) {
  clearTimeout(displayUpdateTimer);
  displayUpdateTimer = setTimeout(() => sendDisplayInfo(window), 100);
}

function registerIpcHandlers() {
  ipcMain.handle("aprilgrid:get-display-info", (event) => {
    return displayInfoFor(windowFromEvent(event));
  });

  ipcMain.handle("aprilgrid:set-fullscreen", (event, enabled) => {
    if (typeof enabled !== "boolean") {
      throw new TypeError("Fullscreen state must be a boolean");
    }

    const window = windowFromEvent(event);
    setWindowFullscreen(window, enabled);
    return enabled;
  });

  ipcMain.handle("aprilgrid:save-yaml", async (event, contents, specId) => {
    if (typeof contents !== "string") {
      throw new TypeError("YAML contents must be a string");
    }
    if (Buffer.byteLength(contents, "utf8") > MAX_YAML_BYTES) {
      throw new RangeError("YAML contents are unexpectedly large");
    }
    const normalizedSpecId = specId === undefined ? DEFAULT_TARGET_SPEC_ID : specId;
    if (
      typeof normalizedSpecId !== "string"
      || !Object.hasOwn(TARGET_SPECS, normalizedSpecId)
    ) {
      throw new RangeError("Unknown AprilGrid target specification");
    }
    const targetSpec = TARGET_SPECS[normalizedSpecId];

    const window = windowFromEvent(event);
    const result = await dialog.showSaveDialog(window, {
      title: "Save AprilGrid YAML",
      defaultPath: path.join(app.getPath("documents"), targetSpec.yamlFileName),
      filters: [
        { name: "YAML", extensions: ["yaml", "yml"] },
        { name: "All files", extensions: ["*"] }
      ],
      properties: ["showOverwriteConfirmation", "createDirectory"]
    });

    if (result.canceled || !result.filePath) {
      return Object.freeze({ status: "canceled" });
    }

    try {
      await fs.writeFile(result.filePath, contents, "utf8");
      return Object.freeze({ status: "saved", filePath: result.filePath });
    } catch (error) {
      dialog.showErrorBox("Could not save YAML", error.message);
      return Object.freeze({ status: "error", message: error.message });
    }
  });
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 760,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: "#ffffff",
    icon: path.join(APP_ROOT, "assets", "icon.png"),
    webPreferences: {
      preload: path.join(APP_ROOT, "src", "preload", "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
      spellcheck: false
    }
  });

  window.webContents.setZoomFactor(1);
  window.webContents.setVisualZoomLevelLimits(1, 1);
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.on("before-input-event", (event, input) => {
    const commandKey = input.control || input.meta;
    const zoomKey = ["+", "=", "-", "0"].includes(input.key);

    if (commandKey && zoomKey) {
      event.preventDefault();
      window.webContents.setZoomFactor(1);
      return;
    }

    if (input.type === "keyDown" && input.key === "F11") {
      event.preventDefault();
      setWindowFullscreen(window, !(fullscreenWindows.has(window) || window.isFullScreen()));
      return;
    }

    if (
      input.type === "keyDown"
      && input.key === "Escape"
      && (fullscreenWindows.has(window) || window.isFullScreen())
    ) {
      event.preventDefault();
      setWindowFullscreen(window, false);
    }
  });

  window.webContents.session.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });

  window.on("enter-full-screen", () => {
    fullscreenWindows.add(window);
    window.webContents.send("aprilgrid:fullscreen-changed", true);
    scheduleDisplayInfo(window);
  });
  window.on("leave-full-screen", () => {
    fullscreenWindows.delete(window);
    window.webContents.send("aprilgrid:fullscreen-changed", false);
    scheduleDisplayInfo(window);
  });
  window.on("move", () => scheduleDisplayInfo(window));
  window.on("closed", () => {
    clearTimeout(displayUpdateTimer);
    if (mainWindow === window) {
      mainWindow = null;
    }
  });

  window.once("ready-to-show", () => {
    window.show();
    sendDisplayInfo(window);
  });

  window.loadURL(`${APP_SCHEME}://${APP_HOST}/index.html`);
  mainWindow = window;
  return window;
}

registerIpcHandlers();

app.whenReady().then(() => {
  registerAppProtocol();
  configureApplicationMenu();
  createWindow();

  screen.on("display-added", () => sendDisplayInfo(mainWindow));
  screen.on("display-removed", () => sendDisplayInfo(mainWindow));
  screen.on("display-metrics-changed", () => sendDisplayInfo(mainWindow));

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
