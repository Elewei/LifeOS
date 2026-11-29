/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#10b981",
          deep: "#059669",
          soft: "#d1fae5",
          fg: "#ecfdf5",
        },
      },
    },
  },
  plugins: [],
};
