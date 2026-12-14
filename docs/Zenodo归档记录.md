# Zenodo 归档记录（v1.0.0）

## 归档结果

| 项 | 值 |
|---|---|
| 记录页 | https://zenodo.org/records/25216243 |
| 版本 DOI | 10.5281/zenodo.25216243 |
| 概念 DOI（全版本） | 10.5281/zenodo.25216242 |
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

因此改用 Zenodo 的「New upload」手动上传，元数据与文件均在页面上填写并发布，DOI 立即注册。代价是后续 GitHub release 不会自动生成新版本 DOI；如需 1.0.1 等新版本，在记录页点 `New version` 上传即可。

## 回填位置

- `CITATION.cff`：新增 `doi: "10.5281/zenodo.25216243"`
- `README.md`：标题下加 DOI 徽章；「版权与引用 → 学术引用」写明版本 DOI 与全版本 DOI
- `index.html`：页头信息行与页脚各加 DOI 与 Zenodo 归档链接

## 注意

已发布记录的文件不能再修改（Zenodo 的硬限制），元数据可随时编辑。归档 zip 内的 README / CITATION.cff 是加 DOI 之前的版本，不含本 DOI；DOI 的回填体现在 GitHub 仓库 main 分支与 Pages 站点上。