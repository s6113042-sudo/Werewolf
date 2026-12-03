# 狼人殺主持

協助主持人引導狼人殺流程的輔助 App（Expo / React Native）。畫面標題為「🐺 狼人殺主持」／「狼人殺主持輔助」，用來設定角色、調整夜晚順序、逐步執行夜間行動、公布結果，並進入白天階段。

目前顯示版本為 `V0.1.000`（見 `src/version.ts`）。`app.json` 與 `package.json` 的 semver 為 `0.1.0`。編號規則見 `CHANGELOG.md`。

> 原始專案來自 [as87878721-hue/werewolf-host](https://github.com/as87878721-hue/werewolf-host)。本倉庫是整理後的複本。`src/data/roles.ts` 裡沒有吸血鬼（Vampire）、太陽騎士（Sun Knight）、處刑者（Executioner）。`RULES.md` 是較完整的規則說明，但部分夜晚順序與角色清單已比程式舊，實作請以 `src/data/roles.ts` 與 `src/store/gameStore.ts` 為準。

## 功能

- **單身分／雙身分**：首頁可選「每人一張身分牌」或「每人兩張身分牌，上下各一」。
- **配置管理**：進入「選擇配置」後可使用預設配置、上一輪配置，或在角色設定頁儲存後出現的自訂配置。單身分預設 9 人、勝利條件預設屠邊，另內建「12 人預女獵白」（12 人、屠邊、雙爆吞警徽）；雙身分另有 9 人預設配置。
- **角色設定**：調整玩家人數與各角色數量。單身分可選屠邊／屠城，以及警徽相關規則。雙身分可設定金寶寶數量區間（金寶寶不算角色牌）。靈狼、薩滿、奴隸販子僅在單身分模式出現於角色列表。
- **夜晚順序**：可依預設順序調整當局夜間行動順序。
- **夜間逐步引導與結算**：依順序執行各角色行動，再公布夜晚結果。
- **白天流程**：夜晚結束後進入白天畫面。
- **繼續未完成的一局**：若尚有進行中的夜晚順序且未分出勝負，首頁會出現「繼續第 N 晚／天」。遊戲狀態以 Zustand `persist` 搭配 AsyncStorage 保存在本機，沒有連到遠端伺服器。
- **歷史對局**：分出勝負時自動把該局存進本機（時間、模式與配置、人數、警徽規則、各座位身分含雙身分上下牌、勝負、夜晚數、日誌與死亡紀錄）。夜晚或白天按 ⌂，或在首頁另開新局時，也可以選擇儲存未完成的對局。歷史與進行中的對局分開存放，開新局或重置不會刪除；最多保留最近 40 筆，可單筆刪除或全部清除，並把單筆匯出成文字用系統分享。

首頁提示的流程為：設定角色 → 調整夜晚順序 → 逐步引導行動 → 公布結果。實際畫面順序為：首頁 → 選擇配置 → 角色設定 → 夜晚順序調整 → 夜晚 → 結果 → 白天。

## 支援角色

以下 41 個角色來自 `src/data/roles.ts`（`defaultOrder` 為預設夜晚順序；相同數字表示程式中的預設值相同）。

**狼人陣營（16）**

| 預設順序 | 角色 |
|---------|------|
| 2 | 木乃伊 |
| 6 | 血月使徒 |
| 7 | 烏鴉 |
| 8 | 變形怪 |
| 9 | 阿努比斯 |
| 10 | 白狼王 |
| 11 | 天狗 |
| 12 | 石像鬼 |
| 13 | 科學怪人 |
| 14 | 火狼、靈狼 |
| 14.5 | 隱狼 |
| 15 | 狼人 |
| 15.5 | 機械狼 |
| 15.6 | 大灰狼 |
| 34 | 狼王 |

**好人陣營（24）**

| 預設順序 | 角色 |
|---------|------|
| 0 | 盜賊 |
| 2 | 金寶寶 |
| 3 | 魔術師 |
| 4 | 攝夢人、薩滿 |
| 5 | 守衛 |
| 16 | 女巫 |
| 17 | 野孩子 |
| 18 | 守墓人 |
| 19 | 訓熊師 |
| 20 | 預言家、通靈師 |
| 21 | 奴隸販子 |
| 25 | 獵魔人 |
| 29 | 僧侶 |
| 30 | 盲人武士 |
| 31 | 探險家 |
| 33 | 神射手 |
| 35 | 獵人 |
| 999 | 主教、老流氓、白痴、騎士、村民 |

**中立（1）**：丘比特（預設順序 1）。

村民在資料裡 `hasNightAction` 為 `false`；其餘多數角色為 `true`。更細的能力與互動見 `RULES.md`，並對照原始碼確認。

## 技術棧

| 項目 | 版本／套件（見 `package.json`） |
|------|------------------------------|
| 框架 | Expo SDK 56、React Native 0.85.3、React 19.2.3 |
| 語言 | TypeScript |
| 狀態 | Zustand 5（含 persist） |
| 導航 | React Navigation native stack |
| 本機儲存 | `@react-native-async-storage/async-storage` |
| 其他 | `react-native-gesture-handler`、`react-native-reanimated`、`react-native-screens`、`react-native-safe-area-context`、`react-native-draggable-flatlist`、`react-native-web` |
| 開發 | Playwright（瀏覽器規則測試）、TypeScript、gh-pages（網頁匯出部署） |

## 安裝與執行

需安裝與 Expo SDK 56 相容的 Node.js。

```bash
npm ci          # 或 npm install
npx expo start  # 開發伺服器；可用 Expo Go 掃碼
```

也可用 `package.json` 既有指令：

```bash
npm run web      # 等同 expo start --web
npm run android  # expo start --android
npm run ios      # expo start --ios
```

網頁匯出與部署指令為 `npm run predeploy`（`expo export -p web`）與 `npm run deploy`（將 `dist/` 推到 gh-pages）。`app.json` 的 web `baseUrl` 設為 `/werewolf-host`。

## 建置 Android APK

有兩種已寫在倉庫裡的途徑。

**GitHub Actions（`.github/workflows/android-apk.yml`）**

- **不會**在一般 `git push` 到 `main` 時自動執行。
- 觸發條件只有兩種：在 GitHub 上手動執行（`workflow_dispatch`），或推送符合 `android-v*` 的 tag。
- 流程：Checkout → Node.js 20、`npm ci` → Java 17（Temurin）→ `npx expo prebuild --platform android --non-interactive` → 在 `android/` 執行 `./gradlew assembleRelease` → 上傳 artifact `werewolf-host-android`（`app-release.apk`）。
- 若是由 tag 觸發，還會用 `gh release create` 建立 GitHub Release，標題為「狼人殺主持 Android \<tag\>」。

**EAS（`eas.json`）**

- 要求 EAS CLI `>= 16.0.1`。
- `preview`：`distribution` 為 `internal`，Android 建置類型為 `apk`。
- `production`：Android 建置類型為 `app-bundle`。

Android 套件名稱為 `com.as87878721.werewolfhost`（見 `app.json`）。

## 專案結構

```text
.
├── App.tsx                 # Navigation 根畫面
├── index.ts                # Expo 進入點
├── app.json                # Expo 設定
├── eas.json                # EAS 建置設定
├── package.json
├── RULES.md                # 規則與角色互動說明（部分內容可能較舊）
├── AGENTS.md / CLAUDE.md   # 給程式助理的開發指引（須留在根目錄）
├── assets/                 # 圖示與 splash
├── src/
│   ├── components/         # 選單、玩家按鈕、紀錄與隨機工具等
│   ├── data/roles.ts       # 角色定義（41 種）與預設夜晚順序
│   ├── screens/            # Home / Config / Setup / Order / Night / Result / Day
│   ├── store/              # Zustand 遊戲狀態與本機 persist
│   ├── theme/colors.ts
│   └── utils/dayBackState.ts
├── tests/                  # 規則單元測試與 Playwright 測試
└── .github/workflows/android-apk.yml
```

## 如何執行測試

測試已移到 `tests/`。請在**倉庫根目錄**執行（單元測試以相對路徑載入 `../src/...`；Playwright 截圖檔名是相對路徑，從根目錄執行才會寫到倉庫根目錄）。`package.json` 沒有 `test` script。

先安裝依賴（單元測試需要 `typescript`，Playwright 測試需要 `playwright`）：

```bash
npm ci
```

規則／邏輯測試（直接載入 TypeScript 原始碼，不需先啟動 App）：

```bash
node tests/role_rules_regression_test.cjs
node tests/death_chain_rules_test.cjs
node tests/death_ability_status_test.cjs
node tests/dreamwalker_rules_test.cjs
node tests/magic_rules_test.cjs
node tests/night_role_activation_test.cjs
node tests/witch_potion_persistence_test.cjs
node tests/undo_high_risk_regression_test.cjs
node tests/day_back_state_test.cjs
```

Playwright 測試會開啟 `http://localhost:8082`（路徑寫在測試檔裡），需先讓網頁版跑在該位址。啟動網頁版可用 `npm run web` 或 `npx expo start --web`；若預設埠不是 8082，請自行改到該埠後再測。

啟動後於另一個終端機執行（範例）：

```bash
node tests/pw_rules_test.cjs
node tests/pw_day_test.cjs
node tests/pw_day2_test.cjs
node tests/pw_dual_test.cjs
node tests/pw_bishop_test.cjs
node tests/pw_t11_quick.cjs
node tests/pw_t37_quick.cjs
```

測試產生的 `ss_*.png`、`t*.png`、`debug_*.png`、`test_output*.txt` 已被 `.gitignore` 忽略。

## 授權與來源

- 原始上游：[github.com/as87878721-hue/werewolf-host](https://github.com/as87878721-hue/werewolf-host)
- 倉庫內 `LICENSE` 為 Expo 範本常見的 MIT License（Copyright 2015-present 650 Industries, Inc.）。
