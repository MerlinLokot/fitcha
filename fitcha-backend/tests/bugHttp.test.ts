import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApp, testCookie } from "./httpFixture";
import { testDatabaseUrl } from "./postgresFixture";

type Actor = { id: string; cookie: string };

describe.skipIf(!testDatabaseUrl)("HTTP bug flows with separate PostgreSQL", () => {
  let app: Awaited<ReturnType<typeof startTestApp>>;
  let tester: Actor, manager: Actor, developer: Actor, substitute: Actor, outsider: Actor;
  let project: string, otherProject: string;

  async function createActor(name: string): Promise<Actor> {
    const email = `${name}@example.test`;
    const password = "a-test-password";
    const response = await app.request("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: app.origin },
      body: JSON.stringify({ fullName: name, email, password, confirmPassword: password }),
    });
    expect(response.status).toBe(201);
    const { rows: [user] } = await app.db.query<{ id: string }>("SELECT id FROM users WHERE email=$1", [email]);
    return { id: user.id, cookie: testCookie(response) };
  }

  async function grant(actor: Actor, projectId: string, ...roles: string[]) {
    const { rows: [member] } = await app.db.query(
      "INSERT INTO project_members (project_id,user_id) VALUES ($1,$2) RETURNING id", [projectId, actor.id],
    );
    await app.db.query("INSERT INTO project_member_roles SELECT $1, unnest($2::role[])", [member.id, roles]);
  }

  const get = (path: string, actor: Actor) => app.request(path, { headers: { Cookie: actor.cookie } });
  const post = (path: string, actor: Actor, body: Record<string, unknown>) => app.request(path, {
    method: "POST",
    headers: { Cookie: actor.cookie, Origin: app.origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  function upload(path: string, actor: Actor, fields: object, name = "report.log") {
    const body = new FormData();
    body.set("fields", JSON.stringify(fields));
    body.append("files", new Blob(["diagnostic log"]), name);
    return app.request(path, { method: "POST", headers: { Cookie: actor.cookie, Origin: app.origin }, body });
  }
  const draft = (overrides = {}) => ({
    projectId: project, title: "A report for the workflow", stepsToReproduce: "steps",
    expectedResult: "expected", actualResult: "actual", ...overrides,
  });
  async function openBug(actor = tester, overrides = {}) {
    const response = await post("/bugs", actor, draft(overrides));
    expect(response.status).toBe(201);
    const { id } = await response.json();
    return id as number;
  }
  const action = (id: number, actor: Actor, fields: Record<string, unknown>) =>
    post(`/bugs/${id}/actions`, actor, fields);
  const plan = (assignee = developer) => ({
    action: "PLAN", version: 0, assigneeId: assignee.id,
    deadline: "2100-01-01", priority: "HIGH", planningBasis: "Please investigate this regression",
  });

  beforeAll(async () => {
    app = await startTestApp();
    [tester, manager, developer, substitute, outsider] =
      await Promise.all(["tester", "manager", "developer", "substitute", "outsider"].map(createActor));
    const { rows } = await app.db.query("INSERT INTO projects (name) VALUES ('Project one'),('Project two') RETURNING id");
    [project, otherProject] = rows.map(({ id }) => id);
    await grant(tester, project, "TESTER", "MANAGER");
    await grant(manager, project, "MANAGER");
    await grant(developer, project, "DEVELOPER");
    await grant(substitute, project, "DEVELOPER");
    await grant(outsider, otherProject, "TESTER", "DEVELOPER", "MANAGER");
  }, 15000);

  afterAll(async () => { await app?.close(); });

  it("returns the text bug and records creation once without self-notification", async () => {
    const response = await post("/bugs", tester, draft());
    expect(response.status).toBe(201);
    const { id } = await response.json();
    const bug = await get(`/bugs/${id}`, manager);
    expect(bug.status).toBe(200);
    expect(await bug.json()).toMatchObject({ status: "NEW", key: `BUG-${id}`, version: 0 });
    const history = await get(`/bugs/${id}/history`, tester);
    expect(await history.json()).toMatchObject([{ type: "CREATED", toStatus: "NEW", authorId: tester.id, summary: "создал(а) баг" }]);
    expect((await get(`/bugs/${id}`, outsider)).status).toBe(403);
    expect((await get(`/bugs/${id}/history`, outsider)).status).toBe(403);
    const { rows } = await app.db.query("SELECT recipient_id,type FROM notifications WHERE bug_id=$1", [id]);
    expect(rows).toEqual([{ recipient_id: manager.id, type: "BUG_CREATED" }]);
  });

  it("enforces the creation role, the draft and the release ownership", async () => {
    expect((await post("/bugs", developer, draft())).status).toBe(403);
    expect((await post("/bugs", tester, draft({ title: "" }))).status).toBe(400);
    const { rows: [release] } = await app.db.query("INSERT INTO releases (project_id,version) VALUES ($1,'1.0') RETURNING id", [otherProject]);
    expect((await post("/bugs", tester, draft({ foundInReleaseId: release.id }))).status).toBe(400);
  });

  it("loads project roles, release and open count from the existing schema", async () => {
    const { rows: [release] } = await app.db.query(
      "INSERT INTO releases (project_id,version,planned_date) VALUES ($1,'2.0','2100-01-03') RETURNING id",
      [project],
    );
    const id = await openBug(tester, { foundInReleaseId: release.id });
    const details = await get(`/projects/${project}`, tester);
    expect(details.status).toBe(200);
    expect(await details.json()).toMatchObject({
      id: project,
      myRoles: ["MANAGER", "TESTER"],
      canManage: true,
      canCreateBugs: true,
      releases: [{ id: release.id, version: "2.0", plannedDate: "2100-01-03", status: "PLANNED" }],
      members: expect.arrayContaining([{ userId: tester.id, fullName: "tester", email: "tester@example.test", roles: ["MANAGER", "TESTER"] }]),
    });
    expect((await get(`/projects/${project}`, outsider)).status).toBe(403);
    const { rows: [count] } = await app.db.query("SELECT count(*)::int AS open FROM bugs WHERE project_id = $1", [project]);
    expect(await (await get("/projects", tester)).json()).toEqual([{
      id: project, name: "Project one", status: "ACTIVE", myRoles: ["MANAGER", "TESTER"], openBugs: count.open,
    }]);
    expect(await (await get(`/bugs/${id}`, tester)).json()).toMatchObject({
      foundIn: { id: release.id, version: "2.0" },
    });

    await app.db.query("UPDATE projects SET status = 'ARCHIVED' WHERE id = $1", [project]);
    try {
      expect(await (await get("/projects", tester)).json()).toEqual([]);
      expect(await (await get("/projects?includeArchived=true", tester)).json()).toMatchObject([{ id: project, status: "ARCHIVED" }]);
    } finally {
      await app.db.query("UPDATE projects SET status = 'ACTIVE' WHERE id = $1", [project]);
    }
  });

  it("keeps bug search, filters, pagination and project visibility", async () => {
    const first = await openBug(tester, { title: "Search 50%_ error", priority: "HIGH" });
    const second = await openBug(tester, { title: "Search 50%_ warning", priority: "HIGH" });
    await openBug(tester, { title: "Search 50XY error", priority: "HIGH" });
    const numeric = await openBug(tester, { title: `Ошибка ${first} при оплате` });
    const matches = await (await get(`/bugs?q=${first}`, tester)).json();
    expect(matches.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: first }),
      expect.objectContaining({ id: numeric }),
    ]));
    await openBug(outsider, { projectId: otherProject, title: "Search 50%_ private", priority: "HIGH" });
    const q = encodeURIComponent("50%_");
    const path = `/bugs?q=${q}&status=NEW&priority=HIGH&author=me&assignee=none&sort=number&order=asc&size=1`;
    const list = await get(path, tester);
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({ items: [{ id: first, key: `BUG-${first}`, assignee: null }], total: 2, size: 1 });
    expect(await (await get(path + "&page=1", tester)).json()).toMatchObject({ items: [{ id: second }], page: 1 });
    expect(await (await get(`/bugs?q=BUG-${first}`, tester)).json()).toMatchObject({ items: [{ id: first }], total: 1 });
    expect(await (await get(`/bugs?q=BUG-${first}`, outsider)).json()).toMatchObject({ items: [], total: 0 });
    expect(await (await get("/bugs?awaitingReview=true", tester)).json()).toMatchObject({ items: [], total: 0 });
  });

  it("manages projects, members and releases with the creator as the only manager", async () => {
    const created = await post("/projects", manager, { name: "Managed project" });
    expect(created.status).toBe(201);
    const { id } = await created.json();
    const path = `/projects/${id}`;
    expect((await app.db.query(`
      SELECT m.user_id FROM projects p
      JOIN project_members m ON m.id = p.project_manager_id AND m.project_id = p.id
      WHERE p.id = $1
    `, [id])).rows).toEqual([{ user_id: manager.id }]);
    const change = (method: string, suffix: string, fields?: unknown, actor = manager) => app.request(path + suffix, {
      method, headers: { Cookie: actor.cookie, Origin: app.origin, "Content-Type": "application/json" },
      body: fields ? JSON.stringify(fields) : undefined,
    });
    expect(await (await get(path, manager)).json()).toMatchObject({ myRoles: ["MANAGER"] });
    expect((await change("PATCH", "", { name: "Renamed project" }, outsider)).status).toBe(403);
    expect((await change("PATCH", "", { name: "Renamed project", repositoryUrl: "https://example.test/repo" })).status).toBe(204);
    expect((await change("PATCH", `/members/${manager.id}`, { roles: ["TESTER", "DEVELOPER"] })).status).toBe(204);
    expect(await (await get(path, manager)).json()).toMatchObject({ myRoles: ["MANAGER", "DEVELOPER", "TESTER"] });
    expect((await change("PATCH", `/members/${manager.id}`, { roles: [] })).status).toBe(204);
    expect(await (await get(path, manager)).json()).toMatchObject({ myRoles: ["MANAGER"] });
    expect((await change("DELETE", `/members/${manager.id}`)).status).toBe(409);
    expect((await change("POST", "/members", { email: "tester@example.test", roles: ["MANAGER"] })).status).toBe(400);
    expect((await change("POST", "/members", { email: "tester@example.test", roles: ["TESTER"] })).status).toBe(204);
    expect((await change("PATCH", `/members/${tester.id}`, { roles: ["MANAGER", "TESTER"] })).status).toBe(400);
    expect(await (await get(path, tester)).json()).toMatchObject({ myRoles: ["TESTER"], canManage: false });
    expect(await (await get("/notifications", tester)).json()).toMatchObject({
      items: expect.arrayContaining([expect.objectContaining({ projectId: id })]),
    });
    expect((await change("POST", "/releases", { version: "3.0" })).status).toBe(204);
    expect((await change("POST", "/releases", { version: "3.0" })).status).toBe(409);
    const { releases: [release] } = await (await get(path, manager)).json();
    expect((await change("PATCH", `/releases/${release.id}`, { status: "RELEASED" })).status).toBe(204);
    await openBug(tester, { projectId: id, foundInReleaseId: release.id });
    expect((await change("PATCH", `/releases/${release.id}`, { status: "PLANNED" })).status).toBe(409);
    expect((await change("DELETE", `/releases/${release.id}`)).status).toBe(409);
    expect((await change("POST", "/archive")).status).toBe(204);
    expect((await change("POST", "/releases", { version: "4.0" })).status).toBe(403);
    expect(await (await get(path, tester)).json()).toMatchObject({ status: "ARCHIVED", canManage: false });
    expect((await change("POST", "/restore", undefined, tester)).status).toBe(403);
    expect((await change("POST", "/restore")).status).toBe(204);
    expect(await (await get(path, manager)).json()).toMatchObject({ status: "ACTIVE", canManage: true });
  });

  it("submits a fix, rejects self-review, returns it and closes after resubmission", async () => {
    const { rows: [release] } = await app.db.query(
      "INSERT INTO releases (project_id,version) VALUES ($1,'review-1') RETURNING id", [project],
    );
    const id = await openBug();
    expect((await action(id, manager, plan())).status).toBe(200);
    expect((await action(id, developer, { action: "TAKE", version: 1 })).status).toBe(200);
    const submission = {
      action: "SUBMIT", version: 2, releaseId: release.id,
      links: ["https://example.test/team/repo/pull/42"], note: "Проверить Chrome",
    };
    expect((await action(id, substitute, submission)).status).toBe(403);
    expect((await action(id, developer, { ...submission, links: ["ftp://example.test/invalid"] })).status).toBe(400);
    const submitted = await action(id, developer, submission);
    expect(submitted.status).toBe(200);
    expect(await submitted.json()).toMatchObject({
      status: "IN_REVIEW", version: 3, fixedIn: { id: release.id },
      links: [{ label: "MR #42", type: "MERGE_REQUEST" }],
    });
    const { rows: [member] } = await app.db.query(
      "SELECT id FROM project_members WHERE project_id=$1 AND user_id=$2", [project, developer.id],
    );
    await app.db.query("INSERT INTO project_member_roles (member_id,role) VALUES ($1,'TESTER')", [member.id]);
    try {
      expect((await action(id, developer, { action: "CLOSE", version: 3 })).status).toBe(403);
      expect((await action(id, tester, { action: "RETURN", version: 3 })).status).toBe(400);
      const returned = await upload(`/bugs/${id}/actions`, tester, { action: "RETURN", version: 3, note: "Нужна правка для Safari" });
      expect(returned.status).toBe(200);
      expect(await returned.json()).toMatchObject({ status: "RETURNED", attachments: [{ name: "report.log" }] });
      const resubmitted = await action(id, developer, {
        ...submission, version: 4, links: [...submission.links, "https://example.test/team/repo/commit/abc123"],
      });
      expect(await resubmitted.json()).toMatchObject({
        returnCount: 1, links: [{ label: "MR #42" }, { label: "Коммит abc123" }],
      });
      const closed = await action(id, tester, { action: "CLOSE", version: 5 });
      expect(await closed.json()).toMatchObject({ status: "CLOSED", version: 6, closedAt: expect.any(String) });
      expect((await upload(`/bugs/${id}/attachments`, tester, {})).status).toBe(403);
      const notifications = await app.db.query(
        "SELECT recipient_id, type FROM notifications WHERE bug_id=$1 AND type IN ('BUG_SUBMITTED','BUG_RETURNED','BUG_CLOSED') ORDER BY id", [id],
      );
      expect(notifications.rows.filter((row) => row.type === "BUG_SUBMITTED")).toEqual([
        { recipient_id: tester.id, type: "BUG_SUBMITTED" }, { recipient_id: tester.id, type: "BUG_SUBMITTED" },
      ]);
      expect(notifications.rows).toEqual(expect.arrayContaining([
        { recipient_id: developer.id, type: "BUG_RETURNED" },
        { recipient_id: developer.id, type: "BUG_CLOSED" },
        { recipient_id: manager.id, type: "BUG_CLOSED" },
      ]));
      expect(notifications.rows).not.toContainEqual({ recipient_id: tester.id, type: "BUG_CLOSED" });
    } finally {
      await app.db.query("DELETE FROM project_member_roles WHERE member_id=$1 AND role='TESTER'", [member.id]);
    }
  });

  it("allows comments on a final bug, notifies once and keeps archives read-only", async () => {
    const id = await openBug();
    const path = `/bugs/${id}/comments`;
    expect((await action(id, manager, { action: "REJECT", version: 0, rejectionReason: "WONT_FIX", planningBasis: "Outside the scope" })).status).toBe(200);
    expect((await post(path, manager, { text: " " })).status).toBe(400);
    expect((await post(path, outsider, { text: "Forbidden" })).status).toBe(403);
    const posted = await post(path, manager, { text: "Спасибо за отчёт" });
    expect(posted.status).toBe(201);
    expect(await (await get(path, tester)).json()).toMatchObject([{ authorName: "manager", text: "Спасибо за отчёт" }]);
    expect((await get(path, outsider)).status).toBe(403);
    expect((await post(path, tester, { text: "Увидел решение" })).status).toBe(201);
    expect((await app.db.query("SELECT recipient_id FROM notifications WHERE bug_id=$1 AND type='COMMENT_ADDED'", [id])).rows)
      .toEqual([{ recipient_id: tester.id }]);
    expect(await (await get(`/bugs/${id}`, tester)).json()).toMatchObject({ status: "REJECTED", version: 1 });
    await app.db.query("UPDATE projects SET status='ARCHIVED' WHERE id=$1", [project]);
    try {
      expect((await get(path, tester)).status).toBe(200);
      expect((await post(path, manager, { text: "Архив" })).status).toBe(403);
    } finally {
      await app.db.query("UPDATE projects SET status='ACTIVE' WHERE id=$1", [project]);
    }
  });

  it("uses the same expected version for the update, event and notification", async () => {
    const { executeBugAction } = await import("../src/services/bugActionService");
    const id = await openBug();
    const fields = plan();
    const results = await Promise.allSettled([
      executeBugAction(manager.id, id, "PLAN", fields),
      executeBugAction(tester.id, id, "PLAN", fields),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({ reason: { status: 409 } });
    expect(await (await get(`/bugs/${id}`, manager)).json()).toMatchObject({ status: "PLANNED", version: 1 });
    expect((await app.db.query("SELECT 1 FROM bug_events WHERE bug_id=$1 AND type='PLANNED'", [id])).rowCount).toBe(1);
    expect((await app.db.query("SELECT 1 FROM notifications WHERE bug_id=$1 AND type='BUG_ASSIGNED'", [id])).rowCount).toBe(1);
    await expect(executeBugAction(outsider.id, id, "PLAN", fields)).rejects.toMatchObject({ status: 403 });
  });

  it("rolls back the version and event when notification persistence fails", async () => {
    const { executeBugAction } = await import("../src/services/bugActionService");
    const id = await openBug();
    await app.db.query(`ALTER TABLE notifications ADD CONSTRAINT reject_assignment_for_test
      CHECK (bug_id IS DISTINCT FROM ${id} OR type <> 'BUG_ASSIGNED')`);
    try {
      await expect(executeBugAction(manager.id, id, "PLAN", plan())).rejects.toMatchObject({ code: "23514" });
    } finally {
      await app.db.query("ALTER TABLE notifications DROP CONSTRAINT reject_assignment_for_test");
    }
    expect(await (await get(`/bugs/${id}`, manager)).json()).toMatchObject({ status: "NEW", version: 0 });
    expect((await app.db.query("SELECT type FROM bug_events WHERE bug_id=$1", [id])).rows).toEqual([{ type: "CREATED" }]);
  });

  it("plans the bug, exposes only same-project developers and counts active assignments", async () => {
    const id = await openBug();
    const path = `/bugs/${id}/planning-options`;
    const { developers } = await (await get(path, manager)).json();
    expect(developers.map((candidate: Actor) => candidate.id)).toEqual([developer.id, substitute.id]);
    expect((await get(path, developer)).status).toBe(403);
    for (const wrong of [outsider, tester]) {
      const response = await action(id, manager, plan(wrong));
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ fields: { assigneeId: expect.any(String) } });
    }
    const planned = await action(id, manager, plan());
    expect(planned.status).toBe(200);
    expect(await planned.json()).toMatchObject({ version: 1, status: "PLANNED", priority: "HIGH", assignee: { id: developer.id } });
    const after = await (await get(path, manager)).json();
    expect(after.developers[0].activeAssignments).toBe(developers[0].activeAssignments + 1);
    expect((await app.db.query("SELECT type,recipient_id FROM notifications WHERE bug_id=$1 AND type='BUG_ASSIGNED'", [id])).rows)
      .toEqual([{ type: "BUG_ASSIGNED", recipient_id: developer.id }]);
    expect((await action(id, manager, plan())).status).toBe(409);
  });

  it("requires a changed plan and records its previous and next values", async () => {
    const id = await openBug();
    expect((await action(id, manager, plan())).status).toBe(200);
    await app.db.query("UPDATE bugs SET status='IN_PROGRESS' WHERE id=$1", [id]);
    const input = { ...plan(), action: "REPLAN", version: 1, planningBasis: "Updated plan for QA" };
    const unchanged = await action(id, manager, input);
    expect(unchanged.status).toBe(400);
    expect(await unchanged.json()).toMatchObject({ fields: { plan: expect.any(String) } });
    const sameAssignee = await action(id, manager, { ...input, deadline: "2100-01-02" });
    expect(sameAssignee.status).toBe(200);
    expect(await sameAssignee.json()).toMatchObject({ version: 2, status: "IN_PROGRESS", deadline: "2100-01-02" });
    const reassigned = await action(id, manager, { ...input, version: 2, assigneeId: substitute.id, deadline: "2100-01-02" });
    expect(reassigned.status).toBe(200);
    expect(await reassigned.json()).toMatchObject({ version: 3, status: "PLANNED", assignee: { id: substitute.id } });
    const history = await (await get(`/bugs/${id}/history`, manager)).json();
    expect(history.slice(-2)).toMatchObject([
      { type: "REPLANNED", fromStatus: "IN_PROGRESS", toStatus: "IN_PROGRESS", details: expect.stringContaining("2100-01-01 → 2100-01-02") },
      { type: "REPLANNED", fromStatus: "IN_PROGRESS", toStatus: "PLANNED", details: expect.stringContaining("developer → substitute") },
    ]);
    const { rows } = await app.db.query("SELECT type,recipient_id FROM notifications WHERE bug_id=$1 AND type<>'BUG_CREATED' ORDER BY id", [id]);
    expect(rows).toEqual([
      { type: "BUG_ASSIGNED", recipient_id: developer.id }, { type: "PLAN_CHANGED", recipient_id: developer.id },
      { type: "BUG_ASSIGNED", recipient_id: substitute.id }, { type: "BUG_UNASSIGNED", recipient_id: developer.id },
    ]);
  });

  it("rejects duplicates only if they point at a different existing bug in the same project", async () => {
    const id = await openBug();
    const duplicate = await openBug();
    const unrelated = await openBug(outsider, { projectId: otherProject });
    const fields = { action: "REJECT", version: 0, rejectionReason: "DUPLICATE", planningBasis: "This was already reported" };
    for (const duplicateOfId of [undefined, id, unrelated, "BUG-999999"]) {
      const invalid = await action(id, manager, { ...fields, duplicateOfId });
      expect(invalid.status).toBe(400);
      expect(await invalid.json()).toMatchObject({ fields: { duplicateOfId: expect.any(String) } });
    }
    const result = await action(id, manager, { ...fields, duplicateOfId: `BUG-${duplicate}` });
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ status: "REJECTED", version: 1, duplicateOf: { id: duplicate } });
    expect((await app.db.query("SELECT type,recipient_id FROM notifications WHERE bug_id=$1 AND type='BUG_REJECTED'", [id])).rows)
      .toEqual([{ type: "BUG_REJECTED", recipient_id: tester.id }]);
    expect((await action(id, manager, fields)).status).toBe(409);
  });

  it("deduplicates rejection recipients and excludes the acting user", async () => {
    await app.db.query(`INSERT INTO project_member_roles
      SELECT id, 'TESTER'::role FROM project_members WHERE project_id=$1 AND user_id=$2`, [project, developer.id]);
    const id = await openBug(developer);
    const fields = { action: "REJECT", rejectionReason: "WONT_FIX", planningBasis: "Keeping this behavior is intentional" };
    expect((await action(id, manager, plan())).status).toBe(200);
    expect((await action(id, manager, { ...fields, version: 1 })).status).toBe(200);
    const self = await openBug();
    expect((await action(self, tester, { ...fields, version: 0 })).status).toBe(200);
    const { rows } = await app.db.query(
      "SELECT bug_id,recipient_id FROM notifications WHERE bug_id IN ($1,$2) AND type='BUG_REJECTED'", [id, self],
    );
    expect(rows).toEqual([{ bug_id: id, recipient_id: developer.id }]);
  });

  it("orders the TAKE checks by general access, version, then assignment", async () => {
    const id = await openBug();
    expect((await action(id, manager, plan())).status).toBe(200);
    expect((await action(id, manager, { ...plan(substitute), action: "REPLAN", version: 1 })).status).toBe(200);
    const take = { action: "TAKE", version: 2 };
    expect((await action(id, outsider, { ...take, version: 1 })).status).toBe(403);
    expect((await action(id, developer, { ...take, version: 1 })).status).toBe(409);
    expect((await action(id, developer, take)).status).toBe(403);
    expect((await action(id, manager, take)).status).toBe(403);
    const result = await action(id, substitute, take);
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({ status: "IN_PROGRESS", version: 3, allowedActions: ["SUBMIT"] });
    const events = await (await get(`/bugs/${id}/history`, substitute)).json();
    expect(events.at(-1)).toMatchObject({ type: "TAKEN", fromStatus: "PLANNED", toStatus: "IN_PROGRESS" });
  });

  it("returns 403 for archived projects and for an assignee whose role was revoked", async () => {
    const id = await openBug();
    expect((await action(id, manager, plan())).status).toBe(200);
    const { rows: [member] } = await app.db.query("SELECT id FROM project_members WHERE project_id=$1 AND user_id=$2", [project, developer.id]);
    await app.db.query("DELETE FROM project_member_roles WHERE member_id=$1 AND role='DEVELOPER'", [member.id]);
    try {
      expect((await action(id, developer, { action: "TAKE", version: 0 })).status).toBe(403);
    } finally {
      await app.db.query("INSERT INTO project_member_roles VALUES ($1,'DEVELOPER')", [member.id]);
    }
    await app.db.query("UPDATE projects SET status='ARCHIVED' WHERE id=$1", [project]);
    try {
      const card = await get(`/bugs/${id}`, developer);
      expect(card.status).toBe(200);
      expect(await card.json()).toMatchObject({ allowedActions: [] });
      expect((await action(id, developer, { action: "TAKE", version: 1 })).status).toBe(403);
      expect((await post("/bugs", tester, draft())).status).toBe(403);
    } finally {
      await app.db.query("UPDATE projects SET status='ACTIVE' WHERE id=$1", [project]);
    }
  });

  it("commits just one competing HTTP action and exposes only the actions of this stage", async () => {
    const id = await openBug();
    expect(await (await get(`/bugs/${id}`, manager)).json()).toMatchObject({ allowedActions: ["PLAN", "REJECT"] });
    expect((await action(id, manager, { action: "CLOSE", version: 0 })).status).toBe(403);
    expect((await action(id, tester, { action: "CLOSE", version: 0 })).status).toBe(409);
    const results = await Promise.all([
      action(id, manager, plan()),
      action(id, tester, { action: "REJECT", version: 0, rejectionReason: "WONT_FIX", planningBasis: "Keep current behavior" }),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const final = await results.find(({ status }) => status === 200)!.json();
    expect(final.version).toBe(1);
    const events = await (await get(`/bugs/${id}/history`, manager)).json();
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({ fromStatus: "NEW", toStatus: final.status });
    const { rows } = await app.db.query("SELECT type FROM notifications WHERE bug_id=$1 AND type <> 'BUG_CREATED'", [id]);
    expect(rows).toEqual(final.status === "PLANNED" ? [{ type: "BUG_ASSIGNED" }] : []);
  });

  it("rolls back all changes when the history write fails", async () => {
    const id = await openBug();
    await app.db.query("ALTER TABLE bug_events ADD CONSTRAINT test_fail_event CHECK (type <> 'PLANNED') NOT VALID");
    try {
      expect((await action(id, manager, plan())).status).toBe(500);
    } finally {
      await app.db.query("ALTER TABLE bug_events DROP CONSTRAINT test_fail_event");
    }
    const current = await (await get(`/bugs/${id}`, manager)).json();
    expect(current).toMatchObject({ status: "NEW", version: 0, assignee: null });
    expect((await app.db.query("SELECT type FROM bug_events WHERE bug_id=$1", [id])).rows).toEqual([{ type: "CREATED" }]);
    expect((await app.db.query("SELECT 1 FROM notifications WHERE bug_id=$1 AND type='BUG_ASSIGNED'", [id])).rowCount).toBe(0);
  });

  it("reports malformed text and rejects ambiguous bug identifiers before PostgreSQL", async () => {
    const broken = await post("/bugs", tester, draft({ stepsToReproduce: "text\0text" }));
    expect(broken.status).toBe(400);
    expect(await broken.json()).toMatchObject({ fields: { stepsToReproduce: expect.any(String) } });
    expect((await get("/bugs/1e3", tester)).status).toBe(404);
    expect((await get("/bugs/9007199254740993", tester)).status).toBe(404);
  });

  it("lists the last 20 notifications and marks only the recipient's own items", async () => {
    const id = await openBug();
    const { rows } = await app.db.query(`
      INSERT INTO notifications (recipient_id,type,text,bug_id,project_id,created_at)
      SELECT $1,'BUG_CREATED','Notification ' || n,$2,$3,now() + n * interval '1 second'
      FROM generate_series(1,21) AS n RETURNING id
    `, [manager.id, id, project]);
    const latest = Number(rows.at(-1)!.id);
    const inbox = await get("/notifications", manager);
    expect(inbox.status).toBe(200);
    const data = await inbox.json();
    expect(data.items).toHaveLength(20);
    expect(data.items[0]).toMatchObject({ id: latest, bugId: id, read: false });
    expect(data.unread).toBeGreaterThanOrEqual(21);
    expect((await post(`/notifications/${latest}/read`, outsider, {})).status).toBe(404);
    expect((await post("/notifications/read-all", outsider, {})).status).toBe(204);
    expect((await (await get("/notifications", manager)).json()).unread).toBe(data.unread);
    expect((await get("/notifications", outsider)).status).toBe(200);
    expect((await post(`/notifications/${latest}/read`, manager, {})).status).toBe(204);
    const afterOne = await (await get("/notifications", manager)).json();
    expect(afterOne.unread).toBe(data.unread - 1);
    expect(afterOne.items[0].read).toBe(true);
    expect((await post("/notifications/read-all", manager, {})).status).toBe(204);
    expect((await (await get("/notifications", manager)).json()).unread).toBe(0);
    expect((await app.request("/notifications")).status).toBe(401);
  });
  it("delivers one daily reminder per manager and assignee across concurrent runs", async () => {
    const id = await openBug();
    expect((await action(id, manager, plan())).status).toBe(200);
    const { DeadlineMonitor } = await import("../src/services/deadlineMonitor");
    const monitor = new DeadlineMonitor();
    await Promise.all([monitor.notifyOverdue("2100-01-02"), monitor.notifyOverdue("2100-01-02")]);
    const { rows } = await app.db.query(
      "SELECT recipient_id FROM notifications WHERE bug_id=$1 AND type='DEADLINE_OVERDUE'", [id],
    );
    expect(rows.map(row => row.recipient_id).sort()).toEqual([manager.id, tester.id, developer.id].sort());
  });

  it("uploads and downloads bug files with project access and validates the whole creation request", async () => {
    const invalid = await upload("/bugs", tester, draft({ title: "Invalid attachment report" }), "fake.png");
    expect(invalid.status).toBe(400);
    expect((await app.db.query("SELECT id FROM bugs WHERE title='Invalid attachment report'")).rows).toEqual([]);
    const created = await upload("/bugs", tester, draft());
    expect(created.status).toBe(201);
    const { id, attachments: [file] } = await created.json();
    const path = `/bugs/${id}/attachments`;
    const downloaded = await get(`${path}/${file.id}`, developer);
    expect(await downloaded.text()).toBe("diagnostic log");
    expect(downloaded.headers.get("content-disposition")).toContain("attachment");
    expect((await get(`${path}/${file.id}`, outsider)).status).toBe(403);
    expect((await upload(path, outsider, {})).status).toBe(403);
    expect((await upload(path, manager, {})).status).toBe(201);
    expect(await (await get(`/bugs/${id}/history`, tester)).json()).toMatchObject([
      { type: "CREATED" }, { type: "ATTACHMENT_ADDED" }, { type: "ATTACHMENT_ADDED" },
    ]);
  });
});
