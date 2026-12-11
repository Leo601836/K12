# 所有者本机发码与管理

当前版本0.5.0，当前方案：P24产品使用码、S24非核心代码查看码，两者互不替代；不限设备数量，从生成登记成功时起固定24小时。取消跨仓库链接，不新建密钥仓库。

## 0.4.0 云授权迁移后

原有生成24小时许可码.cmd和owner-licenses.mjs位置不变，默认登记到独立云授权服务。请关闭旧发码窗口并重新打开菜单。新基址：

https://xvxhtgnmcndgyxnpajdx.supabase.co/functions/v1/gaokao-license/

既有P24/S24在0.4.0客户端兼容原签名、编号与截止时间，不因迁移续期。新版发行和累计补丁在原GitHub的AI-Education目录；原使用者已确认国内无VPN可通过授权并显示高三页面。

旧服务配置备份在private-keys/authority-owner.before-supabase-20261101.json，额外核心源码密钥仍只在本机，不放入云授权。不要把私人备份、许可码、管理或签名密钥上传GitHub。

## 日常发码

在PowerShell运行：

```powershell
node "D:\PhD\AI教育\work\dual-license-release-20261031\owner-licenses.mjs"
```

按菜单选择产品或代码查看，填写方便你识别收件人/用途的标记。工具在本机生成随机码并联系你的独立云授权服务登记；登记成功才写出有效许可码，并显示北京时间起止时间。登记需要网络。

生成的单行许可码与不含秘密的签发记录保存在 `D:\PhD\AI教育\work\dual-license-release-20261031\private-codes\`。把对应 `.license-code.txt` 的完整内容私下发给指定使用者，不要上传GitHub。P24和S24需要分别生成，24小时后必须生成新码；重新输入旧码不能延期。

也可使用命令：

```powershell
node "D:\PhD\AI教育\work\dual-license-release-20261031\owner-licenses.mjs" --issue product --label "收件人或用途"
node "D:\PhD\AI教育\work\dual-license-release-20261031\owner-licenses.mjs" --issue source --label "收件人或用途"
node "D:\PhD\AI教育\work\dual-license-release-20261031\owner-licenses.mjs" --list
```

## 吊销与历史记录清理

使用签发记录中的许可编号，不是实际许可码：

```powershell
node "D:\PhD\AI教育\work\dual-license-release-20261031\owner-licenses.mjs" --revoke "许可编号"
node "D:\PhD\AI教育\work\dual-license-release-20261031\owner-licenses.mjs" --reset-devices "许可编号"
```

吊销阻止后续激活与周期校验。已在离线运行的正常客户端至多持续到当前原定截止点；现已取消设备绑定，无需重置；旧命令仅清除历史设备记录，不会延期。

## 来源核验和辅助追溯

运行 `owner-trace.mjs` 可验证发行来源签名；附上页面元数据或获准源码注释中的32字符授权指纹，可匹配本机签发记录：

```powershell
node "D:\PhD\AI教育\work\dual-license-release-20261031\owner-trace.mjs" "授权指纹"
```

标记用于来源与授权记录核验，不是无法删除的防复制机制，也不替代权利归属约定。

## 必须独立保管的私人材料

`private-keys\authority-owner.json` 含管理、签名、产品和源码相关秘密，`private-keys\core-source-owner.key` 是额外核心原始源码密钥；二者及所有许可码都不得上传GitHub或发给普通使用者。核心密钥不登记到授权服务可发放的两组映射。

GitHub私有仓库的下载权限、P24产品使用权限和S24源码查看权限分别管理。不要把GitHub账户密码或管理凭据交给下载者。原有课程教研、模型及生产验收边界不因发码而解除。

## 2026-11-01 启动403排查

下载包0.3.1增加apps/web/诊断授权连接.cmd。让收件人在其电脑运行并交回license-diagnostic.json，不要要求其发送完整P24、API密钥或设备私钥。保存许可仅证明本地验签，启动仍需在线授权；入口403、许可过期和旧版设备限制提示应按具体诊断区别处理。中国无VPN直连尚待受影响电脑复测，不能用本轮日本NRT出口成功代替。详见[排查报告](../reports/license-startup-403-2026-11-01.md)。

## 下载者运行提示

新下载目录先安装Node.js 22.13或更高版本，再在apps/web运行npm.cmd ci和npm.cmd start，或双击一键启动.cmd。升级合并原目录并保留.env.local和.wrangler；不要把新解压目录误当作已继承私人配置。启动窗口需要保持打开。看到产品许可截止后再报缺少Wrangler，表示在线授权已通过，应安装依赖，无需重新发码。

独立云项目创建时实际报价0美元/月；免费方案连续一周无活动可能暂停，需按实际使用量和可用性需求管理。[官方价格](https://supabase.com/pricing)

## 0.5.0 当前规则

P24/S24均可在不限数量的电脑、不同使用者及不同目录使用；共用签发时起的原24小时期限。客户端不再持久保存设备身份，云端不按设备配额拒绝。原码未过期无需重发。生成菜单与private-codes保存位置保持不变。

完整产品与累计补丁已重新上传，提交1200b93；下载回读47文件哈希全部一致。桌面指定目录已恢复原P24并启动，高三页面HTTP200。
