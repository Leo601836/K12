# 0.4.0 独立云授权与国内启动修复交付

日期：2026-11-01，北京时间。结果：原使用者确认中国无VPN环境下高三页面正常显示；完整发行与累计补丁已重新上传并核验。

## 范围与原因

第一次诊断报告未读到P24，只有未携带许可的健康检查；不能据此认定有效许可被拒绝。第二次报告确认P24验签正确、未过期，但health和registered_code_and_release均返回HTML403，说明拦截发生在原Sites托管入口。其具体网关或地域规则未取得，不把机房标识LAX当作使用者有VPN的证据。

用户选择没有服务器、需要独立云托管方案，并明确选择Supabase的Yang LI组织。组织实际报价为0美元/月，按工具允许的免费项目流程创建独立gaokao-license-authority项目xvxhtgnmcndgyxnpajdx，新加坡区域。仅使用新项目，既有其他项目未修改。使用者从原电脑确认新健康地址直接返回JSON，随后正式授权及高三页面实测通过。

## 已实施与迁移

- 云端Edge Function：gaokao-license，部署版本1，函数ID82334697-d372-46b6-883e-dc0b709a6369。基址为https://xvxhtgnmcndgyxnpajdx.supabase.co/functions/v1/gaokao-license/ 。关闭平台默认JWT检查，使用已有的本项目许可和管理鉴权；没有取消P24/S24验签或登记核验。
- 将旧服务11条许可、4个设备绑定、15条防重放记录迁到专用Postgres。签发时间、截止时间、权限、吊销状态和绑定保留；数据快照在切换前再次比对一致。不复制明文许可令牌或学生学习数据。
- 所报旧P24在新客户端验签通过，云端接受原登记和发行摘要，诊断不占用设备名额。正式用户之后在自己的电脑成功绑定；原截止仍为北京时间2026-11-02 17:42:37，没有因迁移延期。
- 客户端支持受限函数基址和明确列出的原签发地址。兼容旧码时，不把其中的Sites服务访问凭据转发到Supabase。
- 原本机发码菜单路径和选项保留，默认改到新云服务；管理、签名和相关运行秘密在受限Vault。额外核心原始源码密钥没有复制到云端，也不在任何GitHub文件中。旧本机配置和脚本分别备份，便于明确回滚。
- 云数据库三张表位于私有模式，启用RLS并显式拒绝客户直连；RPC只允许服务器角色。匿名/普通登录用户均无RPC或Vault读取权限。Supabase安全检查无告警。
- 收件人更新后已通过授权，随后出现MODULE_NOT_FOUND指向Wrangler，属于新目录未安装依赖。指导npm.cmd ci后启动出现Ready；再保持终端运行访问/product/，使用者明确确认高三页面正常。新增Windows一键启动及授权前依赖预检，避免首次安装遗漏。
- 原产品和源码加密文件字节完全不变，保留109个运行文件、70份迁移、10个获准非核心文件、96个额外加密核心源码、产权说明、来源签名和授权指纹。业务源码、正式业务迁移编号0066/下一0067、教师优先政策及原学习数据库不变。

## 验证

- 新云端21项真实密码协议验收：固定24小时、P24/S24分权、正确解密、旧码兼容且不转发Sites凭据、拒绝超期签发、拒绝客户发码、拒绝核心权限、防重放、吊销和并发设备限制均通过。调试配置先用独立随机测试密钥完成验证，再切换正式受限Vault配置。
- 28项诊断回归通过，覆盖缺码与未携带许可401/403的区别、环境变量优先级、错误脱敏和原截止不延长。
- 正式新授权路径下16项完整平台自检和15项源码HTTP验证通过；源码核心路径拒绝，指纹与期限核验正确。短期验收许可均已吊销，所有私人测试码放在隔离目录，不混入日常发码目录。真实模型调用0。
- 新增依赖预检验证：缺少Wrangler时在在线授权和临时解密之前退出，并提供npm.cmd ci指引；没有写入配置、设备或临时运行文件。源码测试初次因测试夹具路径错误中止，修正后完整15项通过，未当作产品故障。
- 使用者从受影响电脑验证：新地址直接访问、正式P24获批、依赖安装后Ready，以及保持终端运行后高三页面正常显示。
- 45文件精确白名单和秘密排除通过；两份补丁ZIP内26个解压文件再次做秘密审计，无真实密钥。新增累计补丁16文件约36KB。签名、加密包与产权说明摘要保持一致。
- Git上传时发现远端30f1d68再次删除旧目录，按用户明确完整重传要求合并并恢复45个已审计文件，保留删除历史及原根README，没有强推。最终main提交8c09a339b62332eeb7bcf3640bf21d27fadcfbfc；下载远端归档45/45文件大小和SHA-256一致，仓库仍为私有。

## 当前边界

免费方案的暂停和额度政策需由所有者按需求管理，官方说明连续一周无活动可能暂停、最多两个活跃项目；本次报价0美元/月。[官方价格](https://supabase.com/pricing)

未进行完整24小时实时时长浸泡，采用固定签发期限协议、数据库约束、截止点回归和原短期到期验收；本轮没有真实模型收费调用或课程/教研/公网生产验收。完整本机运行仍存在逆向与保存副本可能，额外核心原始源码密钥不发放不等于编译逻辑绝对不可分析。许可到期由独立监督器控制，不依赖本机Wrangler的Cron自动触发。

## 文件与记录

GitHub完整45文件，相对0.3.0的更新/新增列表：

- AI-Education/.gitignore
- AI-Education/HANDOFF.md
- AI-Education/apps/web/authorization.json
- AI-Education/apps/web/package-lock.json
- AI-Education/apps/web/package.json
- AI-Education/apps/web/release-integrity.json
- AI-Education/apps/web/scripts/activate-license.mjs
- AI-Education/apps/web/scripts/diagnose-license.mjs
- AI-Education/apps/web/scripts/license-client.mjs
- AI-Education/apps/web/scripts/run-vinext.mjs
- AI-Education/apps/web/source-authorization.json
- AI-Education/apps/web/一键启动.cmd
- AI-Education/apps/web/诊断授权连接.cmd
- AI-Education/docs/IP_AND_RUNTIME.md
- AI-Education/docs/RUNNING.md
- AI-Education/docs/VALIDATION.md
- AI-Education/license-authority/README.md
- AI-Education/license-authority/database/client-denial.sql
- AI-Education/license-authority/database/schema.sql
- AI-Education/license-authority/database/vault-access.sql
- AI-Education/license-authority/edge/deno.json
- AI-Education/license-authority/edge/index.ts
- AI-Education/license-authority/edge/license-service.mjs
- AI-Education/license-authority/edge/store.mjs
- AI-Education/patches/README.md
- AI-Education/patches/license-cloud-migration-0.4.0.zip
- AI-Education/patches/license-startup-diagnostics-0.3.1.zip

本机更新README.md、HANDOFF.md、docs/OWNER_LICENSE_ISSUANCE.md、本报告和原owner-licenses.mjs及私人所有者配置；私人备份、配置和码不上传。配置、迁移、协议/源码/诊断记录、白名单和远端核验保存在work/supabase-license-authority-20261101/；root原业务源码与数据库未修改。
