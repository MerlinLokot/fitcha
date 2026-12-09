import { DataSource } from "typeorm";
import { config } from "../config.js";
import { entitySchemas } from "./entitySchemas.js";

export const database = new DataSource({
  type: "postgres",
  url: config.databaseUrl,
  entities: entitySchemas,
  synchronize: false,
  installExtensions: false,
  parseInt8: true,
  invalidWhereValuesBehavior: { null: "throw", undefined: "throw" },
});
