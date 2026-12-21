const { contextBridge, ipcRenderer } = require("electron");
let latest, listen;
ipcRenderer.on("readerData", (_, value) => {
  latest = value;
  listen?.(value);
});
contextBridge.exposeInMainWorld("reader", {
  subscribe(callback) {
    listen = callback;
    if (latest) callback(latest);
  },
});
