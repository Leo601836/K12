# 不限设备及启动窗口修复

范围：排查桌面下载目录输入P24后闪退，取消设备限制，重新上传完整产品与补丁。

定位：旧云端单设备策略返回device_limit；本地激活验签成功不代表云端接受。取消服务端绑定配额，迁移max_devices为0；客户端使用临时请求签名，无硬件或目录绑定。P24/S24分权、在线核验、原签发固定24小时、吊销、防重放保持。

启动：cmd /k保留程序退出后的窗口，启动错误脱敏显示。用户指定桌面目录原P24已恢复，健康接口和高三页面HTTP200，测试进程已停止。

验证：22项真实云端协议检查通过；现有P24和S24各由两个全新身份成功请求，原期限不变且不写设备身份文件。窗口检查覆盖0、1、-1退出码和额外回车。真实模型调用禁用，本轮未验证付费模型。原加密包及产权文件哈希未变。

发布：0.5.0完整47文件、累计补丁均重新上传至Xaaa06/GRP202626的AI-Education目录，提交1200b93ed76e4fc2d279fb7ed22bb1e03cf349b8；保留用户删除目录的提交历史，仓库根README未改。远端归档47文件逐一回读哈希通过，所有发布文件及补丁展开内容秘密扫描0命中。

文件：发布目录HANDOFF、docs/RUNNING、IP_AND_RUNTIME、VALIDATION、patches/README、package与锁文件、启动CMD、license-client、run-vinext、diagnose-license、云端license-service、新unlimited-devices.sql及累计补丁；本机owner-licenses发码菜单、docs/OWNER_LICENSE_ISSUANCE、README与HANDOFF同步更新。详细清单见work/oneclick-startup-fix-20261101/UPLOAD_MANIFEST.json。

缺口：不同电脑仍需满足Node、依赖、云网络及模型配置条件；完整本机运行存在逆向可能。临时排查许可清理的吊销操作被自动审批拒绝（要求具体编号授权），未绕过，留待原定期限自然过期，不影响本轮产品修复和上传。原用户产品/源码许可未吊销、未延期。
