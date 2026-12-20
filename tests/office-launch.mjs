import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { openOriginal } from "../desktop/office.cjs";
for (const [file, host, allow] of [
  ["C:\\Reports & notes\\final.xlsm", "Excel", true],
  ["D:\\Example.DOCM", "Word", true],
  ["C:\\Cancel.xlsx", "Excel", false],
  ["C:\\Bad.exe", null, false],
  ["\\\\example\\remote\\demo.docx", null, false],
]) {
  let calls = 0;
  const dialog = {
    showOpenDialog: async () => ({ filePaths: [file] }),
    showMessageBox: async (_, options) => {
      assert.equal(options.defaultId, 0);
      assert.equal(options.cancelId, 0);
      return { response: allow ? 1 : 0 };
    },
  };
  await openOriginal(
    null,
    dialog,
    async (app) => {
      assert.equal(app, host);
      return app + ".exe";
    },
    (exe, args, opts) => {
      calls++;
      assert.equal(exe, host + ".exe");
      assert.deepEqual(args, [file]);
      assert.equal(opts.shell, false);
      const child = new EventEmitter();
      child.unref = () => {};
      queueMicrotask(() => child.emit("spawn"));
      return child;
    },
  );
  assert.equal(calls, Number(allow));
}
console.log("Office routing and cancellation with simulated hosts passed");
