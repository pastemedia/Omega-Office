// Both faces remain live slide DOM. Clip paths use constant point counts so
// Chromium can interpolate each polygon without taking a bitmap snapshot.
const clamp = (v: number) => Math.max(0, Math.min(1, v));
function mosaic(name: string, dir: string, pattern: string) {
  const shred = name === "Shred",
    glitter = name === "Glitter";
  const cols = shred ? 20 : 14,
    rows = shred ? (pattern === "strip" ? 1 : 9) : 8;
  const hex = !shred && pattern !== "diamond";
  const pitchX = 100 / cols,
    pitchY = 100 / rows;
  const shapes = Array.from({ length: (cols + 1) * (rows + 1) }, (_, index) => {
    const x = index % (cols + 1),
      y = Math.floor(index / (cols + 1));
    const cx = x * pitchX,
      cy = (y + (hex ? (x % 2) / 2 : 0)) * pitchY;
    const distance = glitter
      ? dir === "u"
        ? 1 - y / rows
        : dir === "d"
          ? y / rows
          : dir === "l"
            ? 1 - x / cols
            : x / cols
      : Math.hypot(x / cols - 0.5, y / rows - 0.5) * 1.4;
    const delay = shred
      ? Math.random()
      : 0.77 * distance + 0.23 * Math.random();
    const corners = hex
      ? [
          [2 / 3, 0],
          [1 / 3, 0.5],
          [-1 / 3, 0.5],
          [-2 / 3, 0],
          [-1 / 3, -0.5],
          [1 / 3, -0.5],
        ]
      : shred
        ? [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.5, 0.5],
            [-0.5, 0.5],
          ]
        : [
            [0, -1],
            [1, 0],
            [0, 1],
            [-1, 0],
          ];
    return (p: number) => {
      const growth = clamp(p * 2.5 - delay * 1.5);
      const points = corners.map(([a, b]) => {
        const w = shred && dir === "out" ? growth : shred ? 1 : growth;
        const h = shred && dir === "out" ? 1 : growth;
        return (
          (cx + a * pitchX * w * 1.02).toFixed(2) +
          "% " +
          (cy + b * pitchY * h * 1.02).toFixed(2) +
          "%"
        );
      });
      return [...points, points[0], "0% 0%"];
    };
  });
  return Array.from({ length: 13 }, (_, i) => ({
    clipPath:
      "polygon(0% 0%," +
      shapes.flatMap((shape) => shape(i / 12)).join(",") +
      ")",
  }));
}

export function playAdvanced(
  stage: HTMLElement,
  prior: HTMLElement | null,
  name: string,
  option: string,
  seconds: number,
) {
  const [dir, variant] = (option || "").split("-");
  const timing = {
    duration: 1000 * seconds,
    easing: "cubic-bezier(.35,0,.2,1)",
    fill: "backwards" as const,
  };
  const side = dir === "r" || dir === "d" ? -1 : 1;
  const vertical = dir === "u" || dir === "d";
  const move = (q: number) =>
    vertical
      ? "translateY(" + q * side + "%)"
      : "translateX(" + q * side + "%)";
  const turn = (q: number) =>
    "perspective(1400px) rotate" +
    (vertical ? "X" : "Y") +
    "(" +
    q * side * (vertical ? -1 : 1) +
    "deg)";
  const still = { transform: "none", opacity: 1 };
  const fade = { opacity: 0 };
  const animations: Animation[] = [];
  let incoming: Keyframe[] = [fade, still],
    outgoing: Keyframe[] = [still, still];
  switch (name) {
    case "Flash":
      incoming = [
        fade,
        {
          opacity: 1,
          filter: "brightness(3) contrast(0) invert(1)",
          offset: 0.28,
        },
        { filter: "brightness(1) contrast(1)", opacity: 1 },
      ];
      outgoing = [
        still,
        { filter: "brightness(3)", opacity: 0, offset: 0.3 },
        fade,
      ];
      break;
    case "Reveal":
      incoming = [
        {
          transform: move(22),
          opacity: variant === "1" ? 0 : 1,
          clipPath: "inset(0 " + (side > 0 ? "0 0 100%" : "100% 0 0") + ")",
        },
        { transform: "none", opacity: 1, clipPath: "inset(0)" },
      ];
      outgoing = [
        still,
        { transform: move(-18), opacity: variant === "1" ? 0 : 1 },
      ];
      break;
    case "Pan":
      incoming = [{ transform: move(100) }, still];
      outgoing = [still, { transform: move(-100) }];
      break;
    case "Flip":
      incoming = [
        { transform: turn(-90), opacity: 0 },
        { transform: turn(-90), opacity: 1, offset: 0.5 },
        still,
      ];
      outgoing = [
        still,
        { transform: turn(90), opacity: 1, offset: 0.5 },
        { transform: turn(90), opacity: 0 },
      ];
      break;
    case "Cube":
      incoming = [
        { transform: move(90) + " " + turn(-86), opacity: 0.45 },
        still,
      ];
      outgoing = [
        still,
        { transform: move(-90) + " " + turn(86), opacity: 0.45 },
      ];
      break;
    case "Ferris Wheel":
      incoming = [
        {
          transform:
            move(100) + " translateY(50%) rotate(" + side * 60 + "deg)",
        },
        still,
      ];
      outgoing = [
        still,
        {
          transform:
            move(-100) + " translateY(50%) rotate(" + -side * 60 + "deg)",
        },
      ];
      break;
    case "Switch":
      incoming = [
        { transform: "scale(.6)", opacity: 0 },
        { transform: move(48) + " scale(.68) " + turn(-25), opacity: 1 },
        still,
      ];
      outgoing = [
        still,
        { transform: move(-48) + " scale(.68) " + turn(25) },
        { transform: "scale(.6)", opacity: 0 },
      ];
      break;
    case "Gallery":
    case "Conveyor": {
      const gallery = name === "Gallery";
      const pose = (q: number) =>
        move(q * 72) +
        " scale(.67) " +
        (gallery ? turn(-q * 55) : "perspective(1400px) rotateX(28deg)");
      incoming = [
        { transform: pose(1), opacity: 0 },
        { transform: pose(0.55), opacity: 1 },
        still,
      ];
      outgoing = [
        still,
        { transform: pose(-0.55), opacity: 1 },
        { transform: pose(-1), opacity: 0 },
      ];
      break;
    }
    case "Doors":
    case "Window": {
      const doors = name === "Doors";
      const shut = dir === "horz" ? "inset(50% 0)" : "inset(0 50%)";
      incoming = [
        { clipPath: shut, transform: doors ? "scale(.78)" : "scale(1.3)" },
        { clipPath: "inset(0)", transform: "none" },
      ];
      outgoing = [
        still,
        { transform: doors ? "scale(1.3)" : "scale(.75)", opacity: 0.55 },
      ];
      break;
    }
    case "Fly Through":
    case "Warp": {
      const inward = dir === "in",
        warp = name === "Warp";
      incoming = [
        {
          transform: inward ? "scale(.08)" : "scale(3)",
          opacity: 0,
          filter: warp ? "blur(14px)" : "none",
        },
        ...(variant === "1"
          ? [
              {
                transform: inward ? "scale(1.09)" : "scale(.92)",
                opacity: 1,
                offset: 0.78,
              },
            ]
          : []),
        still,
      ];
      outgoing = [
        still,
        { transform: inward ? "scale(3)" : "scale(.08)", opacity: 0 },
      ];
      break;
    }
    case "Vortex":
      incoming = [
        {
          transform: move(35) + " rotate(" + side * 120 + "deg) scale(.05)",
          opacity: 0,
        },
        still,
      ];
      outgoing = [
        still,
        {
          transform: move(-35) + " rotate(" + -side * 120 + "deg) scale(.1)",
          opacity: 0,
        },
      ];
      break;
    case "Ripple": {
      const center =
        dir === "center"
          ? "50% 50%"
          : (dir.startsWith("l") ? "0%" : "100%") +
            " " +
            (dir.endsWith("u") ? "0%" : "100%");
      incoming = Array.from({ length: 25 }, (_, i) => ({
        clipPath: "circle(" + i * 6 + "% at " + center + ")",
        transform:
          "scale(" +
          (1 + 0.045 * Math.sin((i * Math.PI) / 3) * (1 - i / 24)) +
          ")",
      }));
      break;
    }
    case "Reverse Wheel":
      stage.style.maskImage =
        "repeating-conic-gradient(transparent 0deg calc((360deg - var(--wheel-turn)) / " +
        dir +
        "), black 0deg calc(360deg / " +
        dir +
        "))";
      incoming = [{ "--wheel-turn": "0deg" }, { "--wheel-turn": "360deg" }];
      break;
    case "Shred":
    case "Glitter":
    case "Honeycomb":
      incoming = mosaic(name, dir, variant);
      break;
  }
  if (prior) animations.push(prior.animate(outgoing, timing));
  animations.push(stage.animate(incoming, timing));
  return () => {
    for (const a of animations) a.cancel();
    if (name === "Reverse Wheel") stage.style.maskImage = "";
  };
}
