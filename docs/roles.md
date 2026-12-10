# 角色共通規格（整合版）

來源：src/data/roles.ts。共 63 個可配置角色。進階規則可能改變部分角色的實際行為，請一併參考設定與程式。

|角色|ID|陣營|神民分類|查驗|見面|雙身分|描述|
|---|---|---|---|---|---|---|---|
|滑瓢鬼|nurarihyon|wolf|wolf|wolf|meets|none|開局隨機取代不同神職牌並移除滑瓢鬼本牌，每張增加一張配置牌。被取代神職保留技能，但陣營、查驗與屠邊皆狼，默認見面；取代永久綁定牌，雙身分僅生效牌適用。|
|盜賊|thief|conditional|conditional|conditional|none|upper_only|上卡專屬。首夜從兩張候選牌選一張，主持人登記選擇與未選擇的角色；有狼人必選狼人，當晚以新角色生效。|
|夢魘|nightmare|wolf|wolf|wolf|meets|none|狼人陣營。盜賊之後單獨睜眼恐懼一名玩家（不可選自己、不可連續兩晚同一人、可空過）：被恐懼的神職當晚技能失效、被恐懼的獵人當夜死亡不能開槍、被恐懼的靈狼／機械狼學到的神技能當晚失效、被恐懼的是狼人則當晚集體狼刀空刀（但狼弟覺醒刀、機械狼穿盾刀、大灰狼追刀、天狗刀、靈狼刀、火狼代刀等單獨刀仍可用）。入狼隊與狼隊一起刀人；不能自爆、不能自刀，且不能成為狼刀目標。|
|丘比特|cupid|neutral|conditional|good|none|none|第一晚連結兩名玩家為戀人，戀人同生共死|
|金寶寶|golden_baby|village|villager|good|none|none|兩張身分牌皆為平民或野孩子時觸發；狼人勝利條件為殺死所有金寶寶|
|木乃伊|mummy|wolf|wolf|wolf|separate|none|選擇尚未選過且夜晚排序在自己之後的神職種類，使其技能僅當晚失效。永久保留已選種類紀錄，同一種類不可再選。|
|舞者|dancer|village|god|good|none|single_only|神職（僅單身分）。第二晚起每晚必須讓 3 名存活玩家進舞池（不能空舞、不能只選 1–2 人）；舞池內陣營不同時，人數較少的陣營全部死亡（守衛與解藥救不了；仍受攝夢／科學怪人免疫，但被攝夢保護的人仍計入舞池人數），三人同陣營則無人死。每名玩家整局只能進一次舞池；場上符合條件的存活玩家不足 3 人時，該晚由 App 直接跳過。只有舞者本人也在舞池的那一晚，舞池三人免疫狼刀（只擋狼刀，不擋舞池判定造成的死亡）；舞者本人免疫女巫毒藥（其他來源的毒藥不在此免疫範圍）。|
|魔術師|magician|village|god|good|none|none|神職。每晚選擇兩名玩家（如5號和7號）互換為技能目標；當夜所有針對A號的技能改為影響B號，反之亦然。不可再次選擇自己已交換過的身分牌。|
|太陽騎士|sun_knight|village|god|good|none|single_only|每晚可照耀一名存活玩家（可自己），已照耀者整局不可再選。耀斑永久；當晚狼隊主動技能不能指定照耀者，按交換後實際目標判定。存活狼全有耀斑則自己死亡；存活非狼全有耀斑則好人特殊勝利，死亡後效果保留。|
|詭術師|trickster|wolf|wolf|wolf|meets|none|狼人陣營。入狼隊，可自爆。緊接在魔術師之後行動：每晚可交換兩名玩家的號碼，每個號碼整局只能被詭術師換一次（與魔術師同一晚交換同一對而失效時，這兩個號碼仍算已換過）。每晚都可以空過。交換只影響當天白天投票放逐：若 A、B 被交換且 A 被投票，實際被放逐的是 B。與魔術師同一晚交換完全相同的兩人時，兩邊交換都失效。|
|攝夢人|dreamwalker|village|god|good|none|none|每晚選擇一名其他玩家夢遊，使其免疫當晚死亡（非免疫技能）；攝夢人僅夜間死亡時帶走當晚目標，白天死亡不連帶目標。|
|薩滿|shaman|village|god|good|none|single_only|單身分限定。白天放逐狼人則成為薩滿刀；放逐好人則成為薩滿盾；無放逐則無效。|
|守衛|guard|village|god|good|none|none|每晚守護一名玩家，被守護者當晚免疫狼人攻擊|
|小丑|clown|village|god|good|none|single_only|每晚選0至3名存活玩家入團（可自己、可連選），每人壓力減一最低零，優先於愧疚處決。狼隊得知名單，有人入團只能刀其中；無人則自由刀。入團者過半為狼人，自己受技能傷害死亡。|
|血月使徒|blood_moon|wolf|wolf|wolf|meets|none|每晚可發動技能。發動後隔日清晨公開平安夜，並在有訓熊師時公開熊沒有叫；真實夜晚資訊與夜晚死亡延後至放逐後結算，白天資訊與死亡不受影響。|
|烏鴉|crow|wolf|wolf|wolf|meets|none|每晚環繞一名玩家，被環繞者次日放逐階段無法被投票|
|變形怪|shapeshifter|wolf|wolf|wolf|meets|lower_only|狼人陣營。強制放第二張（下牌）；上牌死亡且完成身分切換後才啟用，之後與狼人一同睜眼並參與共同狼刀。|
|占卜師|fortune_teller|village|god|good|none|single_only|單身分限定。神職。整局一次，夜晚可選擇一名存活玩家（可選自己），該玩家與其左右存活鄰座當晚被「鎖定」，狼人陣營當晚的刀（狼刀、追刀、天狗刀等）只能對鎖定圈內的玩家生效；薩滿刀與阿努比斯天秤不受限（不提供任何查驗情報）。|
|阿努比斯|anubis|wolf|wolf|wolf|separate|none|狼人陣營。每晚選擇兩名玩家放上天秤，若一端為狼人（含野孩子）一端為好人則好人死亡；已上過天平者不可再選|
|白狼王|white_wolf|wolf|wolf|wolf|meets|none|白天可自爆並帶走一名玩家；帶走造成的死亡會繼續結算後續死訊|
|天狗|tengu|wolf|wolf|wolf|separate|none|原本不見面；所有狼隊友死亡後加入狼隊並取得一般狼刀。加入當晚額外一刀，之後不再有額外刀；出局後投票結果不公開。|
|石像鬼|gargoyle|wolf|wolf|wolf|meets|none|每晚可偷襲一名玩家，若對方為神職則該玩家死亡|
|科學怪人|frankenstein|wolf|wolf|wolf|meets|none|狼人陣營。每晚睜眼確認身分；免疫夜間所有傷害；加票功能暫不實作。|
|吸血鬼|vampire|wolf|wolf|wolf|separate|single_only|每晚入夜重設渴血，可吸血一次；吸到未虛弱神職重置本晚次數。虛弱目標再次被吸血產生致死效果；其他目標永久虛弱。最後一次吸血決定狀態：正常時夜間不死；渴血時狼刀、毒藥、查驗、照耀會致死，狼刀同吃解藥可存活。照耀先後死亡時點待確認。|
|靈狼|spirit_wolf|wolf|wolf|wolf|separate|single_only|單身分限定。不可模仿自爆出局的狼人；模仿狼人於自身回合擊殺。原本不見面，所有狼隊友死亡後加入狼隊，取得一般狼刀。|
|火狼|fire_wolf|wolf|wolf|wolf|separate|none|一次技能將神職的當前活躍牌燒成平民；非神職不受影響。發動技能後由不見面轉為見面，取得一般狼刀。|
|隱狼|hidden_wolf|wolf|wolf|good|separate|none|獨狼，不入狼隊刀人，全程沒有刀，不能自爆。開局起知道狼隊友號碼，狼隊友不知道隱狼是誰。預言家查驗顯示好人；鄰座的訓熊師不會因此叫。若場上只剩隱狼（沒有其他能刀的狼人），狼人陣營失敗、好人獲勝。屠邊時仍算狼人。|
|假面|mask|wolf|wolf|wolf|separate|single_only|狼人陣營（僅單身分）。第二晚起，在舞者之後、狼隊之前單獨睜眼：可詢問一名玩家是否在舞池，再給一名玩家面具（兩者可不同人、可空過、面具可給自己；不能連續兩晚查驗或給面具同一人）。面具只翻轉目標在舞池裡的陣營判定，只對當晚舞池有效，不改變預言家、通靈師等夜晚查驗結果。不入狼隊、不可自爆；其他能刀的狼人死光後接手狼刀。免疫女巫毒藥。|
|狼兄|wolf_elder|wolf|wolf|wolf|meets|single_only|狼人陣營。與狼弟成對出現（僅單身分）。第一晚與狼弟互認，之後入狼隊與狼隊一起刀人；可自刀、不能自爆；預言家查驗顯示狼人。|
|狼人|werewolf|wolf|wolf|wolf|meets|none|每晚共同選擇一名玩家殺害|
|愧疚|guilt|wolf|wolf|wolf|meets|single_only|每晚二選一：標記一名尚未被標記的無辜之人，或以技能刀處決指定者中壓力至少二層者。僅成功放逐該標記者的投票者加一壓力；標記永久。|
|狼弟|wolf_younger|wolf|wolf|conditional|separate|single_only|狼人陣營。與狼兄成對出現（僅單身分）。狼兄在世時不參與狼刀；狼兄出局後覺醒，獲得一次單獨覺醒刀（可空過；解藥可救、穿守衛盾），之後入隊與狼隊一起刀人；可自刀、不能自爆。狼兄死亡前陣營查驗顯示好人，覺醒後顯示狼人（騎士、獵魔人、守墓人仍依真實身分視為狼人）。|
|機械狼|mech_wolf|wolf|wolf|wolf|separate|single_only|單身分限定。不與狼隊見面、不能自爆；整局限一次，任一夜可學習一名其他存活玩家並得知其身分，技能下一晚起生效（預言家：查陣營；通靈師：查具體身分；女巫：一瓶毒藥；獵人：死亡時帶人；守衛：每晚守護、擋狼刀並擋毒或反彈毒；狼人陣營：一次穿盾刀；其他：無技能）。普通狼人全部出局後接手狼刀。|
|重度變異的漁民|fisher_heavy|wolf|wolf|wolf|separate|single_only|未轉化漁民先共同討論；第1晚固定轉化，死亡不跳順位。轉化永久，當晚起獨立半刀，不見面且不知道彼此目標；血量跨天累積，0血亦死亡。|
|中度變異的漁民|fisher_medium|wolf|wolf|wolf|separate|single_only|未轉化漁民先共同討論；第2晚固定轉化，死亡不跳順位。轉化永久，當晚起獨立半刀，不見面且不知道彼此目標；血量跨天累積，0血亦死亡。|
|輕度變異的漁民|fisher_light|wolf|wolf|wolf|separate|single_only|未轉化漁民先共同討論；第3晚固定轉化，死亡不跳順位。轉化永久，當晚起獨立半刀，不見面且不知道彼此目標；血量跨天累積，0血亦死亡。|
|健康的漁民|fisher_healthy|wolf|wolf|wolf|separate|single_only|未轉化漁民先共同討論；第4晚固定轉化，死亡不跳順位。轉化永久，當晚起獨立半刀，不見面且不知道彼此目標；血量跨天累積，0血亦死亡。|
|老漁夫|old_fisherman|village|god|good|none|single_only|漁民轉化後、死亡判定前，偵測最近存活漁人方向；死亡座位不計距離。順時針、逆時針或等距；沒有存活漁人回報等距。|
|大灰狼|big_gray_wolf|wolf|wolf|wolf|separate|none|獨狼，不入狼隊刀人。首夜與小狼互認後閉眼；之後單獨睜眼並得知狼隊號碼。第二夜起整局限一次追刀，女巫看不到刀口（守衛可守）。其他狼人全部出局後，改為加入狼隊刀人。預設可自爆（可在進階規則改為不能自爆）。|
|疫醫|plague_doctor|village|god|good|none|single_only|每晚可治療一名存活玩家0.5血，可自救，不可連續治療同一人；狼刀、治療、死亡依序結算，最多1血。|
|女巫|witch|village|god|good|none|none|擁有一瓶解藥和一瓶毒藥，各只能使用一次|
|野孩子|wild_child|village|villager|wolf|none|none|外觀為平民；預言家查驗結果為狼人陣營|
|守墓人|gravedigger|village|god|good|none|none|神職。每晚得知前一天被票逐者目前活躍牌的陣營；若該玩家已完全出局則不收到資訊。|
|訓熊師|bear_tamer|village|god|good|none|none|神職。每晚確認左右最近存活鄰座的當前角色是否為狼人陣營（野孩子計為狼），次日公布熊叫或沒叫。玩家號碼成圓形，死亡玩家順延。血月發動時延後宣布。|
|預言家|seer|village|god|good|none|none|每晚查驗一名玩家，得知其是否為狼人陣營|
|通靈師|medium|village|god|good|none|none|神職。每晚查驗一名其他玩家的具體身分（不是只查陣營），可以重複查驗同一人。野孩子顯示為「野孩子」；雙身分顯示當前活躍角色牌。|
|奴隸販子|slave_trader|village|god|good|none|single_only|單身分限定。夜晚奴隸販子死亡時，由最早成為奴隸且仍存活的玩家替死。|
|毒師|poisoner|village|god|good|none|single_only|整局一瓶毒藥，與女巫毒藥相同，立即致死效果於夜間結算處理。|
|獵魔人|witch_hunter|village|god|good|none|none|每晚狩獵一名玩家，對方為狼人則死亡，否則獵魔人自己死亡|
|僧侶|monk|village|god|good|none|none|僧侶本身無夜晚技能；盲人武士技能一會依僧侶當天投票目標結算。|
|盲人武士|blind_swordsman|village|god|good|none|none|技能一依僧侶白天投票目標擊殺；技能二在無僧侶在場時可擊殺一名玩家，若僧侶在場則自殺。|
|探險家|explorer|village|god|good|none|none|每天晚上得知離自己最近的狼在順時針或逆時針；距離相同或沒有狼時得到未知。|
|神射手|sharpshooter|village|god|good|none|lower_only|神職。強制放第二張（下牌）。每晚可選擇發動技能（一次性）；確定死亡時可得知所有預言家驗狼玩家位置並擊殺任意一人。|
|狼王|wolf_king|wolf|wolf|wolf|meets|none|死亡時可帶走一名玩家；被女巫毒死則無法發動|
|黑市商人|black_market|village|god|good|none|none|神職。整局一次，在夜晚把「查驗」「毒藥」「獵槍」三選一交給一名玩家（幸運兒）。不能給自己；還沒送出前，每晚都可以先不送。查驗和毒藥要到下一晚才能用，也可以空過；獵槍當天白天就可以用，拿到獵槍的玩家被毒殺不能開槍。若把禮物交給狼人，交易失敗，對方拿不到技能，黑市商人出局，這筆死訊在公布警長結果之後才公布。|
|獵人|hunter|village|god|good|none|none|死亡時可開槍帶走一名玩家；被女巫毒死則無法開槍|
|劊子手|executioner|village|god|good|none|single_only|每次放逐公布票型後，可將場上所有玩家的票改投自己指定的目標。投票結果頁須提醒主持人確認是否發動。|
|主教|bishop|village|god|good|none|none|死亡時查驗一名角色並公布身份，被查驗者繼承此技能|
|老流氓|old_rogue|village|god|good|none|none|可在競選警長及投票以外的階段自爆並發表遺言|
|白痴|idiot|village|god|good|none|none|被投票出局時翻牌存活，不失去投票權；再次被票逐則死亡|
|騎士|knight|village|god|good|none|none|神職。白天非上警或投票階段，可翻牌發動一次決鬥：對方為狼隊 → 對方死亡並直接進入夜晚；對方為好人 → 騎士死亡，遊戲繼續。|
|定序王子|sequence_prince|village|god|good|none|none|神職。場上有定序王子時，放逐投票後、確定結果前，先檢查並給他發動機會：可翻開角色牌發動技能，讓時間回到這次投票前並重新投票；重投前定序王子可額外發言一次，額外發言期間只有定序王子多講一次（不是整輪重來），狼隊與老流氓不可自爆、騎士不能使用技能。整局只能發動一次，而且必須翻牌。平票後的第二輪投票與警長投票不能發動；流票可以發動（同屬第一輪）。不發動就保留到之後的白天，不算用掉技能。被放逐的王子自己也能發動（此時遊戲還沒結束），翻開角色牌只代表身分、不代表死亡，不會觸發死亡技能；若為警長仍保留警徽（不移交、不撕毀）。單身分、雙身分都可用。|
|村民|villager|village|villager|good|none|none|沒有特殊能力的好人|
