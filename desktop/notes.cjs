const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("notes", {
  listen: (fn) => ipcRenderer.on("notes", (_, s) => fn(s)),
  send: (key) => ipcRenderer.send("advance", key),
});
