export default {
  webServer: [
    {
      command:
        "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4173 --strictPort",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: true,
    },
    {
      command:
        "node node_modules/vite/bin/vite.js preview --base /gnouf/ --host 127.0.0.1 --port 4174 --strictPort",
      url: "http://127.0.0.1:4174/gnouf/",
    },
  ],
};
