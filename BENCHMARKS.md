# 实测数据看板（Delivery Benchmarks）

用于持续追踪 `ui-sandbox-to-pr` 在真实需求交付中的提效与质量表现。原始明细记录保存在 [benchmarks/delivery-log.tsv](./benchmarks/delivery-log.tsv)，每次需求合入 PR 后按规范追加一行即可。

---

## 核心追踪指标

| 指标 | 字段名 | 记录口径 |
| :--- | :--- | :--- |
| **人工返工轮次** | `rework_rounds` | 从落主仓首版交付到用户确认可提 PR 之间的人肉来回修改轮次 |
| **雷达提前预警** | `radar_hits` | `sync-radar.mjs` 开工前提前发现的关联仓落后/公共页提交或冲突 PR 数量 |
| **机检拦截缺陷** | `runtime_qa_catches` | `audit-runtime.mjs` 自动抓出的视口溢出、省略号截断、重叠或断图问题数 |
| **独立盲审定级** | `blind_review_p0_p1` | Default-FAIL 独立上下文盲审交卷前清零后的剩余阻塞缺陷（目标 `0 P0 / 0 P1`） |
| **开关单测矩阵** | `flag_matrix_cases` | 不进控制台、由表驱动单测/Schema 覆盖的后端开关与边界兜底组合数 |
| **PR 最终结果** | `pr_outcome` | `merged-clean`（一次过审直合）/ `merged-minor`（微调后合入）/ `reworked` |

---

## 汇总指标看板

<!-- BENCHMARK_SUMMARY_START -->
| Aggregate Metric | Value |
| --- | --- |
| Recorded Cases | 1 |
| Avg Rework Rounds | 2.00 |
| Total Radar Drift Hits | 3 |
| Total Runtime QA Catches | 3 |
| Total Flag-Matrix Cases | 12 |
| 0 P0 / 0 P1 Blind Review Rate | 1/1 |
| Merged PR Outcomes | 1/1 |
<!-- BENCHMARK_SUMMARY_END -->

---

## 实测记录汇总

<!-- BENCHMARK_TABLE_START -->
| Case | Date | Scenario | Track | Rework | Radar | QA Catches | Blind Review | Flags | Outcome |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| case-001 | 2026-12-09 | 多人互动总结页与拍照收尾改版（脱敏示例） | Track A -> B | 2 | 3 | 3 | 0 P0 / 0 P1 | 12 | merged-clean |
<!-- BENCHMARK_TABLE_END -->

---

## 记录规范与脱敏清单

使用 CLI 自动追加并刷新看板（内置脱敏拦截）：

```bash
node scripts/log-benchmark.mjs --add \
  --scenario "脱敏交互场景描述" \
  --track "Track A -> B" \
  --rework-rounds 1 --radar-hits 2 --runtime-catches 3 \
  --flag-matrix 8 --pr-outcome merged-clean
```

由于本仓库公开可见，追加记录前必须确认以下信息**全部已脱敏**：

- 不写入公司名、产品内部代号、真实 Git 仓库名或内部分支名；
- 不写入同事真实姓名、GitHub ID、个人邮箱或本机路径；
- 不写入内网测试地址、真实接口域名或未公开的商业/运营数据；
- 场景描述统一抽象为通用产品交互语义（如「多人互动总结页」「拍照收尾弹窗」「多角色权限门禁」）。
