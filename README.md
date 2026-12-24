# 湖工通（Hugongtong）

面向湖北工程学院校园生活的非官方个人工具应用：课表、水电、电动车充电、服务大厅、图书馆与多主题界面集中在一个 App 内。

> **非官方声明**：本项目为个人开发的学习/自用工具，与湖北工程学院及其下属部门、图书馆、后勤服务商、超星、趣智、慧新E校、washpayer 等第三方均无隶属、合作或授权关系。所有第三方服务的使用须遵守其自身用户协议与学校管理规定；作者不对第三方服务的可用性、数据准确性或交易结果承担责任。详见 App 内《用户协议》《隐私政策》《风险告知与免责声明》。

## 功能

- **课表**：登录学校办事大厅（统一身份认证）后自动从教务系统同步课表；课表页显示天气（固定定位到湖北工程学院主校区，无数据的日期留空，不显示占位符）。
- **水电**：宿舍热水、饮用水、电费查询与宿舍用水开关（需本人趣智账号登录；写操作遵循官方计费规则）。
- **电动车充电**：绑定设备、查询余额与总消费、扫码选端口/套餐、查看充电记录与功率曲线。
- **服务大厅**：教务考试/成绩移动端查询、一卡通、请假/节假日离返校、第二课堂、DeepSeek 等校内入口。
- **图书馆**：统一身份认证登录后使用我的借阅、我的推荐、电子证、图书检索、维普、书香中国等应用；存包柜预约按图书馆规则需在图书馆微信公众号内完成，App 内提供管理办法与操作指引。
- **外观与主题**：5 套配色（清新蓝绿、暖阳奶油、素墨黑白、深空霓虹、雾紫薄荷），支持亮色、暗色与跟随系统。
- **更新**：通过静态版本清单检查更新（默认指向作者的更新站点，Fork 后请改为自己的地址）。

## 隐私与安全

- 仓库与安装包**不内置任何个人账号、密码、令牌、学号、房间或设备信息**。
- 各功能按需登录，登录态、课表数据仅保存在本机（AsyncStorage / SecureStore / 系统 WebView Cookie）。
- 需要登录的页面（统一认证、教务、图书馆等）均在官方 WebView 页面中由用户本人完成登录，App 不收集或上传账号密码。
- `capture/`、`credentials/`、`builds/`、`.env.local` 等敏感目录/文件已在 `.gitignore` 中排除，请勿提交到公开仓库。

## 技术栈

- Expo SDK 58 / React Native 0.88 / TypeScript（strict）
- expo-router 文件路由
- react-native-webview（统一认证、教务、图书馆、支付页）
- 状态与本机存储：AsyncStorage、expo-secure-store

## 本地运行

环境：Node.js 20+、JDK 17、Android SDK（platform/build-tools 37+）。

```bash
npm install          # postinstall 会执行 scripts/patch-webview-dialogs.mjs
npx expo start       # 开发
npx expo run:android # 本地构建 Android（需已配置 Android SDK / 模拟器或真机）
npm run lint         # ESLint
npx tsc --noEmit     # 类型检查
```

### 环境变量

复制 `.env.example` 为 `.env.local`（已被忽略）后填写：

```bash
EXPO_PUBLIC_QWEATHER_API_KEY=你的和风天气 Key       # 可选
EXPO_PUBLIC_QWEATHER_API_HOST=你的和风天气 API Host  # 可选
```

未配置和风天气时会自动回退到 Open-Meteo，无需任何密钥即可运行。**请勿把真实 Key 提交到仓库**。

### 关于天气定位

天气固定定位在湖北工程学院主校区（约 `30.935015, 113.911207`），不申请手机定位权限（Android 定位权限仅用于学生请假网页内的地图定位）。

### 更新通道

更新地址位于 `src/config.ts` 的 `UPDATE_BASE_URL`。Fork 或二次分发时请替换为自己的静态清单地址，或留空关闭更新检查。

## 目录结构

```
src/
  app/           # expo-router 页面（tabs、webview、登录、设置等）
  components/    # UI 组件与 WebView 桥接
  services/      # 教务、办事大厅、一卡通、充电、图书馆、天气等接口封装
  state/         # App / 水电 / 充电 / 主题 Provider
  config.ts      # 应用名、更新地址等
  config/        # 天气密钥配置（环境变量）
  theme.ts       # 5 套主题配色
  constants/     # 法律文档（用户协议 / 隐私政策 / 免责声明）
plugins/         # Expo 配置插件（CMake 短路径）
scripts/         # 图标、签名、WebView 弹窗补丁脚本
```

## 贡献者

- **bro_zhu**：在项目测试过程中提供帮助。

## 贡献

欢迎提交 Issue 与 Pull Request。提交前请确保：

- 不包含个人登录信息、Cookie、令牌、学号、手机号或抓包文件；
- 不加入绕过计费、篡改数据或未授权的写操作；
- `npx tsc --noEmit` 与 `npm run lint` 通过。

## 许可协议

本项目采用 [MIT License](./LICENSE) 开源，版权归 LingRan 所有。第三方依赖、接口服务及校园品牌名称归各自权利人所有。
