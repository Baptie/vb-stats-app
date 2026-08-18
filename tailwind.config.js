/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          bg: "#0a0e14",
          surface: "#131a24",
          surface2: "#1a2330",
          border: "#232c3a",
          text: "#e6edf3",
          muted: "#7d8998",
          faint: "#4b5768",
        },
        accent: {
          DEFAULT: "#22d3ee",
          hover: "#67e8f9",
          dim: "#0e7490",
          soft: "rgba(34,211,238,0.12)",
        },
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: 0, transform: "translateY(4px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
      },
      animation: {
        fadeIn: "fadeIn 0.28s ease-out both",
      },
    },
  },
  plugins: [],
};
