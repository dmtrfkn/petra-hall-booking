# Петра · бронирование зала

Общая схема зала на 33 столов. Любой администратор может забронировать свободный стол, оставить комментарий и отменить активную бронь. Бронь действует до отмены.

## Локальный просмотр

Из каталога этого приложения:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory docs
```

Откройте http://127.0.0.1:8765 и нажмите «Открыть демо». Брони в демо живут в памяти вкладки.

## Общее хранилище

1. Создайте выделенный проект Supabase и выполните миграции из `supabase/` по порядку.
2. Заполните Project URL и **publishable key** в [docs/config.js](docs/config.js).
3. Создайте ключ доступа командой ниже. В Supabase → SQL Editor сохраните только его SHA-256 в `public.hall_link_access.token_hash`.
4. Передайте хостес ссылку вида `https://<ваш-сайт>/#key=<ключ>`. Ключ даёт право читать комментарии, бронировать и отменять. Для отзыва удалите его хеш из таблицы.

```sh
python3 -c 'import hashlib,secrets; key=secrets.token_urlsafe(32); print(key); print(hashlib.sha256(key.encode()).hexdigest())'
```

## GitHub Pages

Опубликуйте содержимое каталога приложения в отдельном репозитории. В Settings → Pages выберите Deploy from a branch, ветку `main` и папку `/docs`. После публикации откройте рабочую ссылку в двух браузерных профилях. Создайте бронь в первом, проверьте комментарий и отмените бронь во втором.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Ключи Supabase](https://supabase.com/docs/guides/getting-started/api-keys)
