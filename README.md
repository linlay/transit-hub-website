# Transit Hub Website

Transit Hub Website 是 Transit Hub 的 React + Vite 管理后台。生产环境中它是唯一对外暴露的入口，静态文件由 Nginx 托管，管理 API 请求会反向代理到运行时配置的后端 upstream。`TRANSIT_HUB_UPSTREAM` 必须在部署时显式配置。

## 可选网页工具

默认隐藏网页工具菜单。部署时将 `TRANSIT_HUB_WEB_TOOLS_UPSTREAM` 设为独立服务源站，例如 `http://transit-hub-web-tools:8080`。Nginx 按精确路径分流 `/v1/tools/web-search`、`/v1/tools/web-fetch` 和 Web 管理 API，按请求解析 Web 地址。可用 `WEB_TOOLS_RESOLVER` 指定 IPv4 DNS。插件未启动时原模型上游仍可用。仅使用管理功能时设置 `WEB_TOOLS_ADMIN_ONLY=true`，将公开流量放到单独的 Web 入口。

本地开发设置 `VITE_WEB_TOOLS_PROXY_TARGET=http://127.0.0.1:8081`。代理配置只接收服务地址，不要放入 Web 密钥。运行 `npm run build` 后可用 `node scripts/web-tools.test.mjs` 检查菜单、定价、手机布局与追踪。代理回归使用 `node scripts/dev-proxy.test.mjs` 和 `sh scripts/prepare-nginx.test.sh`。

在「网页工具」中选择「合并账单」，可以通过 HTTPS 或 localhost 打开服务端离线工具生成的 JSON 文件。文件最多 8 MiB，浏览器校验摘要、预算归属和金额后分页展示。文件只在当前页面内存中处理，切换标签后清除。此视图不修改模型或 Web 额度。

## 管理功能

- Dashboard：请求、Token、成本、错误率和活跃设备概览。
- Models：筛选运行态模型，查看公开模型到上游的映射、调用地址、curl 示例和脱敏 Provider YAML 模板。
- 「JWT 认证」在 `/employee-keys` 展示认证用户、模型权限、累计用量、限流及日志。验签开关和身份属性由服务端 `jwt-auth/config.yml` 控制。首次认证访问自动创建身份记录，不领取 API Key。
- 授权型密钥：在 `/grant-keys` 统一管理 API 密钥和 JWT 授权，顶部默认显示 API 密钥，可切换至 JWT 授权（`?tab=jwt-grants`）；管理模型白名单、配额和签发授权。旧 `/api-keys`、`/jwt-grants` 和 API 密钥详情链接会保留查询参数并跳转到统一入口。
- Sessions / Traffic：查看客户端连接、用量与请求日志。
- 客户端报告（`/devices`）供超级管理员和平台管理员按用户查询设备信息和用户意见。设备档案使用 `GET /admin/devices`，用户意见使用 `GET /admin/reports?type=feedback`。最近登记时间不表示设备在线。
- Usage audit：按模型查看 usage 来源分布、成功响应缺少或无法解码 usage 的异常汇总，以及估算值与上游用量的校准比值。
- Pricing / Providers：维护模型价格，查看 Provider、Pool、账号和连通状态。
- Playground / Users：调试模型路由和维护后台用户。

`/models` 是只读模型目录，不会直接修改 Provider YAML。详情页中的接入地址根据运行时 `VITE_API_BASE_URL` 和当前访问域名生成，因此同时兼容根路径、子路径和独立 API 域名部署。

### Gemini 接入与调试

模型详情提供 `POST /v1beta/models/{model}:generateContent` 和 `POST /v1beta/models/{model}:streamGenerateContent?alt=sse` 两条 curl 示例。示例使用公开模型名和客户端 `x-goog-api-key`。YAML 示例保留后端返回的两条上游路径模板。Vite 和生产 Nginx 都转发 `/v1beta/`，外层反向代理需关闭 SSE 响应缓冲。

混合协议渠道按模型实际协议调试。渠道测试与 Playground 使用同源管理 API，无需向浏览器提供上游 Key。测试默认使用流式入口，Playground 支持文本对话，不执行工具或显示思考过程。需要员工 SSO 换票的渠道不能用管理员身份测试。Gemini 定价仅支持免费，缺用量不估算。请求追踪分别标记 Gemini 和 Gemini SSE。

运行 `npm run build` 后执行 `node scripts/gemini.test.mjs`，浏览器从本地加载构建产物，所有 API 由测试拦截。代理回归使用 `node scripts/dev-proxy.test.mjs` 和 `sh scripts/prepare-nginx.test.sh`。

## 产品设置

页面从运行时 API 前缀下的 `GET /api/product` 获取显示名和 Logo 可用性。仅后端读取可选的 `CONFIG_DIR/product.yml`，支持两个顶层字段 `name` 和 `logo`。真实图片由后端从本地目录加载，禁止放入网站源码、public 或镜像。没有配置时使用中性标题。平台计费、配额和余额统一用 Credits，运营方自行定价。新增采购价时填写供应商结算币种，调价时沿用该条记录的币种。平台不自动换汇。

公网路径和代理配置见[部署说明](DEPLOYMENT.md)。验收使用 `npm run build` 和 `node scripts/product.test.mjs`，脚本拦截所有请求。

## 本地开发

安装依赖：

```bash
npm install
```

启动开发服务器：

```bash
npm run dev
```

默认访问地址：

```text
http://localhost:5173
```

开发态 Vite 默认把当前 API 前缀下的 `/admin`、`/api`、`/v1`、`/v1beta` 和 `/anthropic/v1/models` 等路径代理到 `http://localhost:8080`。可通过 `VITE_DEV_PROXY_TARGET` 指定后端地址。

## 构建

```bash
npm run build
```

构建产物输出到 `dist/`，生产容器会使用同一条构建命令生成静态文件。前端静态资源使用相对路径构建，因此同一镜像可以部署在根路径或子路径。生产基础路径由容器运行时环境变量决定，默认部署在根路径 `/`；如果浏览器访问路径是子路径，请在启动容器时设置：

```dotenv
VITE_BASE_URL=/transit-hub
```

未设置 `VITE_API_BASE_URL` 时，API 前缀默认跟随 `VITE_BASE_URL`，例如请求 `/transit-hub/admin/...`。如果页面部署在子路径但 API 仍保留根路径，可以设置：

```dotenv
VITE_API_BASE_URL=/
```

`VITE_BASE_URL` 只表示浏览器看到的公网路径，不表示域名或后端服务名。容器内 Nginx 实际收到的路径由 `NGINX_BASE_URL` 控制；未设置时默认跟随 `VITE_BASE_URL`，适合没有路径 rewrite 的单虚拟机 Podman Compose 部署。如果前置 Ingress 已经把 `/transit-hub/...` rewrite 成 `/...` 再转发给容器，请设置：

```dotenv
VITE_BASE_URL=/transit-hub
NGINX_BASE_URL=/
```

后端代理目标由 `TRANSIT_HUB_UPSTREAM` 控制，必须按实际后端服务显式配置。例如单虚拟机 Podman Compose 环境可能是：

```dotenv
TRANSIT_HUB_UPSTREAM=http://transit-hub:8080
```

## 容器部署

在本机从已提交的源码构建 Linux amd64 镜像并打包。本机需要访问 Dockerfile 中的基础镜像仓库。

```bash
rev=$(git rev-parse --short HEAD)
git archive --format=tar HEAD | docker buildx build --platform linux/amd64 --provenance=false --load -t "transit-hub-website:$rev" -
docker image save "transit-hub-website:$rev" | gzip > "transit-hub-website-$rev-linux-amd64.tar.gz"
```

把归档上传到目标环境，在服务器用 `docker image load -i` 导入并更新该实例的 Compose override 中的镜像标签。先启动后端并检查健康状态。网站和后端使用同一个 external network，默认名称为 `transit-hub-net`。在网站的 `.env` 中设置 `TRANSIT_HUB_UPSTREAM`，指向同一环境的后端，然后在网站部署目录启动：

```bash
docker compose up -d --no-deps --no-build --pull never transit-hub-website
```

镜像与容器名默认均为 `transit-hub-website`，可分别设置 `WEBSITE_IMAGE` 和 `WEBSITE_CONTAINER`。网络由 `HUB_NETWORK` 选择。两端及不同实例使用各自的 `COMPOSE_PROJECT_NAME`。

Dockerfile 的 `NODE_IMAGE`、`NGINX_IMAGE` 和 `NPM_REGISTRY` 可由同名 Compose 构建参数或 `--build-arg` 覆盖，默认使用公共 Node、Nginx 镜像及 npm 官方源。锁文件保留版本和完整性校验。镜像站要提供相同路径及内容，参数中不要放凭据。断网构建须预先缓存目标平台的基础镜像和依赖，或提供内网镜像与 npm 源。

默认 `compose.yml` 将宿主机 `80` 端口映射到 website 容器 `80` 端口：

```yaml
ports:
  - "${WEBSITE_HTTP_PORT:-80}:80"
```

如果服务器已有外部网关或反代，可以在 website 项目的 `.env` 中设置端口，例如：

```dotenv
WEBSITE_HTTP_PORT=127.0.0.1:8081
```

如果要把 website 部署到 `/transit-hub` 子路径，在 `.env` 中设置：

```dotenv
VITE_BASE_URL=/transit-hub
```

然后重启或重新部署容器：

```bash
docker compose up -d --no-deps --no-build --pull never transit-hub-website
```

`.env` 不会被复制进镜像上下文；`compose.yml` 会把这些值作为运行时环境变量传给容器。容器启动时会生成 `runtime-config.js`、改写 HTML `<base>`，并生成 Nginx location。镜像打好后再修改 `.env` 不需要重新 build，但需要重启或重新部署容器让运行时配置重新生成。

### 两种线上部署方式

单虚拟机 Podman Compose：浏览器请求路径会原样进入 website 容器。根路径部署不需要配置 base path；子路径部署只需要设置公网路径，容器内路径默认跟随它：

```dotenv
VITE_BASE_URL=/transit-hub
TRANSIT_HUB_UPSTREAM=http://transit-hub:8080
```

微服务 / Kubernetes Ingress rewrite：Ingress 负责匹配域名和公网二级路径，转发到 website 容器前会改写路径。例如当前规则：

```yaml
nginx.ingress.kubernetes.io/rewrite-target: /$2
nginx.ingress.kubernetes.io/use-regex: "true"
path: /transit-hub(/|$)(.*)
```

这种情况下，`VITE_BASE_URL` 仍然填浏览器看到的二级路径，`NGINX_BASE_URL` 填容器实际收到的路径。以后端服务名为 `transit-hub-server`、端口为 `80` 为例：

```dotenv
VITE_BASE_URL=/transit-hub
NGINX_BASE_URL=/
TRANSIT_HUB_UPSTREAM=http://transit-hub-server:80
```

这类部署不要把 `VITE_BASE_URL` 配成域名或服务名；它只是浏览器路径前缀。

## 发布检查

发布前建议依次执行：

```bash
npm run build
podman build -t transit-hub-website .
```

部署后检查：

```bash
podman network inspect transit-hub-net
podman compose ps
```

以上检查命令使用默认网络名。确认两个容器加入当前实例的网络，外部只访问网站端口，代理目标匹配后端服务名和内部端口。

## API 与登录

- 前端默认使用同源 API 调用管理接口；根路径部署时请求 `/admin`，子路径部署且未覆盖 API base 时请求 `/{VITE_BASE_URL}/admin`。
- 只在 API 前缀需要与页面基础路径不一致时设置 `VITE_API_BASE_URL`。
- Nginx 容器内的 API location 默认跟随 `NGINX_BASE_URL`；未设置 `NGINX_BASE_URL` 时跟随公网 API 前缀。
- Vite 和 Nginx 都会转发 Anthropic 模型列表 `GET /anthropic/v1/models` 和详情 `GET /anthropic/v1/models/{model_id}`。例如 API 前缀为 `/gateway` 时，`/gateway/anthropic/v1/models?limit=20` 转发为 `/anthropic/v1/models?limit=20`。同源访问沿用后端的客户端鉴权，无需更改管理站的 CORS 或 Cookie 设置。
- 登录态由后端 HttpOnly Cookie 维护，前端请求会携带 `credentials: "include"`。
- 如果 website 前面有 HTTPS 域名，后端 `.env` 通常需要设置 `CORS_ALLOWED_ORIGINS=https://your-domain.example.com` 和 `COOKIE_SECURE=true`。

## 常见排查

- 页面能打开但登录失败：确认 server 容器已启动，并且 website 容器里的 `TRANSIT_HUB_UPSTREAM` 指向正确服务。
- `/admin` 或 `/transit-hub/admin` 返回 502：确认 `TRANSIT_HUB_UPSTREAM` 已配置且可被 website 容器解析，例如单虚拟机可能是 `http://transit-hub:8080`，微服务环境可能是 `http://transit-hub-server:80`。
- 子路径页面刷新 404：确认容器运行时环境变量中有正确的 `VITE_BASE_URL`；如果 Ingress 会 rewrite 路径，还要确认 `NGINX_BASE_URL=/`，并且修改后已经重启或重新部署容器。
- 宿主机 80 端口冲突：修改 website `compose.yml` 的 `ports` 映射，或交给外部反代接入。
- Cookie 无法保持登录：检查访问域名、HTTPS、`COOKIE_SECURE` 和后端 CORS 配置是否匹配。
# tunnel-hub-website

## Credits 管理

额度、消费和公开模型价格统一使用原生 Credits，不进行人民币换算。Key/JWT 创建与编辑支持总 Credits 额度及“不限”，窗口额度同样使用 Credits。Key 详情的生命周期累计消费独立于可清理的日志报表，允许显示负余额。价格支持文本缓存读写、图片尺寸/质量规则和显式免费。

上线前请在 Pricing 按实际协议和公开模型名逐项配置 Credits。缺价或删除价格后，网关会在转发前拒绝新调用，包括无金额限制的个人和组织调用，以及 Playground 对话、连通性测试和自动恢复探测。采购价不能替代 Credits。仅在确认由其他系统计费或确实免收 Credits 时选择“保存为免费”，上游仍可能收费。Gemini 当前仅支持显式免费。

API 金额字段使用十进制整数 micro-Credits 字符串，不提交浮点 Credits。前后端需配套发布；Desktop 的后续接入契约位于 server 的 `docs/credits-api.md`。

### MiniMax H3 视频定价

1. 在 Models 按 MiniMax Video V2 筛选，核对公开模型名。进入 Pricing，点击“添加价格”，选择 `minimax_video_v2`。
2. 分别为 `MiniMax-H3` 和 `MiniMax-H3-Lite` 新增一条价格。两者独立生效。切换协议会清空旧模型和费率。按 Token 计费时，分别填写每百万输入和输出 Token 的 Credits 价格，最多六位小数，至少一项大于零。免收 Credits 时须主动选择“免费”并确认保存。
3. 保存后核对列表中的输入和输出价格。调价时点击对应行的“编辑价格”，协议与公开模型名固定，可在“版本历史”查看原价。新价格只影响后续提交。已提交任务在成功后按提交时的价格版本与上游实报用量结算一次。删除价格会阻止新提交，已有任务仍可查询和结算。

本地回归先执行 `npm run build`，再运行 `node scripts/pricing-admission.test.mjs`。脚本使用模拟管理接口和测试费率，不连接真实上游。

### Traffic 分析页

`/traffic` 支持时间范围、API Key/模型搜索多选、Provider、请求结果和统计时区筛选，条件保存在 URL。六类图表展示调用趋势、活跃度和花费、模型/Key 排行、词元与缓存、请求质量；点击排行可继续筛选，匹配日志在独立弹框内分页。

上线时先更新后端。页面并行请求 `/admin/traffic/analytics?include_options=false` 和 `/admin/traffic/options`，图表无需等待筛选项。统计每 30 秒自动刷新，筛选项每 5 分钟更新。切换筛选条件只重新加载统计，手动刷新会同时更新两项。明细弹窗通过 `/admin/logs` 分页查询。统计基于保留日志，默认按北京时间从今天零点至当前，可手动切换到 UTC，重置后恢复今天，Credits 汇总显示整数。日期边界和 URL 筛选测试：`node scripts/traffic-filters.test.mjs`。

## 原生 Credits

模型价格、额度、消费统一使用 Credits，1 Credit = 1,000,000 micro-Credits。API 金额使用十进制整数字符串，`credits-wire.ts` 在边界转换并检查安全整数范围，表单支持六位小数。与 Server 的当前契约同步升级，不使用人民币换算或 v2 接口。

## TTS 入口

开发态 Vite 和生产 Nginx 增加 `/bailian/`、`/minimax/` 代理，保留 provider 前缀转发后端，使用与现有 API 相同的运行时 API base path。两个公开 POST 接口为 `/bailian/v1/services/aigc/multimodal-generation/generation`、`/minimax/v1/t2a_v2`；支持 Ingress rewrite，关闭响应缓冲并使用 3600 秒上游读写超时。外层反代也需放行这些路径。

Pricing 支持 DashScope TTS / MiniMax TTS 协议和每万计费字符的 Credits 单价；Models 可筛选 TTS 并查看原生 curl 示例；流量日志和 Key 日志显示计费字符数。后端配置、字符计费与 Platform 接入见 server 的 `docs/tts.md`。

## 企业管理与验证

本地后端端口不为 8080 时，可设置 `VITE_DEV_PROXY_TARGET=http://127.0.0.1:7060 npm run dev -- --port 5180`，仅影响 Vite 开发代理。生产环境仍使用 `TRANSIT_HUB_UPSTREAM`。
开发代理规则回归：`node scripts/dev-proxy.test.mjs`，覆盖根路径、子路径和 `/mcp-access` 等页面不会被 API 规则截获。

新增模型路由、虚拟组织、目录导入、费用流水、审计、MCP 访问、渠道配置、请求追踪与上游采购价格页面。总管理员通过“管理员”列表的新增和授权对话框设置账号角色、员工登录绑定及可管理的组织或个人。范围管理员仅能管理授权组织的成员上限与告警，以及获授权个人的策略；平台管理员不能管理控制台账号或调配组织成员。

导航按“概览 → 组织与权限 → 模型与渠道 → 用量与账务 → 审计与集成”分组；组织管理员优先显示“我的组织”。左下角账号菜单可切换中文 / English，新页面的菜单、标题、表单、表头和状态随语言切换，业务数据和 API 参数保持原值。“模型与渠道”仅保留模型、渠道、调试台；从模型列表或详情的“路由”进入当前模型的路由页，渠道页面统一提供状态与配置，并支持从状态卡片打开对应渠道配置。旧 `/routing` 跳转模型列表，旧 `/provider-configuration` 跳转渠道配置页。`test:enterprise-ui` 覆盖两种语言、三种角色的页面组合，以及模型路由入口与作用域、渠道状态和配置切换、语言切换保留表单值、菜单顺序与手机展开导航。

渠道配置支持查看与导出当前生效的脱敏 YAML，以及重载服务端 `CONFIG_DIR/providers/` 下的文件。供应商、账号和默认模型映射在该目录维护。模型路由页可以调整固定路由和候选启停。费用调整只影响报表；组织模式下的余额和消费需使用 Server 新契约。

生产反代和 Vite 均提供 `/mcp`；子路径部署沿用运行时 API base path。MCP Token 在个人访问页创建，只显示一次，账号停用或权限撤销后立即失效。

回归命令：

```sh
npm run build
sh scripts/prepare-nginx.test.sh
node scripts/traffic-filters.test.mjs
npm run test:enterprise-ui
```

浏览器测试只使用合成响应，覆盖三种角色、移动布局和写操作预览。先构建 dist；macOS 默认使用本机 Chrome，其余环境可安装 Playwright Chromium，或设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`。截图默认写入临时目录，可用 `UI_SCREENSHOT_DIR` 改写。容器构建默认使用公开镜像与 npm 源，可通过 `NODE_IMAGE`、`NGINX_IMAGE`、`NPM_REGISTRY` 构建参数覆盖。

组织与权限页面以列表和树形浏览为主：虚拟组织的创建、成员 CSV 批量调配在对话框中操作；组织架构左侧为可展开的部门树，员工作为部门下的叶子节点，右侧查看所选部门员工。新增／编辑部门、员工详情、所选成员调配及 JSON／CSV 文件导入均通过对话框处理。管理员页不展示常驻创建表单；新增和编辑授权对话框可选择组织与个人范围。`/managed-people` 仅列出当前管理员获授权的个人，策略保存由服务端逐人校验权限。

账务页面以查询和对比为主：`Pricing.tsx` 展示模型 Credits 计费价，支持协议／计价方式筛选，新增、编辑、规则详情与价格历史均使用对话框。`UpstreamPricing.tsx` 按渠道和上游模型展示当前／待生效价格与历史版本，采购成本保留原币种；新增和调价先预览再发布，表单变化后预览失效。`Ledger.tsx` 默认展示近 30 日明细，可按组织、成员和历史部门路径筛选，切换分组汇总；期间指标另取完整期间的流水类型／币种汇总，各币种分别展示。流水详情、对账和报表调整在对话框中操作，报表调整先预览再提交，导出明确限于当前页。图片、字符和长上下文阶梯价格由可视表单编辑，金额通过整数串转换提交。

本地合成预览可在构建后运行 `node scripts/finance-preview.mjs`，通过 `http://127.0.0.1:4178/pricing` 查看；示例数据和预览内的写入只保存在进程内，不连接任何网关。

审计与集成采用列表浏览和任务对话框：`AuditLogs.tsx` 按日期、组织、来源、结果和关键字筛选，使用游标翻页；详情显示操作前后字段变化和脱敏值。`RequestTrace.tsx` 先展示近期请求，也支持 `?request_id=...` 直接定位；详情显示路由候选、固定路由、会话亲和与逐次尝试时间线。`MCPAccess.tsx` 展示个人令牌的可用／过期／撤销状态，创建、连接指南和撤销均在对话框操作，权限选项来自服务端 `available_scopes`。新令牌默认遮挡，仅创建成功时可复制；关闭即清理页面状态，不写入 URL、浏览器存储或查询缓存。`integration-fixtures.mjs` 提供隔离的审计、追踪和令牌示例，沿用本地合成预览服务可查看这三个页面。


## 百炼实时听写代理

Vite 开发代理和生产 Nginx 会转发 `/bailian/api-ws/v1/inference` 的 WebSocket Upgrade。支持站点根路径、API 子路径及外层 Ingress 重写。生产外层代理需保留 Upgrade 与 Connection，且其 WebSocket 超时要覆盖单轮听写。管理后台 Pricing 可维护 `dashscope_asr` 的按秒价格与显式免费，日志显示供应商实报秒数。
