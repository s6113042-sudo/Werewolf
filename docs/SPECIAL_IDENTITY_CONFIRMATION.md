# 特殊確認身分階段

流程：夜晚身分切換 → 特殊確認身分 → 夜間技能操作。

`src/data/roles.ts` 的 `RoleDefinition.identityConfirmations` 為選用設定；目前所有正式角色都未啟用，因此現有對局直接跳過。不包含吸血鬼實作。

每筆需求有獨立 `id`、標題、排程與確認步驟。僅在本局配置需求角色、模式允許、排程符合且尚未完成時執行；同一需求每晚最多一次。

| 欄位 | 意義 |
| --- | --- |
| `schedule.maxTimes` | 整局完成上限；`null` 表示不限 |
| `schedule.firstNight` | 最早執行夜晚，預設 1 |
| `schedule.everyNights` | 執行間隔，預設每晚 |
| `scheduleByMode.single / dual` | 該模式使用的完整排程；未設定則使用 `schedule`，不做逐欄合併 |
| `steps[].kind: role_positions` | 逐種登記本局指定角色／神職與狼人分類的位置 |
| `steps[].kind: acknowledge` | 主持人閱讀提示後確認完成 |

設定範例（僅示範資料格式，不綁定任何正式角色）：

```ts
identityConfirmations: [{
  id: 'initial_identity',
  title: '提前確認身分',
  schedule: { maxTimes: 1 },
  scheduleByMode: { dual: { maxTimes: null } },
  steps: [{
    id: 'wake_separately',
    kind: 'role_positions',
    prompt: '分別叫醒並確認身分，不發動技能',
    categories: ['god', 'wolf'],
  }],
}]
```

`role_positions` 也可用 `roleIds` 明列角色；同時設定分類與清單時取聯集。未配置的角色及額外標記不產生步驟。沒有任何有效步驟的需求會跳過。

確認只登記當前生效牌，不能指定已出局玩家、覆寫其他已知角色或預先登記未生效下牌。雙身分目前沒有該角色生效牌時，可提交空名單。整筆需求完成後才原子寫入；輸入不完整、角色超量或同牌衝突時整筆拒絕。

完成紀錄存於 `identityConfirmationHistory`，獨立於技能行動與技能資源。待確認階段無法提交技能。回溯至夜晚第一步會一併還原登記結果及次數；新局會清空。資料保存沿用專案現有狀態儲存方式。

新增不同確認方式時，需同步擴充型別、排程展開、畫面及儲存驗證；不可把確認直接當成技能行動。

驗證：`npm test`、`npm run typecheck`。開啟本機 8089 Metro 後，可執行 `node tests/identity-ui-smoke.cjs`；它僅在測試頁面注入臨時角色設定，不修改正式角色規則。

上述範例為單身分整局一次、雙身分每晚一次；同一晚完成後不會重複執行，回溯仍可還原。滑瓢鬼已確認採此頻率，但尚未加入正式角色實作。
