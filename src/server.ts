import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/client.js";

const config = loadConfig(process.env);
const db = openDatabase(config.databasePath);

createApp({ db, cookieSecure: config.cookieSecure }).listen(
  config.port,
  (error) => {
    if (error) {
      throw error;
    }
    console.log(`Server is listening on http://localhost:${config.port}`);
  },
);
