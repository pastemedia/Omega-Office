import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./contextMenu.css";

export interface ContextItem {
  label?: string;
  shortcut?: string;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  run?: () => void;
}

export interface ContextState {
  x: number;
  y: number;
  items: ContextItem[];
}

export function ContextMenu({
  menu,
  close,
}: {
  menu: ContextState | null;
  close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<HTMLElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: menu?.x ?? 0,
    top: menu?.y ?? 0,
  });

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    prevFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const rect = ref.current.getBoundingClientRect();
    const left = Math.max(
      8,
      Math.min(menu.x, window.innerWidth - rect.width - 8),
    );
    const top = Math.max(
      8,
      Math.min(menu.y, window.innerHeight - rect.height - 8),
    );
    setPos({ left, top });
    ref.current.focus({ preventScroll: true });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        prevFocus.current?.focus({ preventScroll: true });
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const buttons = Array.from(
          ref.current?.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          ) || [],
        );
        if (!buttons.length) return;
        e.preventDefault();
        const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          e.key === "ArrowDown"
            ? (idx + 1) % buttons.length
            : (idx - 1 + buttons.length) % buttons.length;
        buttons[next].focus();
      }
    };
    const openedAt = performance.now();
    const onBlur = (e: FocusEvent) => {
      if (e.target === window && performance.now() - openedAt > 120) close();
    };
    const onScroll = () => {
      if (performance.now() - openedAt > 120) close();
    };
    const dismiss = () => close();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("blur", onBlur);
    };
  }, [menu, close]);

  if (!menu) return null;
  return createPortal(
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      className="ctxMenu"
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu.items.map((item, i) =>
        item.separator ? (
          <hr key={i} role="separator" />
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            className={item.danger ? "danger" : undefined}
            disabled={item.disabled}
            onClick={() => {
              close();
              item.run?.();
            }}
          >
            {item.icon}
            <span className="ctxLabel">{item.label}</span>
            {item.shortcut && (
              <span className="ctxShortcut">{item.shortcut}</span>
            )}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}
