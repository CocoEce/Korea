export default {
  webServer: [
    {
      command: "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: true,
    },
    {
      command:
        "npm run preview -- --base /gnouf/ --host 127.0.0.1 --port 4174 --strictPort",
      url: "http://127.0.0.1:4174/gnouf/",
    },
  ],
};
