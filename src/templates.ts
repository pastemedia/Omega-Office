import { project, scene, landscape, textBox, sheet } from "./model";

// All examples are local. Only generate the three large scene images once.
const pictures = [0, 1, 2].map((i) => landscape(i));
const documents = [
  [
    "Letter",
    "#205886",
    "NORTH BANK PRESS",
    "Proof approval",
    "Dear Morgan,",
    "The revised proof for the field guide is ready. We have updated the map on page 8 and corrected the photo credit on page 12.",
    "Please check the proof",
    "Send your approval or mark any remaining changes by 12 June. We will wait for your confirmation before printing.",
    "With thanks,<br>Alex Reed · Production",
  ],
  [
    "Report",
    "#006655",
    "OPERATIONS   /   MAY",
    "Monthly report",
    "Delivery performance",
    "We delivered 46 of 50 jobs on schedule in May. Two delayed jobs needed replacement paper and two needed another proof.",
    "What changed",
    "A second proofing slot shortened the average wait from three days to two. The bindery still receives most jobs on Friday.",
    "June action",
    "Book binding slots when customers approve proofs. Review late jobs every Monday.",
  ],
  [
    "Résumé",
    "#574092",
    "EDITORIAL DESIGNER",
    "Sam Rivera",
    "Profile",
    "I design books and exhibition guides, from the first page grid to the final press check.",
    "Experience",
    "<b>Designer · River Studio · 2022–present</b><br>Designed a 12-volume field guide series and prepared accessible digital editions.",
    "Tools and training",
    "Typography, illustration, print production · BA Communication Design<br>sam@example.com",
  ],
  [
    "Certificate",
    "#9b6724",
    "NORTH BANK WORKSHOP",
    "Certificate of completion",
    "Presented to",
    "<b>Maya Chen</b>",
    "For completing the bookbinding workshop",
    "Sixteen hours of folding, sewing and case binding, including an independently bound hardback volume.",
    "12 June 2026",
    "Instructor ____________________",
  ],
  [
    "Newsletter",
    "#ab4247",
    "COMMUNITY EDITION   /   06",
    "The reading room",
    "A library on wheels",
    "This month the mobile library visits three new neighbourhoods. Look for the blue van near the Saturday market from 10 am to noon.",
    "On the calendar",
    "<b>14 June</b> · Make your own notebook<br><b>21 June</b> · Outdoor story hour<br><b>28 June</b> · Community book exchange",
    "Help stock the van",
    "Bring gently used children’s books to the front desk by Friday.",
  ],
];
function manuscript([name, ink, tag, title, ...body]) {
  const center = name === "Certificate";
  const html =
    '<div style="color:' +
    ink +
    ";letter-spacing:3px;text-align:" +
    (center ? "center" : "left") +
    '">' +
    tag +
    '</div><h1 style="font-family:Georgia;color:' +
    ink +
    ";text-align:" +
    (center ? "center" : "left") +
    '">' +
    title +
    "</h1><hr>" +
    body
      .map((text, i) => {
        const tag = i % 2 === 0 && i + 1 < body.length ? "h2" : "p";
        return (
          "<" +
          tag +
          ' style="text-align:' +
          (center ? "center" : "left") +
          ";color:" +
          (tag === "h2" ? ink : "#293646") +
          '">' +
          text +
          "</" +
          tag +
          ">"
        );
      })
      .join("");
  return project(0, name, {
    html,
    margin: 76,
    points: 12,
    spacing: 1.5,
    ...(center ? { landscape: true, pageBorder: ink } : {}),
  });
}

function workbook(
  name: string,
  headers: string[],
  lines: (string | number)[][],
  formula: (row: number) => string,
  total: string,
) {
  const columns = "ABCDE".slice(0, headers.length);
  const cells = {},
    styles = {},
    formats = {};
  const last = columns.at(-1);
  function band(row: number, values: any[], heading = false) {
    for (const [i, c] of Array.from(columns).entries()) {
      const key = c + row;
      if (values[i] != null) cells[key] = values[i];
      styles[key] = heading
        ? { background: "#126456", color: "#ffffff", fontWeight: "bold" }
        : {
            background:
              c === last ? "#dff3ea" : row % 2 ? "#f0f6f7" : "#ffffff",
            color: "#183b47",
          };
      if (row !== 1 && c === last && name !== "Attendance")
        formats[key] = "#,##0.00";
    }
  }
  band(1, headers, true);
  for (let r = 2; r <= 11; r++) {
    const values = [...(lines[r - 2] ?? [])];
    values[columns.length - 1] = "=IF(A" + r + '="","",' + formula(r) + ")";
    band(r, values);
  }
  band(
    12,
    [
      name === "Attendance" ? "Present days" : "Total",
      ...Array(headers.length - 2).fill(null),
      "=" + total,
    ],
    true,
  );
  return project(1, name, [
    {
      ...sheet(name),
      cells,
      styles,
      formats,
      widths: [30, 18, 18, 20, 20].slice(0, headers.length),
    },
  ]);
}

const decks = [
  [
    "Business",
    "#123550",
    "#88dfcc",
    "Studio expansion",
    "The constraint",
    "Our proofing queue peaks on Fridays.",
    "The proposal",
    "Add a second proofing station for a month.",
    "The decision",
    "Approve the trial and review delivery times.",
  ],
  [
    "Education",
    "#532447",
    "#ffce79",
    "How a book is made",
    "01   Design",
    "Set the page size, type and illustrations.",
    "02   Print",
    "Arrange pages on sheets, then check a proof.",
    "03   Bind",
    "Fold the sheets into sections and sew the spine.",
  ],
  [
    "Portfolio",
    "#094c45",
    "#e4e996",
    "Selected work",
    "Field guides",
    "A pocket series with colour-coded chapters.",
    "Exhibition graphics",
    "Large-format maps and bilingual signs.",
    "Book covers",
    "A family of covers for six poetry collections.",
  ],
  [
    "Product",
    "#8d392c",
    "#ffdfa0",
    "The field notebook",
    "Pocket size",
    "A compact cover with rounded corners.",
    "Paper",
    "Uncoated pages for pencil and ink.",
    "Binding",
    "A sewn spine lets each spread open flat.",
  ],
  [
    "Marketing",
    "#312b77",
    "#c4bbff",
    "Summer book fair",
    "Audience",
    "Invite families, teachers and independent sellers.",
    "Launch week",
    "Share the programme in libraries and schools.",
    "Results",
    "Count visits, workshop bookings and returning readers.",
  ],
];
function presentation([name, ink, accent, title, ...content], i) {
  const block = (x, y, w, h, color) => ({
    ...textBox("", x, y, 12, color),
    shape: true,
    w,
    h,
  });
  return project(
    2,
    name,
    Array.from({ length: 4 }, (_, n) => {
      const background = n % 2 ? "#f8f7f2" : ink,
        foreground = n % 2 ? ink : "#ffffff",
        highlight = n % 2 ? ink : accent;
      const headline = n ? content[2 * n - 2] : title;
      const copy = n
        ? content[2 * n - 1]
        : content
            .filter((_, k) => k % 2 === 0)
            .map((s) => s.replace(/^\d+\s+/, ""))
            .join("   /   ");
      return {
        bg: background,
        transition: "Fade",
        notes: n ? copy : "Introduce the topic and outline the three sections.",
        items: [
          block(60, 110, 76, 6, highlight),
          textBox(
            name.toUpperCase() + "     /     0" + (n + 1),
            60,
            55,
            20,
            highlight,
          ),
          {
            ...textBox(
              headline,
              57,
              188,
              headline.length > 17 ? 48 : 58,
              foreground,
            ),
            w: 666,
            h: 86,
          },
          {
            ...textBox(copy, 60, 300, 25, foreground),
            w: 636,
            h: 125,
            bold: false,
          },
          ...Array.from({ length: 4 }, (_, j) =>
            block(
              740 + j * 46,
              100 + ((j + i + n) % 4) * 42,
              32,
              340 - ((j + i + n) % 4) * 42,
              j === n ? highlight : n % 2 ? "#d6dedc" : "#ffffff",
            ),
          ),
        ],
      };
    }),
  );
}
const movies = [
  [
    "Wedding",
    "Our wedding",
    "Getting ready",
    "The ceremony",
    "A toast",
    "Together",
  ],
  [
    "Travel",
    "A weekend away",
    "The trailhead",
    "Over the ridge",
    "Last light",
    "Home again",
  ],
  [
    "Birthday",
    "Happy birthday",
    "Growing up",
    "Favourite moments",
    "Make a wish",
    "Another year",
  ],
  [
    "Memories",
    "Our family album",
    "Early days",
    "Summer holidays",
    "Around the table",
    "Today",
  ],
  [
    "Promotional",
    "Open studio",
    "Meet the makers",
    "Watch the press",
    "Try bookbinding",
    "Join us on Saturday",
  ],
];
export const starters = [
  ...documents.map(manuscript),
  workbook(
    "Invoice",
    ["Description", "Quantity", "Unit price", "Amount"],
    [
      ["Booklets", 250, 32],
      ["Poster sets", 12, 240],
      ["Delivery", 1, 450],
    ],
    (r) => "B" + r + "*C" + r,
    "SUM(D2:D11)",
  ),
  workbook(
    "Budget",
    ["Category", "Planned", "Actual", "Remaining"],
    [
      ["Materials", 15000, 13300],
      ["Production", 8200, 8500],
      ["Delivery", 1300, 950],
    ],
    (r) => "B" + r + "-C" + r,
    "SUM(D2:D11)",
  ),
  workbook(
    "Attendance",
    ["Name", "Mon", "Tue", "Wed", "Days present"],
    [
      ["Alex", "P", "P", "A"],
      ["Morgan", "P", "P", "P"],
      ["Sam", "A", "P", "A"],
    ],
    (r) => "COUNTIF(B" + r + ":D" + r + ',"P")',
    "SUM(E2:E11)",
  ),
  workbook(
    "Inventory",
    ["Stock item", "On hand", "Unit cost", "Stock value"],
    [
      ["Paper reams", 18, 350],
      ["Ink tins", 6, 975],
      ["Binding board", 40, 75],
    ],
    (r) => "B" + r + "*C" + r,
    "SUM(D2:D11)",
  ),
  workbook(
    "Expenses",
    ["Expense", "Date", "Net cost", "Tax", "Amount"],
    [
      ["Courier", "2026-06-01", 500, 90],
      ["Stationery", "2026-06-03", 800, 96],
      ["Fuel", "2026-06-05", 1200, 0],
    ],
    (r) => "C" + r + "+D" + r,
    "SUM(E2:E11)",
  ),
  ...decks.map(presentation),
  ...movies.map(([name, ...captions], i) =>
    project(3, name, {
      ratio: "16:9",
      scenes: captions.map((caption, j) => ({
        ...scene(
          pictures[(i + j) % 3],
          ["Zoom in", "Pan right", "Diagonal", "Pan left", "Zoom out"][j],
        ),
        caption,
        duration: [4, 5, 6, 5, 4][j],
      })),
    }),
  ),
];
