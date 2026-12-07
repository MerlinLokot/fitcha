import { createApp } from "./app";
import { config } from "./config";
import { database } from "./db/database";

import { startDeadlineMonitor } from "./services/deadlineMonitor";

await database.initialize();
startDeadlineMonitor();

createApp().listen(config.port, () => {
  console.log(`Fitcha API: http://localhost:${config.port}/api`);
});
