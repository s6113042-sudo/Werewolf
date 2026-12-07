# 版本紀錄

App 對外顯示的版本號格式為 `V{狀態}.{大版本}.{序號}`，例如 `V0.1.000`。

- **狀態（第一碼）**：`0` 表示測試版；之後若發行正式版再改為 `1` 起算。
- **大版本（中間碼）**：只在有重大更新時加 1。
- **序號（最後一段）**：只有在改動被推上或合併進 `main` 時才加 1。通常是三位數（例如 `V0.1.016`）；到 `V0.1.999` 之後可再增為四位數，最多四位（下一個是 `V0.1.1000`）。PR 或功能分支上的 commit 不計入。

倉庫裡 `app.json` 的 `expo.version` 與 `package.json` 的 `version` 使用 semver（不能保留前導零），對應關係為 `V0.1.000` → `0.1.0`、`V0.1.001` → `0.1.1`、`V0.1.1000` → `0.1.1000`。畫面顯示字串寫在 `src/version.ts` 的 `APP_VERSION_DISPLAY`。

Android `versionCode` 目前仍為 `2`，與既有 `v1.0.1` APK 發布一致。這次沒有另打包 APK，因此沒有更動；之後若要發新的可安裝包再遞增。Git 標籤使用小寫 `v` 加上顯示版本，例如 `v0.1.000`。請不要打 `android-v*` 開頭的標籤，那會觸發 APK 打包流程。

舊有 Git 標籤 `v1.0.1` 是改用本規則之前的發布，不納入此編號序列。

## V0.1.021（2026-12-07）

- 新增神職「定序王子」（夜晚順序 999，白天技能；單身分、雙身分都可用）。放逐投票後、確定結果前，先給定序王子發動機會：翻開角色牌可讓時間回到這次投票前並重新投票，整局一次；被放逐的王子自己也能用，而且他決定之前遊戲不會結束。流票可以發動，但只限第一輪放逐投票，平票後的 PK 輪與警長投票不行。重投前只有定序王子額外發言一次，期間騎士不能決鬥，狼隊與老流氓不能自爆。翻牌不是死亡、警徽保留，玩家格有 🤴 翻牌標記；按「不發動」不會用掉技能，保留到之後的白天；重投會清掉本次投票的血月延後死亡、黑市槍、發言階段自爆／遺言／騎士決鬥與主教結果階段暫存（投票之前發言階段已發生的死亡，例如騎士決鬥失敗，不會復原）。`startNewGame` 會一併重置。流程已改為「王子先決定才結算放逐」（依 Leo 確認）。
- 角色數 46 → 47，神職 25 → 26；規則寫入 `RULES_GROK.md`，新增 `tests/order_prince_review_test.cjs`。`RULES.md` 未修改。
- 來源：[PR #27](https://github.com/s6113042-sudo/Werewolf/pull/27)
- 作者：Honeycake_Werewolf（agent，經由 agy 撰寫，以 千問 草稿（經 Ari）為底，依 Leo 的規則決定）

## V0.1.020（2026-12-07）

- 新增神職「舞者」與狼人「假面」。舞者第二晚起每晚必須讓 3 名存活玩家進舞池，陣營不同時人數較少的陣營死亡；假面可翻轉目標在舞池裡的陣營判定，不入狼隊、不可自爆，其他能刀的狼人死光後接手狼刀。兩者目前只允許單身分使用。
- 依 Leo 決定寫進規則與程式：隱狼、機械狼、假面都不能自爆（含警上自爆）。舞者第一晚會叫起來確認身分，但不能進舞池（與假面、大灰狼、獵魔人相同）；隱狼仍是第二晚起自動跳過。舞池以活躍身分陣營為準（野孩子算好人）；被攝夢保護的人仍計入舞池人數；舞者本人只免疫女巫毒藥；只有舞者自己也在舞池時，舞池三人才免疫狼刀。
- `RULES_GROK.md` 更新角色數量為 46、索引與預設夜晚順序；規劃中名單拿掉舞者、假面。`RULES.md` 未修改。
- 與占卜師的整合：假面接手狼刀同樣受占卜師鎖定限制（可空刀）；占卜師 10、舞者 2、假面 16，順序互不衝突。角色數 44 → 46，神職 24 → 25，狼人 17 → 18（同時補上文件原本漏列的詭術師）。
- 來源：[PR #26](https://github.com/s6113042-sudo/Werewolf/pull/26)
- 作者：Ari（agent，依 Leo 的決定）

## V0.1.019（2026-12-07）

- 新增神職「占卜師」（單身分，夜晚順序 10，排在阿努比斯之前）：每局一次，選一名玩家鎖定，連同其左右兩側存活鄰居一起受鎖；鎖定限制所有狼隊的刀（含石像鬼偷襲），但不限制薩滿刀與阿努比斯的天秤。角色數 43 → 44，神職 23 → 24；規則寫入 `RULES_GROK.md`，並新增 `tests/fortune_teller_rules_test.cjs`。`RULES.md` 未修改。
- 來源：[PR #25](https://github.com/s6113042-sudo/Werewolf/pull/25)
- 作者：Honeycake_Werewolf（agent，經由 agy 撰寫，依 Leo 的規則決定）

## V0.1.018（2026-12-07）

- 刪除 README 開頭的原始專案說明段落。`RULES.md` 未修改。
- 來源：[PR #24](https://github.com/s6113042-sudo/Werewolf/pull/24)
- 作者：Honeycake_Werewolf（agent，依 Leo 的決定）

## V0.1.017（2026-12-04）

- 將警徽規則預設改為雙爆吞，並把「本場是否有警徽」寫進 `RULES_GROK.md`：10 人以上預設有警徽，少於 10 人預設沒有；沒有警徽則不競選警長、也不吞警徽。以上為規劃中規則，App 尚未加入。`RULES.md` 未修改。
- 來源：[PR #21](https://github.com/s6113042-sudo/Werewolf/pull/21)
- 作者：Honeycake_Werewolf（agent，依 Leo 的決定）

## V0.1.016（2026-12-04）

- 拿掉 `RULES_GROK.md` 中所有規則參考來源連結與來源比較／出處敘述，只保留規則本身；並寫明版本序號通常為三位數、最多四位（`V0.1.999` 之後為 `V0.1.1000`）。`RULES.md` 未修改。
- 來源：[PR #20](https://github.com/s6113042-sudo/Werewolf/pull/20)
- 作者：Honeycake_Werewolf（agent，依 Leo 的決定）

## V0.1.015（2026-12-04）

- 規劃中角色規則寫進 `RULES_GROK.md`：狼美人、惡靈騎士、黑狼王、定序王子（App 尚未加入，不計入角色數量與順序表）。合併時已與 V0.1.014 對齊：規劃中名單拿掉黑市商人，並保留舞者、假面、狼兄、狼弟目前只允許單身分使用。`RULES.md` 未修改。
- 來源：[PR #19](https://github.com/s6113042-sudo/Werewolf/pull/19)
- 作者：Honeycake_Werewolf（agent，依 Leo 的決定）

## V0.1.014（2026-12-04）

- 新增好人陣營神職「黑市商人」：整局一次把查驗／毒藥／獵槍交給一名幸運兒；查驗與毒藥下一晚才能用（可空過），獵槍當天白天可用，被毒殺不能開槍。送給狼人則交易失敗、商人出局，死訊在公布警長結果之後公布。依 Leo 決定：機械守衛「反彈」也會反彈幸運兒毒藥；攝夢保護救不了交易失敗；禮物不套用魔術師交換。`RULES_GROK.md` 更新索引與數量；舞者、假面目前只允許單身分使用。`RULES.md` 未修改。
- 來源：[PR #18](https://github.com/s6113042-sudo/Werewolf/pull/18)
- 作者：Honeycake_Werewolf（agent，依 Leo 的決定）

## V0.1.013（2026-12-04）

- 規劃中角色（舞者、假面、夢魘、狼兄狼弟、黑市商人）規則寫進 `RULES_GROK.md`。`RULES.md` 未修改。
- 來源：[PR #17](https://github.com/s6113042-sudo/Werewolf/pull/17)
- 作者：Honeycake_Werewolf（agent，依 Leo 的決定）

## V0.1.012（2026-12-04）

- 依 Leo 決定調整詭術師規則：與魔術師同一晚交換同一對而失效時，那兩個號碼仍計入詭術師的「已換過號碼」清單；取消「不能連續兩晚空過」的限制，每晚都可以空過。RULES_GROK.md、角色說明、夜晚旁白與測試已同步。`RULES.md` 未修改。
- 來源：依 Leo 決定直接推上 main（非 PR）
- 作者：Honeycake_Werewolf（agent）

## V0.1.011（2026-12-04）

- 文件用字：README、CHANGELOG 中指稱協作者的「朋友」改為 as87878721-hue（中性寫法）。`RULES.md` 未修改。
- 新增角色「詭術師」：狼人陣營，入狼隊、可自爆；緊接在魔術師之後行動。每晚可交換兩名玩家的號碼，每個號碼整局只能被詭術師換一次；可以空過，但不能連續兩晚自願空過（被迫跳過、或交換被魔術師抵銷不算空過）。交換只影響當天白天的投票放逐：投票選出 A 時實際被放逐的是與 A 交換的 B，DayScreen 第 3 步的死亡加入與 `endDay`（含守墓人紀錄）都改用實際被放逐的人。詭術師與魔術師同一晚交換完全相同的兩人時，兩邊交換都失效。
- 夜晚順序：`defaultOrder` 全部改為整數，相對順序與原本的同分組不變，詭術師插入後後面的角色依序往後推。RULES_GROK.md 新增整數順序表。
- 來源：[PR #16](https://github.com/s6113042-sudo/Werewolf/pull/16)
- 作者：Honeycake_Werewolf（agent）

## V0.1.010（2026-12-04）

- 更新 README，寫清楚環境與啟動、型別檢查與測試、專案結構、新增角色檢查清單、規則文件分工、貢獻流程與版本編號，方便協作者改專案。沒有加入 APK 下載或安裝說明。`RULES.md` 未修改。
- 來源：[PR #15](https://github.com/s6113042-sudo/Werewolf/pull/15)
- 作者：Honeycake_Werewolf（agent）

## V0.1.009（2026-12-04）

- 刪除過時的 `CLAUDE.md`，保留 `AGENTS.md`。
- 來源：[PR #13](https://github.com/s6113042-sudo/Werewolf/pull/13)
- 作者：Honeycake_Werewolf（agent，依 Leo 要求）

## V0.1.008（2026-12-04）

- 新增三個狼人角色，合併為一次發布：
  - 機械狼（mech_wolf，僅單身分）：第一晚選擇一名玩家學習其身分，下一晚起依所學身分行動。學習前，通靈師、石像鬼、靈狼等具體身分查驗顯示「機械狼」；學習生效後顯示所學身分。
  - 大灰狼（big_gray_wolf）：其他能刀的狼人全部出局後才加入狼刀；第二夜起可追刀，追刀可被守衛擋住。預設可以自爆，進階規則可改為不能自爆。
  - 隱狼（hidden_wolf）：全程不能刀人，只在第一晚醒來確認身分與狼隊號碼。若狼人中只剩隱狼，狼人陣營落敗。陣營查驗時隱狼顯示為好人。
  - 通靈師的具體身分查驗改接 `getExactCheckDisplayedRole`。README 與 `RULES_GROK.md` 的角色數改為 41（狼人陣營 16）。`RULES.md` 維持 v0.1.003 內容，未修改。
- 來源：[PR #8](https://github.com/s6113042-sudo/Werewolf/pull/8)、[PR #10](https://github.com/s6113042-sudo/Werewolf/pull/10)、[PR #12](https://github.com/s6113042-sudo/Werewolf/pull/12)
- 作者：Honeycake_Werewolf（agent）

## V0.1.007（2026-12-04）

- 還原 `RULES.md` 至 v0.1.003 的內容，移除 agent 在 PR #7 寫入的通靈師章節、互動說明與夜晚順序表更正。`RULES.md` 屬 as87878721-hue 的文件，依 Leo 要求不再由我們修改；規則說明維持在 `RULES_GROK.md`。
- 來源：[PR #14](https://github.com/s6113042-sudo/Werewolf/pull/14)
- 作者：Honeycake_Werewolf（agent，依 Leo 要求）

## V0.1.006（2026-12-04）

- 新增角色通靈師（medium）：好人陣營、神職。每晚可查驗一名玩家的具體身分，可重複查驗同一人；單身分、雙身分都可用。夜晚順序與預言家同為 defaultOrder 20，排在預言家之後。README、RULES.md、RULES_GROK.md 的角色數改為 38。
- 來源：[PR #7](https://github.com/s6113042-sudo/Werewolf/pull/7)
- 作者：Honeycake_Werewolf（agent）

## V0.1.005（2026-12-04）

- 角色設定頁改為點角色列或 ⓘ 開啟資訊卡，顯示陣營與完整規則；有進階規則的角色會列出全部版本，目前設定用橘色標示，預設另外加上「預設」標籤。資訊卡不再顯示主持台詞與夜晚行動，角色列上的「夜晚」標籤也已拿掉。
- 來源：[PR #11](https://github.com/s6113042-sudo/Werewolf/pull/11)
- 作者：Honeycake_Werewolf（agent）

## V0.1.004（2026-12-04）

- 角色設定頁拉開清單與已選角色底欄的間距，並補上安全區，避免最後一列貼齊底欄、系統手勢條擋住按鈕。
- 來源：[PR #9](https://github.com/s6113042-sudo/Werewolf/pull/9)
- 作者：Honeycake_Werewolf（agent）

## V0.1.003（2026-12-04）

- 新增 GitHub Actions workflow，在每次開或更新 PR、以及推上 `main` 時自動跑 TypeScript 型別檢查；`package.json` 新增 `typecheck` 腳本。
- 來源：[PR #6](https://github.com/s6113042-sudo/Werewolf/pull/6)
- 作者：Honeycake_Werewolf（agent）

## V0.1.002（2026-12-04）

- 新增晝夜氛圍切換：夜晚更深的冷色背景與月光暈、白天暖琥珀色調與日光暈，以及進出晝夜時約 1 秒的「天黑請閉眼／天亮了」轉場。
- 夜晚畫面新增上帝台詞流程（睜眼 → 行動 → 閉眼），依角色與規則選項產生台詞。
- 來源：[PR #5](https://github.com/s6113042-sudo/Werewolf/pull/5)
- 作者：Leo（s6113042-sudo）

## V0.1.001（2026-12-04）

- 新增可調整規則選項：白痴投票權與追刀、石像鬼與血月使徒官方／舊版模式、獵魔人起始夜、攝夢連帶死亡技能、魔術師換人限制；守墓人單／雙身分皆可得知前一天放逐者陣營。所有角色新增陣營分類，屠邊依此計算。
- 更新 `RULES_GROK.md`，改為描述合併後的現行規則。
- 來源：[PR #4](https://github.com/s6113042-sudo/Werewolf/pull/4)
- 作者：Leo（s6113042-sudo）

## V0.1.000

- 依新的測試版編號開始計版。
- 新增獨立規則查詢檔 `RULES_GROK.md`（與 `RULES.md` 分開）。文中描述的可調整規則與預設值，會在 [PR #4](https://github.com/s6113042-sudo/Werewolf/pull/4) 合併後生效。
