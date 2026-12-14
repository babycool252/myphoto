# ATELIER 图片库

访客免登录，按风格、场景或关键词浏览。管理员用邮箱和密码登录，上传多张图片、编辑信息、调整排序和展示状态。旧图由 Pages 托管，新图保存在 Supabase Storage。线上清单以数据库为准。

## 本地只读预览

使用 Node.js 24、npm、unzip 和 Python 3。在仓库根目录运行以下命令。构建会重新生成 _site，请勿把手工文件放在该目录。

```sh
npm ci
npm test
npm run build -- --static
python3 -m http.server 8000 --bind 127.0.0.1 --directory _site
```

访问本机 8000 端口，检查 979 张旧图、分类、搜索和大图。此模式只读 gallery.json，不显示管理入口。每次改动源码后重新构建。

## 首次启用 Supabase

1. 创建专用 Supabase 项目，记录项目 URL（标准 https://项目引用.supabase.co，无末尾斜杠）及 Publishable key。也支持同一项目的旧版 anon JWT。
2. 在 SQL Editor 一次性执行 [迁移](supabase/migrations/20261204000000_gallery.sql)。它会创建 photos、gallery_admins、权限策略和公共 gallery-images 存储桶。若复用项目，先审查已有 Storage 策略，其他宽松策略可能额外授权。
3. 在 Authentication 启用邮箱密码登录、关闭公开注册。在 Users 中创建已确认的管理员账号，复制用户 UUID。在 SQL Editor 执行以下语句，替换占位文字。

```sql
insert into public.gallery_admins(user_id) values ('用户 UUID') on conflict do nothing;
```

撤权时删除对应的 gallery_admins 行。普通登录用户没有写入权限。

## 导入旧图

在可信终端设置 SUPABASE_URL。先运行校验，再通过安全的环境变量注入服务端密钥。以下示例使用 Bash 隐藏输入。服务端密钥能绕过 RLS，切勿放进网页、仓库、Actions 变量或聊天中。

```bash
npm run import -- --dry-run
read -rp 'Project URL: ' SUPABASE_URL
export SUPABASE_URL
read -rsp 'Service role key: ' SUPABASE_SERVICE_ROLE_KEY
export SUPABASE_SERVICE_ROLE_KEY
npm run import
unset SUPABASE_SERVICE_ROLE_KEY
```

每批 100 条，按 legacy_url 忽略重复项。中断后可重跑，已有编辑和隐藏状态保留。用 SQL 检查初始导入结果，应为 979 条。

```sql
select count(*) from public.photos where legacy_url is not null;
```

## 发布和验收

1. 在 GitHub 仓库 Settings → Secrets and variables → Actions → Variables 添加 SUPABASE_URL 和 SUPABASE_PUBLISHABLE_KEY。两项都会写进网页，必须使用公开客户端密钥。
2. 可先在本地导出同名变量并运行 npm run build，再用上面的 Python 命令预览。配置缺失或格式不合法会中止正式构建。静态模式仅供本地预览。
3. Settings → Pages 选择 GitHub Actions。配置和导入完成后将功能分支合并到 main。只有推送到 main 才会运行安装、测试、构建、发布。
4. 用无痕窗口确认访客能看已发布作品。在另一窗口登录管理图库，批量上传 JPEG、PNG 或 WebP。浏览器生成最长边 2048 和 480 像素的 WebP，每个对象最多 4 MiB。检查草稿不会出现在访客列表。
5. 选择作品，修改标题、分类、逗号分隔的标签和排序值（升序），切换为发布并保存。刷新访客窗口确认可检索。再隐藏、刷新并确认消失。退出后确认需要重新登录。管理会话仅驻留当前页面内存。

**隐私限制**　隐藏仅影响列表。公共桶和 Pages 中的图片仍能通过直链读取，草稿也不能存放敏感内容。上传中断可能留下未关联的对象，需在 Storage 控制台核对 photos.storage_key 和同目录的缩略图后清理。
