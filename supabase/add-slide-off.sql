-- 为滑到底启用点赞；可重复执行。
insert into public.likeable_games (game_id)
values ('/games/slide-off/')
on conflict do nothing;
