import { createApp } from "./app";
import { config } from "./config";
import { database } from "./db/database";

await database.initialize();

createApp().listen(config.port, () => {
  console.log(`Fitcha API: http://localhost:${config.port}/api`);
});
