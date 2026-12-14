"use strict";

const { contextBridge, ipcRenderer } = require("electron");

// Expose the native download bridge only to the application's top-level frame.
// Tool documents run in sandboxed child frames and must not receive this API.
const isMainFrame =
  typeof process.isMainFrame === "boolean" ? process.isMainFrame : window.top === window;

if (isMainFrame) {
  contextBridge.exposeInMainWorld("alp0Desktop", {
    downloadBytes: (url) => ipcRenderer.invoke("alp0:download-release-asset", url),
    mountTool: (payload) => ipcRenderer.invoke("alp0:mount-tool", payload),
    deleteTool: (toolId) => ipcRenderer.invoke("alp0:delete-tool", toolId),
  });
}
