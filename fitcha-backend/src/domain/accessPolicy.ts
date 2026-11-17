/**
 * AccessPolicy (МПП, часть 2): права пользователя зависят от его ролей
 * в конкретном ПО (класс-ассоциация ProjectMember), а не от «глобальной роли».
 *
 * Реализация — ProjectRoleAccessPolicy из МПП: роли берутся из project_member_roles
 * для ПО, к которому относится баг, и учитывается архивный статус ПО.
 */
import type { ProjectStatus, Role } from "./enums";

/** Участник ПО так, как его видят правила: набор ролей в этом ПО. Пустой набор — не участник. */
export type Membership = {
  userId: string;
  roles: ReadonlySet<Role>;
};

export function isMember(m: Membership): boolean {
  return m.roles.size > 0;
}

/** BR-03: видеть баги ПО может только его участник. */
export function canView(m: Membership): boolean {
  return isMember(m);
}

/** BR-04: баг создаёт участник с ролью «Тестировщик» в активном ПО. */
export function canCreateBug(m: Membership, projectStatus: ProjectStatus): boolean {
  return m.roles.has("TESTER") && projectStatus === "ACTIVE";
}

/** canManage(actor, project) из МПП: менять ПО, команду и релизы может менеджер. */
export function canManage(m: Membership, projectStatus: ProjectStatus): boolean {
  return m.roles.has("MANAGER") && projectStatus === "ACTIVE";
}
