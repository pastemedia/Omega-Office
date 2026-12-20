import CFB from "cfb";
import JSZip from "jszip";
import fs from "node:fs";
// A synthetic module stream with a source offset and literal compression chunks.
// Never launches Office or invokes any native macro engine.
function container(bytes) {
  const parts = [];
  for (let i = 0; i < bytes.length; i += 8)
    parts.push(Buffer.from([0]), bytes.subarray(i, i + 8));
  const data = Buffer.concat(parts);
  const header = Buffer.from([1, 0, 0]);
  header.writeUInt16LE(0xb000 | (data.length - 1), 1);
  return Buffer.concat([header, data]);
}
function record(id, bytes) {
  const b = Buffer.alloc(6);
  b.writeUInt16LE(id);
  b.writeUInt32LE(bytes.length, 2);
  return Buffer.concat([b, Buffer.from(bytes)]);
}
export async function fixture(input, dest) {
  const source = Buffer.from(
    `Attribute VB_Name = "Prices"
Option Explicit
Private Function Net(ByVal x As Double, ByVal y As Double) As Double
 Net = x - y
 Exit Function
 Net = 0
End Function
Private Sub RecordNet(ByVal i As Long)
 Cells(i,14).Value = Net(Cells(i,2).Value,Cells(i,3).Value)
End Sub
Public Sub Main()
 For i = 2 To 6
  Call RecordNet(i)
 Next i
End Sub`.replaceAll("\n", "\r\n"),
  );
  const dir = Buffer.concat([
    record(3, [228, 4]),
    record(15, [1, 0]),
    record(19, [0, 0]),
    record(25, "Prices"),
    record(26, "Prices"),
    record(49, [4, 0, 0, 0]),
    record(33, []),
    record(43, []),
  ]);
  const store = CFB.utils.cfb_new();
  CFB.utils.cfb_add(store, "PROJECT", Buffer.from("Module=Prices\r\n"));
  CFB.utils.cfb_add(store, "VBA/dir", container(dir));
  CFB.utils.cfb_add(
    store,
    "VBA/Prices",
    Buffer.concat([Buffer.alloc(4), container(source)]),
  );
  const zip = await JSZip.loadAsync(fs.readFileSync(input));
  zip.file("xl/vbaProject.bin", CFB.write(store, { type: "buffer" }));
  fs.writeFileSync(dest, await zip.generateAsync({ type: "nodebuffer" }));
}
