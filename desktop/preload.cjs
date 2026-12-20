const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "office",
  Object.fromEntries(
    ["presenter", "printBytes", "save", "begin", "frame", "end"].map((name) => [
      name,
      (...args) => ipcRenderer.invoke(name, ...args),
    ]),
  ),
);
ipcRenderer.on("advance", (_, key) =>
  window.dispatchEvent(new KeyboardEvent("keydown", { key })),
);
