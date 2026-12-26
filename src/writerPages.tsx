import React from "react";
import "./writerPages.css";

export function LivePageOverlay({
  pages,
  pageHeight,
  header,
  footer,
  numbered,
  margin = 42,
}: {
  pages: number;
  pageHeight: number;
  header?: string;
  footer?: string;
  numbered?: boolean;
  margin?: number;
}) {
  if (!pageHeight || pages < 1) return null;
  const list = Array.from({ length: Math.min(pages, 200) }, (_, i) => i);
  return (
    <div className="wrPageBreaks" aria-hidden="true">
      {list.map((i) => {
        const top = i * pageHeight;
        return (
          <React.Fragment key={i}>
            {i > 0 && (
              <div
                className="wrPageGap"
                style={{ position: "absolute", left: 0, right: 0, top: top - 8 }}
              >
                <span>Page {i + 1}</span>
              </div>
            )}
            {header && (
              <div
                className="wrLiveHF"
                style={{ top: top + Math.max(10, margin * 0.35) }}
              >
                <span>{header}</span>
                {numbered && pages > 1 && <span>Page {i + 1} of {pages}</span>}
              </div>
            )}
            <div
              className="wrLiveMarginLine"
              style={{ top: top + margin }}
            />
            <div
              className="wrLiveMarginLine"
              style={{ top: top + pageHeight - margin }}
            />
            {(footer || numbered) && (
              <div
                className="wrLiveHF"
                style={{ top: top + pageHeight - Math.max(22, margin * 0.65) }}
              >
                <span>{footer || ""}</span>
                <span>{numbered ? (header ? i + 1 : `Page ${i + 1} of ${pages}`) : ""}</span>
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
