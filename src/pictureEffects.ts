export interface WandClick {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  tolerance: number; // 0..120
  contiguous: boolean;
}

export interface Annotation {
  kind: "arrow" | "rect" | "ellipse" | "redact";
  x1: number; // normalized 0..1
  y1: number;
  x2: number;
  y2: number;
  color: string;
  size: number; // px stroke width relative to 600px base
}

export function applyMagicWand(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clicks: WandClick[],
) {
  if (!clicks.length) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (const c of clicks) {
    const sx = Math.max(0, Math.min(w - 1, Math.round(c.x * (w - 1))));
    const sy = Math.max(0, Math.min(h - 1, Math.round(c.y * (h - 1))));
    const baseIdx = (sy * w + sx) * 4;
    const tr = d[baseIdx],
      tg = d[baseIdx + 1],
      tb = d[baseIdx + 2];
    const tolSq = c.tolerance * c.tolerance * 3;
    const softSq = (c.tolerance + 12) * (c.tolerance + 12) * 3;

    const match = (idx: number) => {
      const dr = d[idx] - tr;
      const dg = d[idx + 1] - tg;
      const db = d[idx + 2] - tb;
      return dr * dr + dg * dg + db * db;
    };

    if (!c.contiguous) {
      for (let i = 0; i < d.length; i += 4) {
        const dist = match(i);
        if (dist <= tolSq) d[i + 3] = 0;
        else if (dist <= softSq)
          d[i + 3] = Math.round(
            d[i + 3] * ((dist - tolSq) / Math.max(1, softSq - tolSq)),
          );
      }
      continue;
    }

    const visited = new Uint8Array(w * h);
    const stack = [sy * w + sx];
    visited[sy * w + sx] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      const i = p * 4;
      const dist = match(i);
      if (dist > tolSq) {
        if (dist <= softSq) {
          d[i + 3] = Math.round(
            d[i + 3] * ((dist - tolSq) / Math.max(1, softSq - tolSq)),
          );
        }
        continue;
      }
      d[i + 3] = 0;
      const px = p % w;
      const py = (p / w) | 0;
      if (px > 0 && !visited[p - 1]) {
        visited[p - 1] = 1;
        stack.push(p - 1);
      }
      if (px < w - 1 && !visited[p + 1]) {
        visited[p + 1] = 1;
        stack.push(p + 1);
      }
      if (py > 0 && !visited[p - w]) {
        visited[p - w] = 1;
        stack.push(p - w);
      }
      if (py < h - 1 && !visited[p + w]) {
        visited[p + w] = 1;
        stack.push(p + w);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export function drawAnnotations(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  annotations: Annotation[],
) {
  if (!annotations.length) return;
  const unit = Math.max(1, Math.min(w, h) / 400);
  for (const a of annotations) {
    const x1 = a.x1 * w;
    const y1 = a.y1 * h;
    const x2 = a.x2 * w;
    const y2 = a.y2 * h;
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);

    ctx.save();
    if (a.kind === "redact") {
      ctx.fillStyle = "#111827";
      ctx.fillRect(rx, ry, Math.max(4, rw), Math.max(4, rh));
    } else if (a.kind === "rect") {
      ctx.strokeStyle = a.color;
      ctx.lineWidth = Math.max(2, a.size * unit);
      ctx.lineJoin = "round";
      ctx.strokeRect(rx, ry, rw, rh);
    } else if (a.kind === "ellipse") {
      ctx.strokeStyle = a.color;
      ctx.lineWidth = Math.max(2, a.size * unit);
      ctx.beginPath();
      ctx.ellipse(rx + rw / 2, ry + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (a.kind === "arrow") {
      const lw = Math.max(2, a.size * unit);
      ctx.strokeStyle = a.color;
      ctx.fillStyle = a.color;
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = Math.max(10, lw * 3.5);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - head * Math.cos(angle - Math.PI / 6),
        y2 - head * Math.sin(angle - Math.PI / 6),
      );
      ctx.lineTo(
        x2 - head * Math.cos(angle + Math.PI / 6),
        y2 - head * Math.sin(angle + Math.PI / 6),
      );
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
