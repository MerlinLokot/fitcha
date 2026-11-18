/**
 * Тестовые данные — условный пример из макетов и сквозного сценария:
 * «Магазин заказов», BUG-142, Иванов И., Петров А., Сидорова М., Кузнецов Д.
 * Запуск повторно безопасен: данные сначала удаляются.
 *
 * Роли подобраны так, чтобы на неделе 1 было видно, что права зависят от ПО (BR-01):
 *   Кузнецов — разработчик в «Магазине заказов», но разработчик и тестировщик в «Каталоге».
 */
import { inTransaction, pool } from "./pool";
import type { BugStatus, EventType, Priority, Role } from "../domain/enums";
import { today } from "../services/clock";

const U = {
  ivanov: "00000000-0000-4000-8000-000000000001",
  petrov: "00000000-0000-4000-8000-000000000002",
  sidorova: "00000000-0000-4000-8000-000000000003",
  kuznetsov: "00000000-0000-4000-8000-000000000004",
  smirnova: "00000000-0000-4000-8000-000000000005",
};
const P = {
  shop: "10000000-0000-4000-8000-000000000001",
  catalog: "10000000-0000-4000-8000-000000000002",
  landing: "10000000-0000-4000-8000-000000000003",
};
const R = {
  shop13: "20000000-0000-4000-8000-000000000013",
  shop14: "20000000-0000-4000-8000-000000000014",
  shop141: "20000000-0000-4000-8000-000000000141",
  cat09: "20000000-0000-4000-8000-000000000009",
  cat10: "20000000-0000-4000-8000-000000000010",
};

/** Дата через n дней от сегодня (по часовому поясу системы), YYYY-MM-DD */
function day(n: number): string {
  const d = new Date(today() + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

type SeedBug = {
  id: number;
  project: string;
  title: string;
  description?: string;
  steps: string;
  expected: string;
  actual: string;
  environment?: string;
  priority: Priority;
  status: BugStatus;
  author: string;
  foundIn: string;
  assignee?: string;
  deadline?: string;
  basis?: string;
  fixedIn?: string;
  reviewer?: string;
  rejectionDuplicateOf?: number;
  daysAgo: number;
};

const BUGS: SeedBug[] = [
  {
    id: 130, project: P.catalog, title: "Вылет приложения при смене языка", priority: "CRITICAL",
    status: "CLOSED", author: U.sidorova, foundIn: R.cat09, assignee: U.kuznetsov, deadline: day(-10),
    basis: "Приложение падает у всех пользователей с английской локалью", fixedIn: R.cat10,
    reviewer: U.sidorova, daysAgo: 20,
    steps: "1. Открыть каталог\n2. Переключить язык на English", expected: "Интерфейс на английском",
    actual: "Приложение закрывается",
  },
  {
    id: 131, project: P.shop, title: "Дублируется товар в корзине", priority: "MEDIUM",
    status: "REJECTED", author: U.sidorova, foundIn: R.shop13, rejectionDuplicateOf: 141,
    basis: "Та же причина, что у BUG-141: корзина пересобирается при обновлении", daysAgo: 12,
    steps: "1. Добавить товар\n2. Обновить страницу", expected: "Один товар", actual: "Два одинаковых товара",
  },
  {
    id: 133, project: P.shop, title: "Опечатка в письме-подтверждении", priority: "LOW", status: "NEW",
    author: U.sidorova, foundIn: R.shop13, daysAgo: 9,
    steps: "1. Оформить заказ\n2. Открыть письмо", expected: "«Ваш заказ принят»", actual: "«Ваш закз принят»",
  },
  {
    id: 135, project: P.shop, title: "Не отправляется письмо-подтверждение", priority: "HIGH",
    status: "PLANNED", author: U.sidorova, foundIn: R.shop14, assignee: U.petrov, deadline: day(4),
    basis: "Покупатели не получают подтверждение и звонят в поддержку", daysAgo: 7,
    steps: "1. Оформить заказ с email\n2. Подождать 5 минут", expected: "Письмо пришло", actual: "Письма нет",
  },
  {
    id: 137, project: P.catalog, title: "Поиск не находит товары с буквой «ё»", priority: "MEDIUM",
    status: "RETURNED", author: U.sidorova, foundIn: R.cat09, assignee: U.petrov, deadline: day(2),
    basis: "Частый запрос пользователей: «ёлка», «мёд»", fixedIn: R.cat10, reviewer: U.sidorova, daysAgo: 6,
    steps: "1. Ввести в поиск «мёд»", expected: "Найдены товары «Мёд»", actual: "Ничего не найдено",
  },
  {
    id: 139, project: P.shop, title: "Неверная сумма при применении скидки", priority: "HIGH",
    status: "IN_REVIEW", author: U.sidorova, foundIn: R.shop13, assignee: U.kuznetsov, deadline: day(1),
    basis: "Покупатели платят больше, чем должны", fixedIn: R.shop141, daysAgo: 5,
    steps: "1. Добавить товар за 1000 ₽\n2. Применить промокод SALE10", expected: "К оплате 900 ₽",
    actual: "К оплате 1000 ₽",
  },
  {
    id: 141, project: P.shop, title: "Пустая корзина после обновления страницы", priority: "HIGH",
    status: "IN_PROGRESS", author: U.sidorova, foundIn: R.shop14, assignee: U.petrov, deadline: day(-2),
    basis: "Теряются заказы: покупатели уходят с пустой корзиной", daysAgo: 4,
    steps: "1. Добавить товар в корзину\n2. Нажать F5", expected: "Товар остался в корзине",
    actual: "Корзина пустая",
  },
  {
    id: 142, project: P.shop, title: "Не работает кнопка «Подтвердить заказ»", priority: "CRITICAL",
    status: "NEW", author: U.sidorova, foundIn: R.shop14, daysAgo: 1,
    description:
      "При оформлении заказа кнопка «Подтвердить заказ» не реагирует на нажатие, заказ не создаётся. " +
      "Воспроизводится у всех пользователей с непустой корзиной.",
    steps:
      "1. Войти как покупатель и добавить любой товар в корзину\n2. Открыть корзину и нажать «Оформить»\n" +
      "3. Заполнить адрес доставки\n4. Нажать «Подтвердить заказ»",
    expected: "Заказ создаётся, открывается страница оплаты",
    actual: "Ничего не происходит. В консоли браузера: TypeError: cart.total is undefined",
    environment: "Windows 11, Chrome 129",
  },
];

/** История: события на пути от «Новый» до нужного статуса (по таблице T1–T8). */
function historyFor(b: SeedBug) {
  type Ev = { type: EventType; author: string; from: BugStatus | null; to: BugStatus | null; details?: string };
  const ev: Ev[] = [{ type: "CREATED", author: b.author, from: null, to: "NEW" }];
  const plan = () => ev.push({ type: "PLANNED", author: U.ivanov, from: "NEW", to: "PLANNED", details: b.basis });
  const take = () => ev.push({ type: "TAKEN", author: b.assignee!, from: "PLANNED", to: "IN_PROGRESS" });
  const submit = (from: BugStatus) =>
    ev.push({ type: "SUBMITTED", author: b.assignee!, from, to: "IN_REVIEW" });

  if (b.status === "REJECTED") {
    ev.push({ type: "REJECTED", author: U.ivanov, from: "NEW", to: "REJECTED", details: b.basis });
    return ev;
  }
  if (b.status === "NEW") return ev;
  plan();
  if (b.status === "PLANNED") return ev;
  take();
  if (b.status === "IN_PROGRESS") return ev;
  submit("IN_PROGRESS");
  if (b.status === "IN_REVIEW") return ev;
  if (b.status === "RETURNED") {
    ev.push({ type: "RETURNED", author: b.reviewer!, from: "IN_REVIEW", to: "RETURNED",
      details: "Поиск по «ё» работает, но по «е» товары с «ё» по-прежнему не находятся" });
    return ev;
  }
  ev.push({ type: "CLOSED", author: b.reviewer!, from: "IN_REVIEW", to: "CLOSED" });
  return ev;
}

async function main() {
  await inTransaction(async (db) => {
    await db.query(`TRUNCATE notifications, bug_events, bugs, releases, project_member_roles,
                    project_members, projects, users RESTART IDENTITY CASCADE`);

    await db.query(
      `INSERT INTO users (id, full_name, email) VALUES
        ($1, 'Иванов И.',   'ivanov@fitcha.local'),
        ($2, 'Петров А.',   'petrov@fitcha.local'),
        ($3, 'Сидорова М.', 'sidorova@fitcha.local'),
        ($4, 'Кузнецов Д.', 'kuznetsov@fitcha.local'),
        ($5, 'Смирнова Е.', 'smirnova@fitcha.local')`,
      [U.ivanov, U.petrov, U.sidorova, U.kuznetsov, U.smirnova],
    );

    await db.query(
      `INSERT INTO projects (id, name, description, repository_url, status) VALUES
        ($1, 'Магазин заказов', 'Интернет-магазин учебной команды 4', 'https://git.example.edu/team4/shop', 'ACTIVE'),
        ($2, 'Каталог', 'Каталог товаров с поиском', 'https://git.example.edu/team4/catalog', 'ACTIVE'),
        ($3, 'Старый лендинг', 'Проект прошлого семестра', NULL, 'ARCHIVED')`,
      [P.shop, P.catalog, P.landing],
    );

    const members: [string, string, Role[]][] = [
      [P.shop, U.ivanov, ["MANAGER"]],
      [P.shop, U.petrov, ["DEVELOPER"]],
      [P.shop, U.kuznetsov, ["DEVELOPER"]],
      [P.shop, U.sidorova, ["TESTER"]],
      [P.catalog, U.ivanov, ["MANAGER"]],
      [P.catalog, U.petrov, ["DEVELOPER"]],
      [P.catalog, U.kuznetsov, ["DEVELOPER", "TESTER"]],
      [P.catalog, U.sidorova, ["TESTER"]],
      [P.landing, U.ivanov, ["MANAGER"]],
      [P.landing, U.sidorova, ["TESTER"]],
      // Смирнова Е. — ни в одном ПО: проверка пустого состояния списка (АД-03)
    ];
    for (const [projectId, userId, roles] of members) {
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO project_members (project_id, user_id) VALUES ($1, $2) RETURNING id`,
        [projectId, userId],
      );
      for (const role of roles) {
        await db.query(`INSERT INTO project_member_roles (member_id, role) VALUES ($1, $2)`, [rows[0].id, role]);
      }
    }

    await db.query(
      `INSERT INTO releases (id, project_id, version, planned_date, status) VALUES
        ($1, $6, '1.3',   NULL, 'RELEASED'),
        ($2, $6, '1.4',   NULL, 'RELEASED'),
        ($3, $6, '1.4.1', $8,   'PLANNED'),
        ($4, $7, '0.9',   NULL, 'RELEASED'),
        ($5, $7, '1.0',   $8,   'PLANNED')`,
      [R.shop13, R.shop14, R.shop141, R.cat09, R.cat10, P.shop, P.catalog, day(14)],
    );

    // Сначала все баги без ссылки на дубликат, потом ссылка (BUG-131 → BUG-141)
    for (const b of BUGS) {
      const created = `now() - interval '${b.daysAgo} days'`;
      await db.query(
        `INSERT INTO bugs (id, project_id, title, description, steps_to_reproduce, expected_result,
                           actual_result, environment, priority, status, author_id, assignee_id, deadline,
                           planning_basis, found_in_release_id, fixed_in_release_id, rejection_reason,
                           return_count, version, created_at, updated_at, closed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,
                 ${created}, ${created}, ${b.status === "CLOSED" || b.status === "REJECTED" ? "now()" : "NULL"})`,
        [
          b.id, b.project, b.title, b.description ?? null, b.steps, b.expected, b.actual,
          b.environment ?? null, b.priority, b.status, b.author, b.assignee ?? null, b.deadline ?? null,
          b.basis ?? null, b.foundIn, b.fixedIn ?? null, b.rejectionDuplicateOf ? "DUPLICATE" : null,
          b.status === "RETURNED" ? 1 : 0, historyFor(b).length - 1,
        ],
      );
      let i = 0;
      for (const e of historyFor(b)) {
        await db.query(
          `INSERT INTO bug_events (bug_id, author_id, type, from_status, to_status, details, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, now() - interval '${b.daysAgo} days' + interval '${i++} hours')`,
          [b.id, e.author, e.type, e.from, e.to, e.details ?? null],
        );
      }
    }
    for (const b of BUGS.filter((x) => x.rejectionDuplicateOf)) {
      await db.query(`UPDATE bugs SET duplicate_of_id = $1 WHERE id = $2`, [b.rejectionDuplicateOf, b.id]);
    }
    // Следующий новый баг получит номер BUG-143
    await db.query(`SELECT setval('bugs_id_seq', (SELECT max(id) FROM bugs))`);

    // N-01 менеджеру о новых багах
    for (const b of BUGS.filter((x) => x.status === "NEW")) {
      await db.query(
        `INSERT INTO notifications (recipient_id, type, text, bug_id, project_id)
         VALUES ($1, 'BUG_CREATED', $2, $3, $4)`,
        [U.ivanov, `Сидорова М. создал(а) BUG-${b.id} «${b.title}» в Магазин заказов`, b.id, b.project],
      );
    }
  });
}

main()
  .then(() => console.log("Тестовые данные загружены: 5 пользователей, 3 ПО, 8 багов."))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
