# 素材库 · 视频素材预览平台

YouTube 风格的视频素材预览平台：上传本地视频、在线实时播放、按分类管理，侧边栏实时显示各分类和视频数量。

## 功能
- 顶部搜索 / 上传，左侧分类侧边栏（可折叠为迷你栏，移动端为抽屉）
- 分类：新建 / 重命名 / 删除，侧边栏与顶部标签实时显示数量，点击切换分类总览
- 上传：多文件、拖拽到页面任意位置、上传进度、自动截取封面与时长/分辨率
- 卡片悬停自动静音预览；播放页带"同分类/全部"推荐列表、自动播放下一个
- 编辑标题/描述/分类、复制分享链接、下载、删除；排序；深浅色主题
- 云端模式：Supabase Storage + Postgres + Realtime，所有访客看到相同内容并实时同步

## 本地开发
```bash
npm install
npm run dev
```
未配置环境变量时为「本地模式」（数据存在浏览器 IndexedDB，仅本机可见）。

## 云端配置（Supabase）
1. 在 https://supabase.com 新建项目（免费版即可）
2. 控制台 → SQL Editor，粘贴运行 `supabase.sql`
3. 控制台 → Project Settings → API，复制 `Project URL` 和 `anon public`（或 publishable）key
4. 新建 `.env.local`：
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=xxxx
   VITE_MAX_UPLOAD_MB=50
   ```
> 免费版 Storage 单文件上限为 50MB（Storage → Settings 可调整；付费版可更大）。

## 部署到 Vercel
```bash
npx vercel --prod
```
并在 Vercel 项目 Settings → Environment Variables 中添加上面三个变量后重新部署。
