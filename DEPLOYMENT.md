# Развёртывание Fitcha на Ubuntu

## 1. Подготовка VPS и установка Docker

Установите Git и OpenSSL, затем Docker Engine с плагинами Buildx и Compose. Проверьте доступ к Docker от пользователя, который будет запускать приложение. [Установка Docker Engine на Ubuntu](https://docs.docker.com/engine/install/ubuntu/)

```bash
sudo apt update
sudo apt install git openssl
docker compose version
```

## 2. Настройка DNS

Создайте A-запись домена с публичным IPv4-адресом VPS. Если используется IPv6, добавьте AAAA. Разрешите входящие подключения к TCP 80 и 443 на VPS и в панели провайдера. Caddy получает и продлевает сертификат автоматически. [Автоматический HTTPS в Caddy](https://caddyserver.com/docs/automatic-https)

## 3. Клонирование репозитория

```bash
git clone https://github.com/MerlinLokot/fitcha.git
cd fitcha
```

Дальнейшие команды выполняйте из корня репозитория.

## 4. Настройка `.env.production`

```bash
cp .env.production.example .env.production
chmod 600 .env.production
openssl rand -hex 32
nano .env.production
```

Укажите домен без `https://` и пути, email для Caddy и вставьте сгенерированный пароль в `POSTGRES_PASSWORD`. При использовании существующей базы впишите её текущие имя, пользователя и пароль. Compose хранит серверную базу в томе проекта `fitcha-prod`, отдельно от локальной базы разработки.

## 5. Первый запуск и миграции

```bash
bash deploy/deploy.sh --current
docker compose --env-file .env.production -f compose.prod.yaml ps
```

Скрипт собирает образы, ждёт готовности PostgreSQL, применяет миграции и запускает приложение. Откройте домен по HTTPS и зарегистрируйтесь. Создатель проекта получает роль менеджера в нём.

## 6. Обновление приложения

Для обычного обновления выполните `bash deploy/deploy.sh`. Скрипт получает изменения через `git pull --ff-only`, собирает образы, применяет миграции и запускает обновлённые сервисы. Том PostgreSQL сохраняется между обновлениями.

**Переход с предыдущей конфигурации.** Сделайте дамп по разделу 7, пока доступны прежний Compose и его файл окружения. Оставайтесь в прежней копии репозитория и сохраните настройки домена, имя проекта Compose `fitcha-prod` и текущие `POSTGRES_DB` и `POSTGRES_USER`. В `.env.production` замените `POSTGRES_PASSWORD_FILE` на `POSTGRES_PASSWORD`, скопировав пароль из старого файла. Если пароль содержит `$` или `#`, запишите его в одинарных кавычках как буквальное значение.

После публикации переписанной истории в `origin/main` переключитесь на неё отдельной локальной веткой. Этот переход нужен один раз.

```bash
git fetch origin
git switch -c fitcha-deploy --track origin/main
bash deploy/deploy.sh --current
```

Контейнеры будут пересозданы, а PostgreSQL подключит существующий том. Команда `docker compose down -v` удаляет том вместе с базой.

## 7. Логи и резервная копия базы

```bash
docker compose --env-file .env.production -f compose.prod.yaml logs --tail=100 -f backend caddy
```

```bash
umask 077
mkdir -p backups
docker compose --env-file .env.production -f compose.prod.yaml exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > "backups/fitcha-$(date +%F-%H%M%S).dump"
```

Эта команда работает и с прежней конфигурацией. Дамп включает вложения и сессии.
