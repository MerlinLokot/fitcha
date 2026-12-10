import { createApp } from "./app.js";
import { config } from "./config.js";
import { database } from "./db/database.js";

import { DeadlineMonitor } from "./services/deadlineMonitor.js";

await database.initialize();
new DeadlineMonitor().start();

createApp().listen(config.port, process.env.HOST ?? "0.0.0.0", () => {
  console.log(`Fitcha API: http://localhost:${config.port}/api`);
});
