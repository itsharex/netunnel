# Netunnel 部署

服务器基础环境已准备好。日常发布使用本目录中的 Node SSH 脚本，不需要手工上传文件。

## 凭证

部署密码和私钥不写入仓库。执行前设置以下任一凭证：

```bash
export NETUNNEL_SSH_PASSWORD='服务器密码'
```

或：

```bash
export NETUNNEL_SSH_PRIVATE_KEY='/path/to/private-key'
```

服务器默认值在 `deploy.config.mjs` 中：

- Host：`101.43.49.100`
- Port：`22`
- User：`root`

也可以通过 `NETUNNEL_SSH_HOST`、`NETUNNEL_SSH_PORT`、`NETUNNEL_SSH_USER` 覆盖。

## 发布命令

```bash
pnpm run deploy:server -- --target docs-site
pnpm run deploy:server -- --target backend
pnpm run deploy:server -- --target all
```

`docs-site` 会在本地构建 VuePress，再上传单个归档并保留最近 3 个目录备份。

`backend` 会上传源码，在服务器 `/tmp` 使用临时 Go 工具链执行测试、检查和 Linux 构建，然后切换 `releases/current`。健康检查失败时自动切回上一版。服务器系统不会安装 Go。

已确认本地构建产物时，可以跳过文档站构建：

```bash
pnpm run deploy:server -- --target docs-site --skip-build
```

## 远程排查

```bash
pnpm run remote:exec -- --command "systemctl status netunnel-server --no-pager"
```

## 线上路径

- 后端根目录：`/www/wwwroot/netunnel`
- 后端共享配置：`/www/wwwroot/netunnel/shared/config.yaml`
- 后端服务：`netunnel-server.service`
- 后端健康检查：`http://127.0.0.1:40061/healthz`
- 文档站目录：`/www/wwwroot/netunnel/docs`
- 文档站域名：`https://netunnel.tx07.cn`
