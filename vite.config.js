import tailwindcss from "@tailwindcss/vite";
export default {
  base: "./",
  appType: "mpa",
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      input: { app: "index.html" },
    },
  },
};
