# Локальный стенд Fitcha

Требуются Node.js 24, npm и PostgreSQL. Следующие команды PowerShell из корня проекта собирают интерфейс и запускают его вместе с API на одном адресе. Порт 55434 и именованный том проекта Compose `fitcha-demo` выделены для стенда.

```powershell
cd fitcha-frontend
npm.cmd ci
npm.cmd run build
cd ../fitcha-backend
npm.cmd ci
$env:POSTGRES_BIND = '127.0.0.1:55434'
docker compose -p fitcha-demo up -d --wait
$env:DATABASE_URL = 'postgresql://fitcha:fitcha@127.0.0.1:55434/fitcha'
$env:PORT = '4180'
$env:HOST = '127.0.0.1'
$env:CORS_ORIGIN = 'http://127.0.0.1:4180'
$env:FRONTEND_DIST = '../fitcha-frontend/dist'
npm.cmd run db:migrate
npm.cmd start
```

Откройте http://127.0.0.1:4180 и зарегистрируйтесь. Создатель ПО получает роль менеджера. Для создания бага выдайте себе роль тестировщика в составе ПО. Для проверки исправления назначьте отдельного разработчика.

При размещении за HTTPS укажите внешний адрес в `CORS_ORIGIN`, задайте `NODE_ENV=production` и передавайте запросы на тот же сервер. База хранит данные и вложения в одном томе. PNG, JPEG и текстовые логи UTF-8 принимаются до 10 МиБ на файл. Предел запроса с файлами — 32 МиБ.

Планировщик работает внутри процесса API. С 09:00 в `TIMEZONE` (по умолчанию Asia/Tomsk) ответственный и менеджеры активного ПО получают по одному уведомлению на баг за день. Просрочка учитывает статусы PLANNED, IN_PROGRESS и RETURNED. После перезапуска сервер проверяет текущий день.

Для тестов в каталоге backend выполните `docker compose -f docker-compose.test.yml up -d --wait`, задайте `TEST_DATABASE_URL=postgresql://fitcha_test:fitcha_test@127.0.0.1:55433/fitcha_test` и запустите `npm.cmd test`. Тесты создают отдельные временные схемы.
