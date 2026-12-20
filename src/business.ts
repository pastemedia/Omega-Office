import { sheet } from "./model";
import { letter } from "./coordinates";
export const plans = [
  "GST invoice",
  "Quotation",
  "Sales register",
  "Purchases",
  "Outstanding",
  "Inventory",
  "Profit and loss",
  "Cash flow",
  "EMI calculator",
  "Print costing",
  "Paper usage",
  "Financial year",
];
export function business(name, data) {
  let title = name,
    n = 2;
  while (data.some((a) => a.name.toLowerCase() === title.toLowerCase()))
    title = name + " " + n++;
  const s: any = sheet(title);
  s.formats = {};
  s.freeze = { state: "frozen", ySplit: 1, topLeftCell: "A2" };
  s.rules = {};
  let columns = [],
    example = [],
    money = [],
    percent = [],
    dates = [],
    total = [],
    count = 20;
  switch (name) {
    case "GST invoice":
    case "Quotation":
      columns = [
        "Item",
        "Quantity",
        "Rate ₹",
        "GST rate",
        "Inclusive?",
        "Supply",
        "Taxable ₹",
        "CGST",
        "SGST",
        "IGST",
        "Total ₹",
      ];
      example = [
        "Brochure",
        100,
        12,
        0.18,
        "No",
        "Local",
        '=IF(E@="Yes",ROUND(B@*C@/(1+D@),2),ROUND(B@*C@,2))',
        '=IF(F@="Local",ROUND(G@*D@/2,2),0)',
        "=H@",
        '=IF(F@="Interstate",ROUND(G@*D@,2),0)',
        "=ROUND(SUM(G@:J@),2)",
      ];
      money = [2, 6, 7, 8, 9, 10];
      total = [6, 7, 8, 9, 10];
      percent = [3];
      s.rules = {
        E: { check: "List", list: "Yes,No" },
        F: { check: "List", list: "Local,Interstate" },
      };
      break;
    case "Sales register":
    case "Purchases":
      columns = [
        "Date",
        "Document",
        "Party",
        "Taxable ₹",
        "GST rate",
        "Tax",
        "Gross ₹",
      ];
      example = [
        46023,
        "INV-001",
        "Example",
        1000,
        0.18,
        "=ROUND(D@*E@,2)",
        "=D@+F@",
      ];
      money = [3, 5, 6];
      percent = [4];
      dates = [0];
      total = [3, 5, 6];
      break;
    case "Outstanding":
      columns = [
        "Customer",
        "Invoice",
        "Due date",
        "Invoice ₹",
        "Paid ₹",
        "Balance ₹",
        "Days overdue",
      ];
      example = [
        "Example",
        "INV-001",
        46054,
        2000,
        700,
        "=D@-E@",
        "=IF(AND(F@>0,C@>0),MAX(0,TODAY()-C@),0)",
      ];
      money = [3, 4, 5];
      dates = [2];
      total = money;
      break;
    case "Inventory":
      columns = [
        "Item",
        "Opening",
        "Received",
        "Used",
        "Balance",
        "Unit cost",
        "Stock value",
        "Reorder at",
        "Status",
      ];
      example = [
        "A4 paper",
        500,
        200,
        125,
        "=B@+C@-D@",
        4,
        "=E@*F@",
        100,
        '=IF(A@="","",IF(E@<=H@,"Reorder","OK"))',
      ];
      money = [5, 6];
      total = [6];
      break;
    case "Profit and loss":
      columns = [
        "Period",
        "Sales",
        "Direct costs",
        "Gross profit",
        "Expenses",
        "Net profit",
        "Margin",
      ];
      example = [
        "April",
        45000,
        23000,
        "=B@-C@",
        4500,
        "=D@-E@",
        "=IFERROR(F@/B@,0)",
      ];
      money = [1, 2, 3, 4, 5];
      percent = [6];
      total = money;
      count = 12;
      break;
    case "Cash flow":
      columns = [
        "Period",
        "Opening",
        "Receipts",
        "Payments",
        "Net change",
        "Closing",
      ];
      example = ["April", 10000, 15000, 5000, "=C@-D@", "=B@+E@"];
      money = [1, 2, 3, 4, 5];
      count = 12;
      break;
    case "EMI calculator":
      columns = [
        "Loan",
        "Annual rate",
        "Months",
        "Monthly EMI",
        "Total paid",
        "Interest",
      ];
      example = [
        500000,
        0.095,
        60,
        "=IFERROR(-PMT(B@/12,C@,A@),0)",
        "=D@*C@",
        "=E@-A@",
      ];
      money = [0, 3, 4, 5];
      percent = [1];
      count = 6;
      break;
    case "Print costing":
      columns = [
        "Job",
        "Copies",
        "Paper ₹",
        "Plates ₹",
        "Press ₹",
        "Finishing",
        "Overheads",
        "Cost",
        "Markup",
        "Quote ₹",
        "Per copy",
      ];
      example = [
        "Catalogue",
        500,
        3400,
        1200,
        2500,
        1100,
        500,
        "=SUM(C@:G@)",
        0.25,
        "=ROUND(H@*(1+I@),2)",
        "=IFERROR(J@/B@,0)",
      ];
      money = [2, 3, 4, 5, 6, 7, 9, 10];
      percent = [8];
      total = [7, 9];
      break;
    case "Paper usage":
      columns = [
        "Stock",
        "Copies",
        "Pages",
        "Pages/sheet",
        "Waste rate",
        "Sheets",
        "Width mm",
        "Height mm",
        "GSM",
        "Weight kg",
        "₹ per kg",
        "Paper ₹",
      ];
      example = [
        "Maplitho",
        500,
        48,
        16,
        0.05,
        "=IFERROR(ROUNDUP(B@*C@/D@*(1+E@),0),0)",
        640,
        900,
        80,
        "=F@*G@*H@*I@/1000000000",
        80,
        "=ROUND(J@*K@,2)",
      ];
      money = [10, 11];
      percent = [4];
      total = [5, 9, 11];
      break;
    default:
      columns = [
        "Date",
        "Reference",
        "Amount",
        "FY start",
        "FY end",
        "Quarter",
      ];
      example = [
        46023,
        "Transaction",
        1000,
        '=IF(A@>0,YEAR(A@)-IF(MONTH(A@)<4,1,0),"")',
        '=IF(A@>0,D@+1,"")',
        '=IF(A@>0,INT(MOD(MONTH(A@)+8,12)/3)+1,"")',
      ];
      money = [2];
      total = [2];
      dates = [0];
  }
  columns.forEach((label, i) => {
    const x = letter(i);
    s.cells[x + 1] = label;
    s.styles[x + 1] = {
      background: "#126656",
      color: "#ffffff",
      fontWeight: "bold",
    };
    for (let y = 2; y <= count + 1; y++) {
      const k = x + y,
        v = example[i],
        formula = typeof v === "string" && v.startsWith("=");
      if (formula) s.cells[k] = v.replaceAll("@", String(y));
      else if (y === 2) s.cells[k] = v;
      else if (name === "Cash flow" && i === 1) s.cells[k] = "=F" + (y - 1);
      else if (name === "GST invoice" || name === "Quotation") {
        if (i >= 3) s.cells[k] = v;
      }
      s.styles[k] = {
        background: formula ? "#e6f4ef" : y % 2 ? "#f4f8ff" : "#ffffff",
        color: formula ? "#105745" : "#194b9a",
      };
      if (money.includes(i) || percent.includes(i) || dates.includes(i))
        s.formats[k] = money.includes(i)
          ? "₹#,##0.00"
          : percent.includes(i)
            ? "0.00%"
            : "dd/mm/yyyy";
    }
    if (total.length) {
      const k = x + (count + 2);
      if (!i) s.cells[k] = "Total";
      else if (total.includes(i)) {
        s.cells[k] = "=SUM(" + x + "2:" + x + (count + 1) + ")";
        if (money.includes(i)) s.formats[k] = "₹#,##0.00";
      }
      s.styles[k] = { background: "#cbe8dd", fontWeight: "bold" };
    }
  });
  s.template = name;
  s.printSettings = {
    orientation: "landscape",
    printArea:
      "A1:" + letter(columns.length - 1) + (count + 1 + Number(!!total.length)),
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
  };
  return s;
}
