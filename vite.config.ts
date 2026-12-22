import { defineConfig } from "vite";

export default defineConfig({
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("echarts")) return "vendor-echarts";
          if (id.includes("exceljs")) return "vendor-exceljs";
          if (id.includes("hyperformula")) return "vendor-hyperformula";
          if (id.includes("pptxgenjs") || id.includes("docx") || id.includes("mammoth"))
            return "vendor-office-io";
          if (id.includes("pdf-lib") || id.includes("jszip")) return "vendor-archive-pdf";
          if (id.includes("react-dom") || id.includes("/react/")) return "vendor-react";
          if (id.includes("lucide-react")) return "vendor-icons";
        },
      },
    },
  },
});
