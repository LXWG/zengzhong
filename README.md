# 增肌营养知识库 PWA

这是一个可直接部署到公网的静态知识库应用。

## 项目结构

- `content/notes.md`：课程汇总 Markdown
- `assets/*.png`：食谱与参考图
- `index.html + app.js + styles.css`：前端页面与逻辑
- `sw.js + manifest.webmanifest`：离线缓存与 PWA

## 功能

- 30 课时目录浏览
- 全文关键词搜索（标题、正文、关键词速记）
- 课时详情阅读（本课在讲什么、核心内容、关键词速记）
- 食谱模板图片快捷入口
- 离线缓存（首次打开后，常用内容可离线访问）

## 本地启动

```powershell
cd "D:\卓叔增重\2.卓叔增重 增肌营养+食谱模板（30节完结）"
npx --yes serve -l 5173 .
```

- 本机访问：`http://127.0.0.1:5173/nutrition-kb-app/`
- 同一局域网访问：`http://你的局域网IP:5173/nutrition-kb-app/`

## GitHub + Cloudflare Pages 公网发布

### 1) 初始化 Git 仓库并推送

```powershell
cd "D:\卓叔增重\2.卓叔增重 增肌营养+食谱模板（30节完结）\nutrition-kb-app"
git init
git branch -M main
git add .
git commit -m "init nutrition knowledge base pwa"
git remote add origin <你的GitHub仓库地址>
git push -u origin main
```

### 2) Cloudflare Pages 绑定仓库

- 登录 Cloudflare Dashboard
- `Workers & Pages` -> `Create` -> `Pages` -> `Connect to Git`
- 选择这个 GitHub 仓库
- 构建参数：
  - Framework preset: `None`
  - Build command: 留空
  - Build output directory: `.`
  - Root directory: 留空（因为仓库根就是站点）
- 完成后得到：`https://<project-name>.pages.dev`

### 3) 后续更新

```powershell
git add .
git commit -m "update content"
git push
```

每次 `push` 后 Cloudflare Pages 会自动重新部署。
