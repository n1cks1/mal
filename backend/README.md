# MAL — бэкенд

FastAPI обслуживает аккаунты, каталог аниме и списки просмотра. PostgreSQL хранит данные и сессии, Redis обслуживает очередь обновлений и кеш Shikimori. Аватары сохраняются в `media/avatars`.

## Локальный запуск

Понадобятся Python 3.15 и Docker с Compose. Выполняйте команды из `backend/`. Для первого запуска создайте окружение и файл настроек.

```bash
python3.15 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp -n .env.example .env
```

В `.env` задайте пароль PostgreSQL и отдельный секрет JWT. Для каждого значения можно выполнить `python -c "import secrets; print(secrets.token_hex(32))"`. В `DATABASE_URL` замените `REPLACE_WITH_PASSWORD` на пароль из `POSTGRES_PASSWORD`. При изменении имени пользователя или базы обновите и адрес подключения.

Для рейтингов YummyAnime укажите ключ в `YUMMYANIME_APPLICATION`. Это необязательная настройка. Если меняете ключ, перезапустите бэкенд.

```bash
docker compose up -d --wait
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Документация API доступна по адресу [127.0.0.1:8000/docs](http://127.0.0.1:8000/docs). Для работы с интерфейсом запустите [фронтенд](../frontend/README.md) в отдельном терминале.

## Проверка и остановка

```bash
docker compose ps
docker compose exec redis redis-cli ping
python -m unittest discover -s tests
```

Redis должен ответить `PONG`. Бэкенд сам запускает обработку очереди. После обновления кода примените новые миграции командой `alembic upgrade head`.

Остановите Uvicorn через Ctrl+C и выполните `docker compose stop`. PostgreSQL хранит данные в томе `mal_postgres_data`. Для резервной копии нужны и база, и каталог аватаров.
