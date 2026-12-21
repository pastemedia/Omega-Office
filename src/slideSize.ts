export const wide = { width: 960, height: 540 };
export const validSlideSize = (size) =>
  [size?.width, size?.height].every(
    (n) => Number.isFinite(n) && n >= 72 && n <= 4032,
  );
export const slideSize = (s) => s?.pageSize ?? wide;

export function resizeSlide(s, pageSize, fit = true) {
  const old = slideSize(s);
  const k = Math.min(pageSize.width / old.width, pageSize.height / old.height);
  const dx = (pageSize.width - old.width * k) / 2,
    dy = (pageSize.height - old.height * k) / 2;
  const map = (items) =>
    fit
      ? items?.map((a) => ({
          ...a,
          x: a.x * k + dx,
          y: a.y * k + dy,
          w: a.w * k,
          h: a.h * k,
          ...(a.size != null ? { size: a.size * k } : {}),
        }))
      : items;
  return { ...s, pageSize, items: map(s.items), artwork: map(s.artwork) };
}
