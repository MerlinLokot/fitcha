import { DataSource } from "typeorm";
import { config } from "../config";
import { entitySchemas } from "./entitySchemas";

export const database = new DataSource({
  type: "postgres",
  url: config.databaseUrl,
  entities: entitySchemas,
  synchronize: false,
  installExtensions: false,
  parseInt8: true,
  invalidWhereValuesBehavior: { null: "throw", undefined: "throw" },
});
