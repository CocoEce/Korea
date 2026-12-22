import tailwindcss from "@tailwindcss/vite";
export default {
  base: "./",
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      input: { app: "index.html", progression: "progression.html" },
    },
  },
};
