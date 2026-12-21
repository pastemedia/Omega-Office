import React, { useState } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  Heart,
  Star,
  Mail,
  Check,
  CircleCheck,
  TriangleAlert,
  Pin,
  Flag,
  Smile,
  Sun,
  Moon,
  Cloud,
  Flower,
  TreePine,
  Leaf,
  Globe,
  Home,
  Building,
  School,
  BookOpen,
  GraduationCap,
  Lightbulb,
  Phone,
  Clock,
  Calendar,
  MapPin,
  Plane,
  Car,
  Bike,
  Music,
  Palette,
  Printer,
  Monitor,
  ChartColumn,
  Users,
  User,
  Settings,
  ArrowRight,
  Search,
  Gift,
  ShoppingCart,
  Briefcase,
  FileText,
  Image,
  Lock,
  Trophy,
  Shapes,
} from "lucide-react";
import { bitmap } from "./model";
const icons = {
  Heart,
  Star,
  Mail,
  Check,
  CircleCheck,
  TriangleAlert,
  Pin,
  Flag,
  Smile,
  Sun,
  Moon,
  Cloud,
  Flower,
  TreePine,
  Leaf,
  Globe,
  Home,
  Building,
  School,
  BookOpen,
  GraduationCap,
  Lightbulb,
  Phone,
  Clock,
  Calendar,
  MapPin,
  Plane,
  Car,
  Bike,
  Music,
  Palette,
  Printer,
  Monitor,
  ChartColumn,
  Users,
  User,
  Settings,
  ArrowRight,
  Search,
  Gift,
  ShoppingCart,
  Briefcase,
  FileText,
  Image,
  Lock,
  Trophy,
  Camera,
};
export function Illustrations({ button, cmd, notice }) {
  const [open, show] = useState(false),
    [query, find] = useState(""),
    [color, tint] = useState("#2362ba"),
    [size, resize] = useState(64);
  async function insert(svg, label) {
    try {
      const node = svg.cloneNode(true);
      node.setAttribute("stroke", color);
      const img = await bitmap(
        "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(new XMLSerializer().serializeToString(node)),
      );
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size * 3;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      show(false);
      cmd(
        "insertHTML",
        '<img alt="' +
          label +
          '" width="' +
          size +
          '" src="' +
          canvas.toDataURL() +
          '">',
      );
    } catch {
      notice("Unable to render icon");
    }
  }
  async function capture() {
    try {
      const src = await window.office.writerCapture();
      if (src)
        cmd(
          "insertHTML",
          '<img alt="Screenshot" style="width:100%" src="' + src + '">',
        );
    } catch {
      notice("Screen capture unavailable. Check your display permissions.");
    }
  }
  return (
    <>
      {button(Shapes, "Icons", () => {
        find("");
        show(true);
      })}
      {window.office?.writerCapture && button(Camera, "Screenshot", capture)}
      {open &&
        createPortal(
          <div
            className="wxShade"
            onKeyDown={(e) => {
              if (e.key === "Escape") show(false);
            }}
          >
            <section role="dialog" aria-label="Icons" className="wxDialog">
              <header>
                <h2>Icons</h2>
                <button onClick={() => show(false)}>Close</button>
              </header>
              <input
                autoFocus
                placeholder="Search icons"
                value={query}
                onChange={(e) => find(e.target.value)}
              />
              <div className="row">
                <input
                  type="color"
                  aria-label="Icon color"
                  value={color}
                  onChange={(e) => tint(e.target.value)}
                />
                <select
                  aria-label="Icon size"
                  value={size}
                  onChange={(e) => resize(+e.target.value)}
                >
                  {[24, 32, 48, 64, 96, 128].map((n) => (
                    <option key={n} value={n}>
                      {n} px
                    </option>
                  ))}
                </select>
              </div>
              <div className="wxIcons">
                {Object.entries(icons)
                  .filter(([key]) =>
                    key
                      .toLowerCase()
                      .includes(query.toLowerCase().replaceAll(" ", "")),
                  )
                  .map(([key, I]) => (
                    <button
                      key={key}
                      title={key}
                      aria-label={key}
                      onClick={(e) =>
                        insert(e.currentTarget.querySelector("svg"), key)
                      }
                    >
                      <I color={color} size={32} />
                    </button>
                  ))}
              </div>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
