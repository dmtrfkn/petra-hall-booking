# Петра · бронирование зала

Общая схема зала на 26 столов. Любой администратор может забронировать свободный стол, оставить комментарий и отменить активную бронь. Бронь действует до отмены.

## Локальный просмотр

Из каталога этого приложения:

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory docs
```

Откройте http://127.0.0.1:8765 и нажмите «Открыть демо». Демо доступно локально при пустой конфигурации и хранит брони в памяти вкладки.

## Общее хранилище

1. Создайте выделенный проект Supabase и выполните [миграцию](supabase/001_hall_booking.sql) в SQL Editor.
2. Создайте учётные записи администраторов в Authentication → Users. Отключите самостоятельную регистрацию в настройках Auth.
3. Для каждой созданной учётной записи выполните запрос ниже, подставив её email.
4. Заполните Project URL и **publishable key** в [docs/config.js](docs/config.js). Публикуемый ключ предназначен для браузера. Пароли, секретные ключи и данные броней хранятся вне репозитория.

```sql
insert into public.hall_admins (user_id)
select id from auth.users where lower(email) = lower('admin@example.com')
on conflict do nothing;
```

## GitHub Pages

Опубликуйте содержимое каталога приложения в отдельном репозитории. В Settings → Pages выберите Deploy from a branch, ветку `main` и папку `/docs`. После публикации войдите в двух браузерных профилях. Создайте бронь в первом, проверьте комментарий и отмените бронь во втором.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Ключи Supabase](https://supabase.com/docs/guides/getting-started/api-keys)
