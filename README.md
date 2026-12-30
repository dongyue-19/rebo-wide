# rebo Wide

**个人增强 Fork · 1.3.0 · Chrome Manifest V3**

基于 [lemonsstyle/rebo](https://github.com/lemonsstyle/rebo) 1.2 开发。感谢 lemonsstyle 提供多列信息流、媒体浏览和微博交互的开源实现。本项目独立维护，未经上游或微博官方发布或背书。

[下载扩展 ZIP](https://github.com/dongyue-19/rebo-wide/releases/download/v1.3.0/rebo-wide-1.3.0.zip) · [发布记录](CHANGELOG.md) · [技术说明](TECHNICAL_SUMMARY.md) · [English](README.en.md)

## 从信息流读到评论

在首页或关注分组中点击卡片即可打开详情。左边的图片或视频留在原位，右边从作者、正文、转发内容一路滚到操作栏、输入区、评论和回复。点击图片可打开灯箱，按方向键切换图片。按 Esc 先退出灯箱，再关闭详情，也可以点击遮罩关闭。

![浅色主题下，媒体固定在左侧，右侧连续显示正文与评论](img/reading.png)

| 功能 | 上游 1.2 | Wide 1.3.0 |
| --- | --- | --- |
| 详情位置与大小 | 跟随卡片位置和信息流密度 | 视口居中，宽高单独调节 |
| 图文与视频 | 正文和媒体在一侧，评论在另一侧 | 媒体独立显示，正文与评论默认共用一条滚动条 |
| 无媒体微博 | 正文与评论左右分栏 | 单栏连续阅读，转发内容紧跟正文 |
| 首页长文 | 部分纯文本路径会折叠换行 | 保留原文分段，可为没有分段的长文开启智能分段 |
| 设置 | 布局、列数、快捷操作和热搜边栏 | 保留原项，另加十项阅读设置 |

保留 2 至 4 列瀑布流、分组、热搜、转发、评论、表情、点赞、回复、原博评论切换和视频清晰度等功能。图片优先使用接口提供的高分辨率资源，完整显示，等比缩放。转发中的媒体也可使用左侧空间。

<details>
<summary>查看深色模式和阅读设置</summary>

![深色模式下的多图详情](img/reading-dark.png)

![原生设置面板](img/preferences.png)

</details>

截图均来自扩展在 Chrome 中渲染的虚构样本。示例用户、图片和评论由测试脚本生成。

## 安装与更新

1. 下载上方的 `rebo-wide-1.3.0.zip`，解压到长期保存的目录。解压后应直接看到 `manifest.json`。
2. 在 `chrome://extensions/` 停用原版 rebo、独立 Wide 及其他合并版，避免它们同时接管信息流。开启右上角的开发者模式。
3. 点击“加载已解压的扩展程序”，选择刚才包含清单的目录。刷新已打开的微博首页或关注分组页面。
4. 登录微博后使用。后续更新可将新包解压到同一目录，再在扩展管理页点击重新加载并刷新微博。保留路径有助于沿用本地配置。

本扩展有独立的扩展标识和存储空间，不会读取旧扩展的设置。无需运行合并脚本或安装任何辅助扩展。

## 阅读增强

从 Chrome 工具栏图标或微博页面左下角的设置按钮进入。拖动滑块可预览变化，数值框在确认或离开输入框后生效。“恢复默认设置”只重置下表中的阅读选项。

| 选项 | 默认值 | 范围或作用 |
| --- | --- | --- |
| 详情窗口宽度 | 73% | 50% 至 98% |
| 详情窗口高度 | 88% | 50% 至 98% |
| 图片区域比例 | 60% | 40% 至 75%，同样适用于视频 |
| 正文字号 | 16 px | 12 至 24 px |
| 正文行高 | 1.7 | 1.2 至 2.2 |
| 段落间距 | 12 px | 0 至 32 px |
| 正文评论统一滚动 | 开 | 关闭后正文和评论分开滚动 |
| 保留原始换行 | 开 | 详情与首页展开的长文保留换行和空行 |
| 智能分段 | 关 | 仅在长文缺少原始分段时，按中文句末标点增加视觉间距 |
| 图片自适应放大 | 开 | 关闭后小图不超过原始尺寸 |

窄窗口下优先保证文字可读。媒体与正文并排时为文字预留约 320 px，弹窗内宽低于 680 px 时切换为上下布局。浏览器视口宽度不超过 760 px 时使用 12 px 安全边距。无媒体时正文行宽限制为 920 px。

## 开发和验证

直接加载仓库根目录即可调试，扩展运行无需构建。推荐使用 Node.js 24、PowerShell 和支持 libvpx 的 FFmpeg。在仓库根目录执行以下命令。

```powershell
npm ci
npx playwright install chromium --no-shell
npm test
npm run test:browser
npm run package
```

安装包由白名单脚本生成到 `dist/`，不包含测试、开发依赖、浏览器配置或截图。[测试说明](tests/README.md)记录了覆盖范围、重跑方式及真实站点验证边界。

## 同步上游

`main` 是默认展示和发布分支，`develop` 用于开发，`Thanos` 保留上游历史。首次从个人 Fork 克隆后，执行一次 `git remote add upstream https://github.com/lemonsstyle/rebo.git`。当前上游默认分支为 `Thanos`，同步前可用 `git remote show upstream` 核对。

```powershell
git fetch upstream
git switch Thanos
git merge --ff-only upstream/Thanos
git push origin Thanos
git switch develop
git merge Thanos
npm test
npm run test:browser
git push origin develop
```

若合并遇到冲突，先处理冲突，检查详情创建、评论分页与文本解析，再执行测试。测试通过且准备发布时执行以下命令。

```powershell
git switch main
git merge --ff-only develop
git push origin main
git switch develop
```

## 隐私与许可

使用原有的 `storage`、`activeTab` 和两个微博域名权限。阅读偏好仅保存在 `chrome.storage.local`。页面桥接通过当前登录会话请求微博接口，媒体由对应资源服务提供。扩展不向开发者服务器上传正文、凭证或浏览记录。用户主动点击的评论、转发和点赞操作会发送给微博。详见[隐私说明](PRIVACY.md)。

本项目沿用 [MIT 许可证](LICENSE)，保留原作者声明 **Copyright (c) 2026 lemonsstyle**。
