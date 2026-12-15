# Zenodo 归档记录（v1.0.0 → v1.0.1）

当前最新版本为 **1.0.1**，对应仓库 main 分支 v7 文档提交（commit `3da4016`）之后的状态。

## 当前版本：1.0.1

| 项 | 值 |
|---|---|
| 记录页 | https://zenodo.org/records/25231432 |
| 版本 DOI | 10.5281/zenodo.25231432 |
| 概念 DOI（全版本） | 10.5281/zenodo.25216242 |
| 资源类型 | Software |
| 版本 | 1.0.1 |
| 发布日期 | 2026-12-15 |
| 访问状态 | Open（记录与文件均公开） |
| 许可 | MIT License |
| 版权声明字段 | Copyright (C) 2026 Kaito Ayano. Licensed under MIT. |
| 作者 | Ayano, Kaito — ORCID 0009-0009-1863-7978 |
| 归档文件 | LedgerLens-v1.0.1.zip（888.72 KB = 867.9 KiB，md5 5ca517e8c362909d808550f366536098） |
| 仓库 URL 字段 | https://github.com/Kaito-Ayano/LedgerLens |
| 编程语言 / 开发状态 | Python / Active |

归档文件来源：`https://github.com/Kaito-Ayano/LedgerLens/archive/refs/heads/main.zip`（main 分支快照），58 个条目，已核对不含 `.env`、`node_modules`、`.git`；含 `docs/千帆发布验收记录.md`、`docs/qianfan_sysprompt_only.txt`、`docs/qianfan_checklist.md` 与 `index.html`。

### 为什么发 1.0.1

1.0.0 归档包是在 v7 文档提交之前打包的，与仓库 HEAD 不是同一状态。另外 1.0.0 的元数据描述把模型写成了 `ERNIE-4.5-Turbo-32K`，而配置页实际是 `DeepSeek-V4.1-Flash-1017`（v2–v3 期间为 ERNIE，v6 起切换）。1.0.1 同时修正这两处：

- 文件：换成含 v7 文档的 main 快照；
- 描述：明确「第 7 版在线应用」「DeepSeek-V4.1-Flash-1017」「md + A4 版 pdf 双知识库（pdf 已开启版面分析）」「两个展示开关均开启」与原文可见实测结论；
- 标题：`LedgerLens v1.0.1 — 企业开支审核 AI 助理(23 条参数化条款知识库与 RAG 审核引擎)`；
- 版本字段：1.0.1（预览页核对显示 `| Version 1.0.1` 后才点 Publish）。

## 历史版本：1.0.0

| 项 | 值 |
|---|---|
| 记录页 | https://zenodo.org/records/25216243 |
| 版本 DOI | 10.5281/zenodo.25216243 |
| 资源类型 | Software |
| 版本 | 1.0.0 |
| 发布日期 | 2026-12-15 |
| 访问状态 | Open（记录与文件均公开） |
| 许可 | MIT License |
| 作者 | Ayano, Kaito — ORCID 0009-0009-1863-7978 |
| 归档文件 | LedgerLens-v1.0.0.zip（698.12 KB，md5 ad7d38648f49bb1d9b51e1fb55167ead） |
| 仓库 URL 字段 | https://github.com/Kaito-Ayano/LedgerLens |
| 编程语言 / 开发状态 | Python / Active |

归档文件来源：GitHub tag `v1.0.0` 的源码快照（`archive/refs/tags/v1.0.0.zip`），56 个条目，已核对不含 `.env`、`node_modules`、`.git` 与 `__pycache__`。

## 为什么走手动上传而不是 GitHub 自动归档

Zenodo 的 GitHub 集成在这台账号上只同步出了 `Kaito-Ayano/Arbiter`，`Kaito-Ayano/LedgerLens` 始终不出现在可按开关的仓库列表中。已排除的原因：

1. 仓库属性：`api.github.com/repos/Kaito-Ayano/LedgerLens` 返回 `private: false`、`fork: false`、`archived: false`、`license: MIT`，不符合任何被 Zenodo 过滤的条件；
2. OAuth 授权范围：GitHub「Settings → Applications → Zenodo」显示 `Access public repositories`，覆盖全部公开仓库，不是单仓库授权；
3. 同步动作：Zenodo 页面上点过两轮 `Sync now`（返回 "Repository sync started in the background"），分别等待约 70 秒与 60 秒后 F5，列表仍只有 Arbiter，页面时间戳显示 `updated 4 minutes ago`。

因此改用 Zenodo 的「New upload」手动上传，元数据与文件均在页面上填写并发布，DOI 立即注册。代价是后续 GitHub release 不会自动生成新版本 DOI；新版本一律在记录页点 `New version` 上传，1.0.1 即按此方式发布。

## 回填位置

- `CITATION.cff`：`doi: "10.5281/zenodo.25231432"`（1.0.1）
- `README.md`：标题下 DOI 徽章指向 1.0.1；「版权与引用 → 学术引用」写版本 DOI 与全版本 DOI
- `index.html`：页头信息行与页脚各加 DOI 与 Zenodo 归档链接
- `docs/千帆发布验收记录.md` 第 76 行保留 v3 发布描述原文（当时引用的是 1.0.0 的 DOI），属于历史记录，未回改

## 注意

已发布记录的文件不能再修改（Zenodo 的硬限制），元数据可随时编辑。归档 zip 内的 README / CITATION.cff 是打包时刻的版本，不含本次回填的新 DOI；DOI 的回填体现在 GitHub 仓库 main 分支与 Pages 站点上。

版本关系的正确用法：引用「这一版」用 10.5281/zenodo.25231432，引用「这个项目」用 10.5281/zenodo.25216242（始终解析到最新版本）。