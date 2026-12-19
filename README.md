# 新概念听读

一个纯静态的响应式 H5：通过顶部册别下拉选择 1–4 册，在章节列表点入具体课程后进入播放页，播放配套音频并逐句滚动显示中英字幕。移动端使用底部固定播控栏，像播客一样可以继续播放、返回章节或切换下一课。支持英音/美音切换、字幕模式切换、单句循环、倍速、课次收藏、音频加载/失败状态和音频源切换。

## 本地预览

```bash
cd nce-h5
python3 -m http.server 4173
```

访问 `http://127.0.0.1:4173`。

## 部署

本项目已配置 GitHub Actions 工作流，推送到 `main` 会自动部署到 GitHub Pages。

也可以把整个 `nce-h5` 目录部署到任意静态托管。默认音频和字幕直接从公开资源仓库 `https://github.com/wychl/nce` 读取，无需先下载 1 GB 资源。

资源来自 [wychl/nce](https://github.com/wychl/nce)，仅供个人学习使用，音频版权归原出版方所有。上线前请自行确认资源使用方式符合当地法律与平台要求。

## 本地资源托管

如果希望站点完全自托管：

```bash
cd nce-h5
node scripts/sync-resources.mjs
```

脚本会下载 559 组字幕和 MP3，约 1.08 GB，保存到 `assets/`。然后在播放器音频源中选择 `本地 /assets`。可用 `NCE_CONCURRENCY` 调整并发，默认 6。

## 更新课程目录

`data/catalog.json` 由资源仓库的 `data.json` 生成。若上游课程增删，可重新生成目录；应用代码不依赖具体课程数量。
