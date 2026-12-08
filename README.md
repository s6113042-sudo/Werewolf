# 狼人殺主持

協助主持人引導狼人殺流程的輔助 App（Expo / React Native）。畫面標題為「🐺 狼人殺主持」／「狼人殺主持輔助」，用來設定角色、調整夜晚順序、逐步執行夜間行動、公布結果，並進入白天階段。

目前顯示版本為 `V0.1.017`（見 `src/version.ts`）。`app.json` 與 `package.json` 的 semver 為 `0.1.17`。編號規則見下方「版本編號」與 `CHANGELOG.md`。

> 原始專案來自 [as87878721-hue/werewolf-host](https://github.com/as87878721-hue/werewolf-host)。本倉庫是整理後的複本。本整合分支已加入吸血鬼、太陽騎士、劊子手等新角色；整合差異與尚待確認項目見 `docs/MAIN_INTEGRATION_AUDIT.md`。實作請以 `src/data/roles.ts` 與 `src/store/gameStore.ts` 為準。

## 規則文件分工

| 檔案 | 誰維護 | 說明 |
|------|--------|------|
| `RULES.md` | [as87878721-hue](https://github.com/as87878721-hue) | as87878721-hue 的規則文件。Agent 與 Grok **不可修改** 此檔。內容可能比程式舊，改規則時不要同步改它。 |
| `RULES_GROK.md` | Grok／agent | 依目前程式整理的規則查詢手冊（角色、可調規則、預設值、勝利條件）。新增或修改角色時，只更新這一份。 |

## 功能

- **單身分／雙身分**：首頁可選「每人一張身分牌」或「每人兩張身分牌，上下各一」。
- **配置管理**：進入「選擇配置」後可使用預設配置、上一輪配置，或在角色設定頁儲存後出現的自訂配置。單身分預設 9 人、勝利條件預設屠邊，另內建「12 人預女獵白」（12 人、屠邊、雙爆吞警徽）；雙身分另有 9 人預設配置。
- **角色設定**：調整玩家人數與各角色數量。單身分可選屠邊／屠城，以及警徽相關規則。雙身分可設定金寶寶數量區間（金寶寶不算角色牌）。靈狼、薩滿、奴隸販子、機械狼僅在單身分模式出現於角色列表，雙身分局不顯示、也不使用。
- **夜晚順序**：可依預設順序調整當局夜間行動順序。
- **夜間逐步引導與結算**：依順序執行各角色行動，再公布夜晚結果。
- **白天流程**：夜晚結束後進入白天畫面。
- **繼續未完成的一局**：若尚有進行中的夜晚順序且未分出勝負，首頁會出現「繼續第 N 晚／天」。遊戲狀態以 Zustand `persist` 搭配 AsyncStorage 保存在本機，沒有連到遠端伺服器。
- **歷史對局**：分出勝負時自動把該局存進本機（時間、模式與配置、人數、警徽規則、各座位身分含雙身分上下牌、勝負、夜晚數、日誌與死亡紀錄）。夜晚或白天按 ⌂，或在首頁另開新局時，也可以選擇儲存未完成的對局。歷史與進行中的對局分開存放，開新局或重置不會刪除；最多保留最近 40 筆，可單筆刪除或全部清除，並把單筆匯出成文字用系統分享。

首頁提示的流程為：設定角色 → 調整夜晚順序 → 逐步引導行動 → 公布結果。實際畫面順序為：首頁 → 選擇配置 → 角色設定 → 夜晚順序調整 → 夜晚 → 結果 → 白天。

## 支援角色

本整合分支有 56 個可配置角色，資料統一由 `src/data/roles.ts` 提供。滑瓢鬼取代神職的內部牌型不重複列入配置角色數。

| 預設順序 | 角色 | 陣營 | 神民分類 |
|---|---|---|---|
|-1|滑瓢鬼|wolf|wolf|
|0|盜賊|conditional|conditional|
|10|丘比特|neutral|conditional|
|20|金寶寶|village|villager|
|20|木乃伊|wolf|wolf|
|30|魔術師|village|god|
|35|太陽騎士|village|god|
|40|詭術師|wolf|wolf|
|50|攝夢人|village|god|
|50|薩滿|village|god|
|60|守衛|village|god|
|65|小丑|village|god|
|70|血月使徒|wolf|wolf|
|80|烏鴉|wolf|wolf|
|90|變形怪|wolf|wolf|
|100|阿努比斯|wolf|wolf|
|110|白狼王|wolf|wolf|
|120|天狗|wolf|wolf|
|130|石像鬼|wolf|wolf|
|140|科學怪人|wolf|wolf|
|145|吸血鬼|wolf|wolf|
|150|靈狼|wolf|wolf|
|150|火狼|wolf|wolf|
|160|隱狼|wolf|wolf|
|170|狼人|wolf|wolf|
|175|愧疚|wolf|wolf|
|180|機械狼|wolf|wolf|
|181|重度變異的漁民|wolf|wolf|
|182|中度變異的漁民|wolf|wolf|
|183|輕度變異的漁民|wolf|wolf|
|184|健康的漁民|wolf|wolf|
|185|老漁夫|village|god|
|190|大灰狼|wolf|wolf|
|191|疫醫|village|god|
|200|女巫|village|god|
|210|野孩子|village|villager|
|220|守墓人|village|god|
|230|訓熊師|village|god|
|240|預言家|village|god|
|240|通靈師|village|god|
|250|奴隸販子|village|god|
|255|毒師|village|god|
|260|獵魔人|village|god|
|270|僧侶|village|god|
|280|盲人武士|village|god|
|290|探險家|village|god|
|300|神射手|village|god|
|310|狼王|wolf|wolf|
|320|黑市商人|village|god|
|320|獵人|village|god|
|999|劊子手|village|god|
|9990|主教|village|god|
|9990|老流氓|village|god|
|9990|白痴|village|god|
|9990|騎士|village|god|
|9990|村民|village|villager|

角色完整說明、共通欄位與特殊確認見 [角色規格](docs/roles.md) 與 `werewolf_role_specs.xlsx`。夜間步驟由 `nightStep` 排程，舊介面讀取的 `category` 與 `hasNightAction` 為衍生相容值。

## 技術棧

| 項目 | 版本／套件（見 `package.json`） |
|------|------------------------------|
| 執行環境 | Node.js 20（與 `.github/workflows/typecheck.yml`、Expo SDK 56 相同） |
| 框架 | Expo SDK 56、React Native 0.85.3、React 19.2.3 |
| 語言 | TypeScript（`npm run typecheck` 執行 `tsc --noEmit`） |
| 狀態 | Zustand 5（含 persist） |
| 導航 | React Navigation native stack |
| 本機儲存 | `@react-native-async-storage/async-storage` |
| 其他 | `react-native-gesture-handler`、`react-native-reanimated`、`react-native-screens`、`react-native-safe-area-context`、`react-native-draggable-flatlist`、`react-native-web` |
| 開發 | Playwright（瀏覽器規則測試）、TypeScript、gh-pages（網頁匯出部署） |

## 環境需求與啟動

請使用 **Node.js 20**，然後在倉庫根目錄安裝相依套件並啟動：

```bash
npm ci          # 依 package-lock.json 安裝，建議優先使用
npx expo start  # 開發伺服器；可用 Expo Go 掃碼
```

也可用 `package.json` 既有指令：

```bash
npm run web      # 等同 expo start --web
npm run android  # expo start --android
npm run ios      # expo start --ios
```

網頁匯出指令為 `npm run predeploy`（`expo export -p web`）。`app.json` 的 web `baseUrl` 設為 `/werewolf-host`。

## 型別檢查與測試

請在**倉庫根目錄**執行。`package.json` 沒有 `test` script。

### 型別檢查

每次開或更新 PR、以及推上 `main` 時，GitHub Actions（`.github/workflows/typecheck.yml`）會自動跑：

```bash
npm run typecheck    # tsc --noEmit
```

PR 必須通過這項檢查才能合併。

### 單元測試

單元測試是 `tests/` 底下、檔名不是 `pw_` 開頭的 `.cjs` 檔。它們直接用 TypeScript 編譯器載入 `../src/...` 原始碼，不必先啟動 App。請一次執行一個檔案（不要寫 `node tests/*.cjs`，shell 展開後會把其他檔案當成參數傳給第一個測試）：

```bash
node tests/role_rules_regression_test.cjs
node tests/mech_wolf_rules_test.cjs
# 其餘同理，例如：
# node tests/hidden_wolf_rules_test.cjs
# node tests/medium_rules_test.cjs
# node tests/big_gray_wolf_rules_test.cjs
```

一次跑完全部單元測試：

```bash
for f in tests/*.cjs; do
  case "$f" in tests/pw_*) continue ;; esac
  echo "=== $f ==="
  node "$f" || break
done
```

目前的單元測試檔還包括：`death_chain_rules_test.cjs`、`death_ability_status_test.cjs`、`dreamwalker_rules_test.cjs`、`magic_rules_test.cjs`、`night_role_activation_test.cjs`、`witch_potion_persistence_test.cjs`、`undo_high_risk_regression_test.cjs`、`day_back_state_test.cjs`、`game_history_test.cjs`、`gargoyle_blood_moon_rules_test.cjs`、`night_narration_test.cjs`、`preset_12_standard_test.cjs`、`role_info_notes_test.cjs`、`rule_options_test.cjs`。

### Playwright 測試（`tests/pw_*.cjs`）

這些測試會用 Playwright 開啟瀏覽器，並連到寫死在測試檔裡的 `http://localhost:8082`。請先安裝瀏覽器、再讓網頁版跑在 8082：

```bash
npx playwright install chromium
npx expo start --web --port 8082
```

測試預設 `headless: false`（會跳出視窗）。另開一個終端機執行，例如：

```bash
node tests/pw_rules_test.cjs
node tests/pw_day_test.cjs
node tests/pw_day2_test.cjs
node tests/pw_dual_test.cjs
node tests/pw_bishop_test.cjs
node tests/pw_t11_quick.cjs
node tests/pw_t37_quick.cjs
```

若開發伺服器不在 8082，請自行改到該埠後再測。測試產生的 `ss_*.png`、`t*.png`、`debug_*.png`、`test_output*.txt` 已被 `.gitignore` 忽略。

## 專案結構

```text
.
├── App.tsx                     # Navigation 根畫面
├── index.ts                    # Expo 進入點
├── app.json                    # Expo 設定（含顯示用 semver）
├── package.json
├── CHANGELOG.md                # 每次合進 main 的版本紀錄
├── RULES.md                    # as87878721-hue 維護的規則文件（請勿由 agent 修改）
├── RULES_GROK.md               # Grok／agent 維護的規則查詢手冊
├── AGENTS.md                   # 給程式助理的開發指引
├── assets/                     # 圖示與 splash
├── src/
│   ├── components/             # 選單、玩家按鈕、角色資訊卡、台詞卡等
│   ├── data/roles.ts           # 角色定義（56 個可配置角色）與 defaultOrder（預設夜晚順序）
│   ├── screens/
│   │   ├── HomeScreen.tsx      # 首頁
│   │   ├── ConfigScreen.tsx    # 選擇配置
│   │   ├── SetupScreen.tsx     # 角色設定（含單身分限定清單）
│   │   ├── OrderScreen.tsx     # 夜晚順序調整
│   │   ├── NightScreen.tsx     # 夜晚行動
│   │   ├── ResultScreen.tsx    # 公布夜晚結果
│   │   ├── DayScreen.tsx       # 白天流程
│   │   ├── HistoryListScreen.tsx
│   │   └── HistoryDetailScreen.tsx
│   ├── store/
│   │   ├── gameStore.ts        # Zustand 遊戲狀態、結算、狼刀名單
│   │   └── gameHistory.ts      # 歷史對局
│   ├── theme/colors.ts
│   ├── utils/
│   │   ├── nightNarration.ts   # 夜晚主持台詞（睜眼／行動／閉眼）
│   │   ├── roleInfoNotes.ts    # 角色資訊卡的規則選項說明
│   │   └── dayBackState.ts
│   └── version.ts              # 畫面顯示版本 V0.1.xxx
├── tests/                      # 規則單元測試與 Playwright 測試
└── .github/workflows/
    └── typecheck.yml           # 開 PR 或推上 main 時自動跑型別檢查
```

關鍵邏輯多半在這幾個檔：

- `src/data/roles.ts`：`ROLES`、`defaultOrder`、`team`（狼／好人／中立）、`category`（屠邊用的狼人／神職／平民）。
- `src/store/gameStore.ts`：夜晚順序初始化、`getWolfNightParticipants`（狼刀參與者；`soloWolfIds` 為獨狼、其他能刀的狼人死光才加入）、`NEVER_KILL_WOLF_IDS`（目前為隱狼，永遠不加入狼刀）、`computeWinResult`（勝負）、查驗與技能結算。
- `src/utils/nightNarration.ts`：`getNightNarration`，依角色與規則選項產生主持台詞。
- `src/screens/SetupScreen.tsx`、`src/components/RoleInfoModal.tsx`：`SINGLE_ONLY_ROLE_IDS`（目前：靈狼、薩滿、奴隸販子、機械狼）在兩處各寫一份，雙身分局要一起改。

## 如何新增角色

請開獨立 PR，不要直接推 `main`。新增前先對照現有角色與規則選項做衝突檢查，並在 PR 說明列出檢查結果與處理方式；不確定的請先問 Leo。至少檢查：夜晚順序、技能互擋或疊加、查驗結果（陣營／具體身分）、屠邊分類、雙身分互動。

建議檢查清單：

1. **`src/data/roles.ts`**：新增一筆（`id`、`name`、`emoji`、`defaultOrder`、`hasNightAction`、`actionPrompt`、`actionType`、`description`、`team`、`category`）。`defaultOrder` 決定預設夜晚順序；數字可與現有角色相同（此時依陣列順序排列，例如預言家與通靈師都是 24，通靈師排在預言家之後）。
2. **夜晚順序**：確認 `hasNightAction` 與 `defaultOrder` 正確。只需確認身分、沒有夜間技能的角色，也要想好要不要排進夜晚順序。
3. **狼刀參與**：若是狼人，檢查 `getWolfNightParticipants`。獨狼（其他能刀的狼人還在時不一起刀）加進 `soloWolfIds`（目前有機械狼、大灰狼，以及官方模式的石像鬼）。全程不能刀的角色加進 `NEVER_KILL_WOLF_IDS`（隱狼必須永遠排除在狼刀之外，不可漏改）。
4. **單身分限定**：若雙身分局不顯示也不使用，把 id 加進 `SetupScreen.tsx` 與 `RoleInfoModal.tsx` 的 `SINGLE_ONLY_ROLE_IDS`。
5. **勝利條件**：`category` 會影響屠邊（狼人全滅／神職全滅／平民全滅）。中立或特殊敗北條件（例如場上只剩隱狼則狼人敗）要在 `computeWinResult` 處理。
6. **查驗與互動**：陣營查驗、具體身分查驗、訓熊師、守衛、解藥、決鬥類技能等，都要確認新角色不會跟現有規則打架。
7. **夜晚畫面與台詞**：在 `NightScreen.tsx` 補操作介面（若有夜間行動），並在 `src/utils/nightNarration.ts` 補睜眼／行動／閉眼台詞。
8. **測試**：在 `tests/` 新增對應的 `*_rules_test.cjs`，並視需要更新既有回歸測試。在根目錄跑 `npm run typecheck` 與相關 `node tests/*.cjs`。
9. **文件**：更新 `RULES_GROK.md` 與本 README 的角色表／角色數。**不要改 `RULES.md`。**

## 貢獻流程

- 一律開 Pull Request，不要直接推 `main`。
- PR 的 Typecheck CI 必須通過。
- 只有 Leo 可以合併。請等 Leo 在對話裡說「合併」後再合；其他人（含 agent）不可自行合併。
- 合併進 `main` 時才遞增版本號、打 git tag，並在 `CHANGELOG.md` 加一筆紀錄（見下一節）。功能分支與尚未合併的 PR 不改版本號。

## 版本編號

格式為 `V{狀態}.{大版本}.{序號}`（例如目前的 `V0.1.017`）：

- **V0** 代表測試版。
- **中間的數字**只在大版本更新時才改。
- **最後一段序號**只有在改動被推上或合併進 `main` 時才加 1。通常是三位數（例如 `V0.1.016`）；到 `V0.1.999` 之後可再增為四位數，最多四位（下一個是 `V0.1.1000`）。

對應檔案要一起改：`src/version.ts` 的 `APP_VERSION_DISPLAY`（通常寫成 `V0.1.xxx`，四位數時為 `V0.1.xxxx`）與 `APP_VERSION_SEMVER`，以及 `app.json`、`package.json` 的 semver（不能保留前導零，例如 `V0.1.015` → `0.1.15`、`V0.1.1000` → `0.1.1000`）。

同時打 git tag `v0.1.xxx`（小寫 `v`，例如 `v0.1.015`）。**絕對不要打 `android-v*` 開頭的標籤**，那會觸發 Android APK 打包流程。

每次推上或合併進 `main`，都要在 `CHANGELOG.md` 加一筆，內容包含：版本號、日期、改了什麼、來源是哪個 PR、誰改的（Leo、as87878721-hue，或是哪個 agent）。

## 授權與來源

- 原始上游：[github.com/as87878721-hue/werewolf-host](https://github.com/as87878721-hue/werewolf-host)
- 倉庫內 `LICENSE` 為 Expo 範本常見的 MIT License（Copyright 2015-present 650 Industries, Inc.）。
