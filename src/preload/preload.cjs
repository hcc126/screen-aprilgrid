"use strict";

const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, listener) {
  if (typeof listener !== "function") {
    throw new TypeError("The event listener must be a function");
  }

  const wrappedListener = (_event, value) => listener(value);
  ipcRenderer.on(channel, wrappedListener);
  return () => ipcRenderer.removeListener(channel, wrappedListener);
}

contextBridge.exposeInMainWorld("aprilGridDesktop", Object.freeze({
  getDisplayInfo: () => ipcRenderer.invoke("aprilgrid:get-display-info"),
  setFullscreen: (enabled) => ipcRenderer.invoke("aprilgrid:set-fullscreen", enabled),
  saveYaml: (contents, specId) => ipcRenderer.invoke("aprilgrid:save-yaml", contents, specId),
  onDisplayChanged: (listener) => subscribe("aprilgrid:display-changed", listener),
  onFullscreenChanged: (listener) => subscribe("aprilgrid:fullscreen-changed", listener)
}));
