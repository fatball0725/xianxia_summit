# 怎么把它变成手机上能玩的网站

这个文件夹本身就是**完整的静态站点**：没有任何构建步骤、没有依赖、没有后端。上线 = 把这几个文件放到能公网访问的地方。

- `index.html` `style.css` `pix.js` `engine.js` `avatar.js` `ui.js` `data.js` `sw.js` `manifest.json` `icons/`
- 其余（`content/`、`tools/`、`media/`、`README.md`、`DEPLOY.md`）是内容源、工具与文档，传上去也无所谓，不想要可以不传。

> 上线前建议先跑一遍 `python tools/check_pwa.py`：它会核对离线清单里的文件是否都存在、页面加载的每个模块是否都进了缓存、manifest 图标是否到位、以及公共像素库 `pix.js` 的方法是否被调用方全部覆盖（跨模块漏配是这里最容易出事的地方）。

> 已经做好了 PWA：**HTTPS 上线后**手机可以「添加到主屏幕」，图标是代码画的像素法阵，加完像原生 App 一样全屏打开，而且**离线也能玩**（Service Worker 会缓存整套文件）。
> 局域网 `http://` 与双击 `file://` 下没有 Service Worker（浏览器不允许），但游戏照常能玩。

---

## 方式 A：GitHub Pages（推荐，和参考站一样的做法）

已经把工作流放好了：`.github/workflows/pages.yml`。你只需要：

1. 在 GitHub 新建一个仓库，比如 `xiuxian-summon`（公开或私有都行）。
2. 在这个文件夹里初始化并推送：

```bash
cd xiuxian-summon
git init -b main
git add -A
git commit -m "亿万种仙途：首次提交"
git remote add origin https://github.com/<你的用户名>/xiuxian-summon.git
git push -u origin main
```

   （没装 git 也可以用 GitHub 网页版「Add file → Upload files」把整个文件夹拖进去。）
3. 打开仓库 **Settings → Pages**，把 **Source** 选成 **GitHub Actions**。
4. 等 Actions 跑完（约 1 分钟），页面会出现在：

```
https://<你的用户名>.github.io/<仓库名>/
```

   比如仓库叫 `xiuxian-summon`，网址就是 `https://<用户名>.github.io/xiuxian-summon/`。

**想放在根域名下**（像参考站那样的 `https://<用户名>.github.io/`）：把仓库名直接叫 `<你的用户名>.github.io` 即可，网址就是 `https://<你的用户名>.github.io/`。

不想用工作流也可以：**Settings → Pages → Source 选 "Deploy from a branch" → main / (root)**，效果一样（这个仓库的所有路径都是相对路径，放在子目录下也不会坏）。

### 手机上加到主屏幕

- **Android Chrome**：打开网址 → 右上角 ⋮ → 「添加到主屏幕」/「安装应用」。
- **iOS Safari**：打开网址 → 分享按钮 → 「添加到主屏幕」。
- 加完之后图标就是那个像素法阵，点开全屏无浏览器边框；断网也能继续抽卡（存档仍在本地）。

---

## 方式 B：拖拽上传（最快，不需要 git）

这些平台都免费、默认给 HTTPS、也支持自定义域名：

| 平台 | 操作 |
|---|---|
| **Netlify Drop** | 打开 <https://app.netlify.com/drop>，把整个 `xiuxian-summon` 文件夹拖进去，几秒后就拿到网址 |
| **Cloudflare Pages** | 控制台 → Workers & Pages → Create → Pages → **Upload assets**，把文件夹拖进去 |
| **Vercel** | <https://vercel.com/new> → 拖拽上传（或连 GitHub 仓库） |

拖拽时记得**拖文件夹本身**（要保证 `index.html` 在根目录，而不是套了一层文件夹）。

---

## 方式 C：局域网（现在就能用手机玩，无需任何账号）

已经在你电脑上起好了本地服务：

```
http://172.16.192.3:8000/
```

手机上连**同一个 WiFi**，直接在浏览器里打开这个地址即可。（这个地址是你电脑在局域网里的 IP，换网络会变，可用 `ipconfig` 重新查。）

- 打不开通常是 **Windows 防火墙**拦了入站连接，用管理员身份的 PowerShell 执行一次即可放行：

```powershell
netsh advfirewall firewall add rule name="亿万种仙途 本地服务" dir=in action=allow protocol=TCP localport=8000
```

- 电脑关机或断网就打不开，所以只适合自己试玩与给同一个 WiFi 的朋友玩。
- 局域网是 `http://` 不是安全上下文，所以**不能加主屏幕、无法离线**；要这些能力就走方式 A 或 B。

停止本地服务：结束那个后台任务即可（命令行按 `Ctrl+C`，或关掉对应的终端窗口）。

---

## 上线之后还要注意的几件事

1. **存档在每台设备各自的浏览器里**。手机上抽的和电脑上抽的不会自动同步——想搬就用页面底部的「导出存档 / 导入存档」。
2. **改了词库怎么让线上更新**：改 `content/*.json` → 跑 `python tools/build_data.py` → 提交推送。Service Worker 的策略是「资源先给缓存、同时后台更新」，所以**第二次打开**就是新内容；想立即生效，把 `sw.js` 里的 `CACHE = "xiuxian-v1"` 改成 `v2` 再提交。
3. **自定义域名 / HTTPS**：Netlify、Cloudflare Pages、Vercel 都能一键绑定域名并自动签证书；GitHub Pages 支持在 Pages 设置里填 Custom domain。
4. 这是一个纯静态站，没有服务器代码，也不会产生任何费用或数据收集行为；页面不联网取任何外部资源。
