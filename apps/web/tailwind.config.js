/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17211b",
        brand: { 50: "#edf8f1", 500: "#2f7d50", 600: "#24673f", 700: "#1d5534" }
      }
    }
  },
  plugins: []
};
