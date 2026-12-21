-- ============================================================
-- BINspace 视频 & 图片素材预览平台 · Supabase 初始化 / 升级脚本
-- 在 Supabase 控制台 → SQL Editor 中粘贴运行即可（可重复执行）
-- ============================================================

-- 1) 分类表（区分视频类 video 与图片类 image）
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'video',
  created_at timestamptz not null default now()
);
alter table public.categories add column if not exists kind text not null default 'video';
alter table public.categories drop constraint if exists categories_name_key;
create unique index if not exists categories_kind_name_uidx on public.categories(kind, name);

-- 2) 素材表（保留表名 videos 以兼容已有数据，通过 media_type 区分 video / image）
create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  category_id uuid references public.categories(id) on delete set null,
  media_type text not null default 'video',
  tags text[] not null default '{}',
  video_path text not null,
  thumb_path text,
  duration real default 0,
  width int,
  height int,
  size bigint default 0,
  views int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.videos add column if not exists media_type text not null default 'video';
alter table public.videos add column if not exists tags text[] not null default '{}';
create index if not exists videos_category_idx on public.videos(category_id);
create index if not exists videos_media_type_idx on public.videos(media_type);
create index if not exists videos_tags_gin_idx on public.videos using gin (tags);

-- 3) 行级安全 + 表权限：公开平台，任何访客可读写
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.categories to anon, authenticated;
grant select, insert, update, delete on public.videos to anon, authenticated;

alter table public.categories enable row level security;
alter table public.videos enable row level security;

drop policy if exists "public all categories" on public.categories;
create policy "public all categories" on public.categories for all to anon, authenticated using (true) with check (true);

drop policy if exists "public all videos" on public.videos;
create policy "public all videos" on public.videos for all to anon, authenticated using (true) with check (true);

-- 4) 浏览/播放量 +1
create or replace function public.increment_views(vid uuid)
returns void language sql security definer set search_path = public as $$
  update public.videos set views = views + 1 where id = vid;
$$;
grant execute on function public.increment_views(uuid) to anon, authenticated;

-- 5) 开启实时推送
do $$ begin
  alter publication supabase_realtime add table public.videos;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.categories;
exception when duplicate_object then null; end $$;

-- 6) 存储桶：公开读取（支持视频与图片上传）
insert into storage.buckets (id, name, public)
values ('videos', 'videos', true)
on conflict (id) do update set public = true;

drop policy if exists "videos public read" on storage.objects;
create policy "videos public read" on storage.objects for select to anon, authenticated using (bucket_id = 'videos');
drop policy if exists "videos public upload" on storage.objects;
create policy "videos public upload" on storage.objects for insert to anon, authenticated with check (bucket_id = 'videos');
drop policy if exists "videos public delete" on storage.objects;
create policy "videos public delete" on storage.objects for delete to anon, authenticated using (bucket_id = 'videos');

-- 7) 预置分类（视频类 + 图片类）
insert into public.categories (name, kind) values
  ('风景', 'video'),
  ('城市', 'video'),
  ('人物', 'video'),
  ('自然', 'video'),
  ('科技', 'video'),
  ('动画', 'video'),
  ('摄影', 'image'),
  ('设计', 'image'),
  ('壁纸', 'image'),
  ('插画', 'image'),
  ('素材', 'image')
on conflict (kind, name) do nothing;
