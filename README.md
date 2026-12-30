# MAL

Приложение для ведения списка аниме. Инструкции для локальной разработки находятся в [backend](backend/README.md) и [frontend](frontend/README.md).

## Запуск на сервере

Установите Docker с Compose. Для публичного HTTPS направьте домен на сервер и откройте входящие порты 80 и 443. Caddy получает и обновляет сертификаты автоматически.

В корне проекта создайте собственный файл настроек.

```bash
cp -n .env.example .env
```

Укажите домен без протокола в `MAL_SITE_ADDRESS`. Для `POSTGRES_PASSWORD` и `JWT_SECRET` сгенерируйте два разных значения командой `openssl rand -hex 32`. Используйте hex-строку для пароля, поскольку Compose подставляет её в адрес подключения. Ключ `YUMMYANIME_APPLICATION` необязателен. Сохраните параметры базы при повторном запуске с существующим томом.

```bash
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
```

Бэкенд применяет миграции Alembic перед запуском. Caddy отдаёт интерфейс и передаёт бэкенду запросы `/api/*` и `/media/*`. PostgreSQL, Redis и FastAPI доступны внутри сети Compose.

Для обновления после изменения исходников повторите `docker compose up -d --build --wait`. Для остановки используйте `docker compose stop`. База и аватары хранятся в томах `mal_postgres_data` и `mal_media`. Команда `docker compose down -v` удаляет эти тома вместе с данными.

## Проверка на компьютере разработчика

Оба Compose-файла по умолчанию используют имя проекта `mal`. Для независимой проверки задайте в корневом `.env` адрес `MAL_SITE_ADDRESS=http://localhost` и порты `MAL_HTTP_PORT=18890`, `MAL_HTTPS_PORT=18891`. Используйте отдельное имя проекта во всех командах.

```bash
docker compose -p mal-check up -d --build --wait
docker compose -p mal-check ps
docker compose -p mal-check stop
```

Откройте [localhost:18890](http://localhost:18890).
