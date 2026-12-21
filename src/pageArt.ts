// A transparent image keeps the mark out of the editable document text.
let last = "",
  image = "";
export function stamp(text: string) {
  if (!text) return "";
  if (text === last) return image;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1200;
  const c = canvas.getContext("2d");
  c.translate(600, 600);
  c.rotate(-Math.PI / 4);
  c.font = "bold 164px Arial";
  c.fillStyle = "rgba(98,115,138,0.21)";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, 0, 0, 1380);
  last = text;
  image = canvas.toDataURL();
  return image;
}
export function pageArt(data) {
  return {
    backgroundColor: data.pageColor || "#ffffff",
    backgroundImage: data.watermark
      ? 'url("' + stamp(data.watermark) + '")'
      : "none",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    backgroundSize: "80% auto",
    outline: data.pageBorder ? "2px solid " + data.pageBorder : undefined,
    outlineOffset: "-22px",
    printColorAdjust: "exact" as const,
  };
}
