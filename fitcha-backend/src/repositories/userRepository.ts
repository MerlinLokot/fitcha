import type { EntityManager } from "typeorm";
import { User } from "../models/user.js";

export function findCredentials(db: EntityManager, email: string) {
  return db.createQueryBuilder(User, "account")
    .addSelect("account.passwordHash")
    .where("account.email = :email", { email })
    .getOne();
}

export async function insertUser(db: EntityManager, fullName: string, email: string, passwordHash: string) {
  const result = await db.createQueryBuilder().insert().into(User)
    .values({ fullName, email, passwordHash }).orIgnore().returning(["id"]).execute();
  return (result.raw as { id: string }[])[0]?.id ?? null;
}

export function findUserById(db: EntityManager, id: string) {
  return db.findOneBy(User, { id });
}
