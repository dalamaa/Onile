/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0a0d16",
        panel: "#111626",
        mint: "#8fffc7",
        lilac: "#b9a7ff",
        coral: "#ff8e88",
      },
      boxShadow: {
        glow: "0 0 40px rgba(143, 255, 199, 0.12)",
      },
    },
  },
  plugins: [],
};
