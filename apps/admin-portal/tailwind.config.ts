import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Tenant brand colour is injected at runtime as an "R G B" triplet.
        brand: {
          DEFAULT: "rgb(var(--brand) / <alpha-value>)",
          fg: "rgb(var(--brand-fg) / <alpha-value>)",
          soft: "rgb(var(--brand) / 0.08)",
        },
        ink: { DEFAULT: "#0B1F4D", 2: "#1E325C", 3: "#334873", muted: "#5B6B88" },
        line: { DEFAULT: "#E2EAF3", 2: "#CFDCEB", soft: "#EDF3F9" },
        canvas: "#F4F8FC",
        ok: { DEFAULT: "#00A8CE", soft: "#E6F7FC", ink: "#0B4F6C" },
        warn: { DEFAULT: "#D97706", soft: "#FFF3DC", ink: "#8A5300" },
        info: { DEFAULT: "#2563EB", soft: "#EAF0FF", ink: "#1E3FAE" },
        danger: { DEFAULT: "#9B2C2C", soft: "#FDF5F5", line: "#F0CACA" },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ['"Plus Jakarta Sans"', "Inter", "sans-serif"],
      },
      borderRadius: { xl2: "20px" },
      boxShadow: {
        card: "0 1px 2px rgba(14,23,38,.04)",
        lift: "0 12px 32px rgba(14,23,38,.08)",
      },
      maxWidth: { page: "1320px" },
    },
  },
  plugins: [],
} satisfies Config;
