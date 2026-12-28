# 指光记账（iOS 记账应用）

原生风格 iOS 个人记账应用，支持系统语音转文字 + AI 自动解析多笔账单与算式、多账本切换、简洁资产负债表与趋势曲线、三级统计下钻与单笔金额排行、自定义二级分类以及多来源数据导入导出。

## 目录结构

- `cost-app/`：Expo (React Native 0.81 / SDK 54) 主工程
  - `modules/cost-native/ios/`：原生 iOS Swift 模块（`SFSpeechRecognizer` + `AVAudioEngine` 实时语音转文字、iOS 26 `UIGlassEffect` 液态玻璃、`UISegmentedControl`、`UIMenu` 下拉菜单与沙盒文件读写）
  - `src/store/CostContext.js`：本地持久化数据仓、独立总计隐藏开关（支出 / 收入 / 资产）、12 个月资产趋势反推
  - `src/utils/aiParser.js`：OpenAI 兼容接口解析 + 离线本地解析回退
  - `src/utils/importers.js`：咔皮记账 `.xlsx`、钱迹/通用表格、微信/支付宝账单及 JSON 备份导入导出
  - `src/screens/`：记账（列表/日历）、统计（一级构成 + 单笔排行 + 二级/三级下钻）、我的、资产负债、导入来源
- `.github/workflows/ios-build.yml`：GitHub Actions `macos-26` 自动编译未签名 arm64 IPA 并发布到 Releases（`ipa-latest`）

## 本地自检

```bash
cd cost-app
npm install
npm run verify
```

## 打包安装到 iPhone（无需 Mac / 免费 Apple ID）

1. 将本仓库推送到 GitHub（仓库根目录 `.gitignore` 已自动排除 `data/` 下的个人账单文件）。
2. 打开 GitHub 仓库 → **Actions** → **构建 iOS IPA** → 点击 **Run workflow**。
3. 构建完成后，前往仓库 **Releases** → `ipa-latest` 下载 `app-unsigned.ipa`。
4. 在 Windows 上打开 **Sideloadly**（或 AltStore / SideStore），数据线连接 iPhone，拖入 `app-unsigned.ipa` 并使用普通免费 Apple ID 签名安装。
5. 首次打开前，在 iPhone「设置 → 通用 → VPN 与设备管理」中信任该 Apple ID 即可使用；进入 App 后可在「我的 → 导入数据 → 咔皮记账」直接导入历史 `.xlsx` 账单。
