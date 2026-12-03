import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#0A1A3A", 900: "#0F2557", 800: "#173577", 700: "#1F4799" },
        accent: { DEFAULT: "#2563EB", soft: "#DBEAFE" },
        canvas: "#F3F4F6",
      },
      fontFamily: { sans: ["Inter", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
} satisfies Config;
