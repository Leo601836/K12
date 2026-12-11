# 最后阶段：真实生产环境验收器

更新时间：2026-08-28

## 当前结论

本机 10 万合成用户验证和真实 Cloudflare 生产验收已经分开。真实环境验收器已可执行，但它只属于最终公网阶段，不是当前内容建设的下一步。当前机器没有 Cloudflare 凭据、真实 D1/R2 配置或 OIDC 配置，且产品运行时仍是匿名 Demo 身份，因此会明确返回 `blocked`。

这不是程序错误，也不能通过把本机报告改名为生产报告来消除。

## 执行阶段与前置顺序

只有以下前置项全部有可追溯的通过证据，才进入本文的外部环境预检、负载和人工生产验收：

1. 拟公开年级、赛道、学科、地区和专项的自营内容已经补齐；第三方内容范围也已经冻结。
2. 教师/教研审核、题目与方法权利审核、地区卷型与评分资料审核均已完成；未批准范围保持未开放。
3. 所有拟公开 OCR/LLM 路径已经在本地或隔离环境用当前真实 provider/model/key 完成成功、限流、超时、无效输出与失败恢复验收，不存在仍生效的 Provider NO-GO。
4. 学生三赛道、教师、学校和教育服务平台在非公网受控环境完成各自闭环及用户审核。

满足上述条件后，才配置真实 Cloudflare D1/R2、OIDC、监控和备份，并用 100,000 个不同合成主体执行外部容量验收。不得采集 100,000 名真人作为压测材料，也不得在此之前创建面向用户的公网入口。

## 只读预检

配置以下服务器环境变量：

- `CLOUDFLARE_API_TOKEN`：最小只读权限 token；
- `CLOUDFLARE_ACCOUNT_ID`；
- `ZHIJING_PRODUCTION_D1_DATABASE_ID`；
- `ZHIJING_PRODUCTION_R2_BUCKET`；
- `ZHIJING_PRODUCTION_BASE_URL`；
- `ZHIJING_PRODUCTION_OIDC_ISSUER`；
- `ZHIJING_PRODUCTION_OIDC_AUDIENCE`；
- `ZHIJING_EXTERNAL_ACCEPTANCE_MANIFEST`：真实隔离验收环境的证据清单路径。

运行：

```powershell
cd apps/web
npm.cmd run production:verify:external
```

验收器只执行 Cloudflare/OIDC/部署健康 GET，以及一条通过 D1 Query API 提交的只读 `SELECT`。它不会部署、建库、建桶、写入、删除或执行线上压测。

输出为 `reports/production-readiness/external-environment-preflight.json`。缺少任一凭据、远端检查失败、OIDC 未接入、代码摘要不一致、证据清单缺失或人工批准缺失时，命令以非零状态退出。诊断时可加 `--allow-blocked` 保留报告但仍不会把状态改成通过。

## 真实验收清单

模板为 `reports/production-readiness/external-acceptance-manifest.example.json`。正式清单必须绑定当前迁移、Schema、本机 10 万验证器和外部验收器摘要，并包含：

- 内容、教师/教研、资料/权利和真实 Provider 前置门禁的具名批准摘要；
- 外部 OIDC 身份与租户隔离；
- 真实环境 10 万不同合成主体负载证据；
- 多用户数据隔离；
- 用户删除与备份删除传播；
- 未成年人同意、隐私和数据保存审核；
- 监控、SLO、告警与恢复；
- 成本和配额；
- 具名人工验收决定。

模板本身、空字段或人工编辑的 `passed=true` 不是证据。必须先完成上述前置门禁、真实隔离环境执行和相应负责人审核。
