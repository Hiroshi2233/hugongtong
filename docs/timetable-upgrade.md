# 课表升级：滑周动效 + 上课静音 / 课前提醒

这是对课表的增强，界面、配色、字体全部沿用湖工通原样。改动分三块：

1. **课表滑周动效**：左右滑动切周，周数上下滚动翻动，日期区间淡入。
2. **右上角「更多」→ 上课静音 · 课前提醒**：到点把铃声切到振动，下课恢复；上课前发提醒通知。
3. **返回修复**：首次登录（或清除登录信息）后，课表页的「返回」在返回栈为空时无效，现在会回到「今日」首页。

## 改动的文件

| 路径 | 说明 |
| --- | --- |
| `src/app/timetable.tsx` | 滑周动效、右上角「更多」按钮、返回 fallback |
| `src/app/class-guard.tsx` | 新增：上课静音 · 课前提醒设置页 |
| `src/services/classGuard.ts` | 新增：调原生模块、存设置、同步计划 |
| `src/utils/classGuardPlan.ts` | 新增：把课表算成「哪一刻静音 / 哪一刻提醒」的计划 |
| `src/components/ClassGuardBridge.tsx` | 新增：课表数据变化时自动重算计划 |
| `src/app/_layout.tsx` | 挂上 `ClassGuardBridge` |
| `modules/class-guard/` | 新增 Expo 原生模块（Kotlin）：`ClassGuardModule`、`GuardPlan`、`GuardStore`、`GuardEngine`、`GuardService`、`GuardReceivers` |
| `app.json` | 从 `android.blockedPermissions` 里去掉 `android.permission.VIBRATE` |
| `package-lock.json` | 补上 `expo-blur` 的 lock 条目（`package.json` 里原本就有） |
| `.gitignore` | 忽略 CMake 临时目录 `.cmake/` |

## 功能说明

### 课表滑周动效

- 课表区左右滑动切周，或点周数两侧的 `<` `>` 按钮。
- 周数数字上下滚动（往后翻向下滑入，往前翻向上滑入），日期区间交叉淡入。

### 上课自动静音

- 到上课时间把铃声切到「振动」；下课后恢复成上课前原来的铃声模式。
- 中间 10 分钟小课间不恢复（一整场课上完才恢复）；两节课之间超过 15 分钟的大课间会恢复。
- 只改铃声模式，不碰媒体 / 闹钟音量。
- 上课中手动改回响铃就尊重你的选择（这节课不再抢），并通知你「下节课会再切回振动」。
- 「今天暂停」开关：今天不静音也不提醒，明天照常。

### 上课前提醒

- 上课前发一条通知：课名 · 教室 · 节次时间；点开回到课表。
- 通知上带「今天没有这节课」按钮：点了只跳过这一节。
- 提前量 5 / 10 / 15 / 20 / 30 分钟可选（默认 10）。
- 「提醒哪几节」可选每节 / 每半天第一节。

### 权限

- 免打扰访问（`ACCESS_NOTIFICATION_POLICY`）、通知（`POST_NOTIFICATIONS`，Android 13+ 会弹系统授权框）、电池优化白名单。
- 设置页有权限向导：实时显示状态，点未开的一行跳到对应系统设置；权限齐了自动把开关打开。
- 全部判断都在手机本地完成，不联网、不上传课表和通知内容。

## 构建

- 需要 Node、JDK 17、Android SDK；NDK 28.2.13676358。
- `npm install --legacy-peer-deps`
- `npx expo prebuild -p android --no-install` 生成 `android/`
- 生成后检查 `android/app/src/main/AndroidManifest.xml` 里要有
  `<uses-permission android:name="android.permission.VIBRATE"/>`（app.json 已把 VIBRATE 从 blockedPermissions 里去掉）。
- `cd android && ./gradlew :app:assembleRelease`（Windows 长路径可把 `GRADLE_USER_HOME`、`ZHIKE_CMAKE_STAGING` 设到短路径）
- 打包前 `npx tsc --noEmit`、`npx expo lint` 均通过。
