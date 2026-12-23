const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld(
  "office",
  Object.fromEntries(
    [
      "checkRelease",
      "visitRelease",
      "prepareRelease",
      "showRelease",
      "officeOriginal",
      "listSystemFonts",
      "takePendingFile",
      "writerCapture",
      "writerView",
      "writerPaste",
      "importModel",
      "presenter",
      "printBytes",
      "pressPDF",
      "save",
      "begin",
      "frame",
      "end",
    ].map((name) => [name, (...args) => ipcRenderer.invoke(name, ...args)]),
  ),
);
ipcRenderer.on("advance", (_, key) =>
  window.dispatchEvent(new KeyboardEvent("keydown", { key })),
);
ipcRenderer.on("readerClosed", () =>
  window.dispatchEvent(new Event("readerClosed")),
);
ipcRenderer.on("openExternalFile", (_, payload) =>
  window.dispatchEvent(new CustomEvent("omegaOpenFile", { detail: payload })),
);
