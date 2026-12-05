# 介面一致性修正

2026-12-04

新舊角色與特殊確認身分共用 `NightPage`、`PlayerButton`、原夜間樣式與首頁／主持工具標頭。選人保持每列四人（超過12人則五人）、相同方格尺寸與選取提示；技能內容可捲動，完成按鈕固定在底部。

新板白天保留分批死亡引擎，顯示改用原白天的進度條、標頭、玩家方格及底部確認區。單身分不顯示上牌、下牌或未知下牌。日間技能、最終票型與補登身分分別按需展開；返回先退出目前操作，再回上一階段。血量與壓力改為玩家可讀的格式。

沒有更動角色規則；吸血鬼先被照耀後轉正常的既有待確認事項仍保留。

驗證：

- `npm test`：118項規則回歸。
- `npm run typecheck`。
- `node tests/interface-consistency.cjs`：390×844畫面、新舊角色格子同尺寸、每列四人、單身分無上下牌文字、每個操作僅一組玩家格、主持工具返回。
- `node tests/new-roles-ui-smoke.cjs`：三個新板的進夜、技能、白天與下一晚。
- `node tests/replacement-ui-smoke.cjs`：滑瓢鬼提前確認、查驗、女巫用藥。
- `node tests/dual-ui-smoke.cjs`：原雙身分、血月及日死優先三種流程。

目視檢查影像位於 `outputs/interface-consistency/`。未執行Android／iOS真機安裝驗證；此次發佈供手機瀏覽器測試。
