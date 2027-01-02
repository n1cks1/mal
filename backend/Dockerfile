FROM python:3.15-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY alembic.ini .
COPY alembic/ alembic/
COPY app/ app/
# A deployment checkout can have umask 0077. Keep code root-owned but
# readable by the service; grant traversal on directories, not write access.
RUN chmod -R u=rwX,go=rX app alembic && chmod 0644 alembic.ini \
    && mkdir -p /app/media/avatars && chown -R nobody:nogroup /app/media
USER nobody

# Exercise runtime and migration discovery as the real service user, without a DB.
RUN test -r app/main.py && test -r alembic/env.py \
    && python -c 'import app.healthcheck' && alembic heads

CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
