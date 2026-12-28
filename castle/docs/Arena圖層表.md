# Arena 圖層表

> 由 `npm run docs` 從 show/content.js 產生，不要手改；要改內容請改 content.js。

在 Arena 裡照這張表建 composition：**圖層編號由下往上**，每個圖層的格子（clip）從第 1 格開始放。程式送 `connect` 點亮某一格、送 `clear` 清空圖層。

- 每個圖層裡的圖互斥（同一時間最多亮一格）。
- 每一格的圖檔：牆面在 `art/arena/<名稱>.png`、地板在 `art/floor/<名稱>.png`（打包後是 zip 裡的 `clips/`），名稱就是表上括號裡的英文。（影片例外：牆面 trans1／trans2／gateOpen／gateEnter 是 .mp4，地板 arrow_on／arrowL_on／arrowR_on 是 HAP Alpha .mov，透明背景、循環播放）
- 都是 2048×2048 透明背景 PNG，混合模式用 Alpha，不透明度 100%。
- 步驟見 [部署清單](部署清單.md)。
- tone 圖層的不透明度由程式控制（變暗、變紅的程度）。

## wall（牆面）

| 圖層 | 名稱 | 格子 |
|---|---|---|
| 1 | sky | 1. 鐘塔窗外：夜空（鐘塔-原本背景）（`night`）<br>2. 鐘塔窗外：黎明（好結局）（`dawnSky`）<br>3. 鐘塔窗外：失火（壞結局）（`fireSky`） |
| 2 | bg | 1. 背景：莊園外觀（`gate`）<br>2. 背景：大廳（`hall`）<br>3. 背景：地窖（`cellar`）<br>4. 背景：禮拜堂（`chapel`）<br>5. 背景：鐘塔（洋紅窗戶已去背）（`tower`）<br>6. trans1（`trans1`）<br>7. trans2（`trans2`）<br>8. gateOpen（`gateOpen`）<br>9. gateEnter（`gateEnter`） |
| 3 | gateDoor | 1. 半開的大門（`gateDoor`） |
| 4 | gateGlow | 1. 門縫的光（`gateGlow`） |
| 5 | woman | 1. 女人畫像（哭泣）（`woman`）<br>2. 女人畫像（安息）（`womanRest`） |
| 6 | crack | 1. 畫像玻璃裂痕（`crack`） |
| 7 | man | 1. 男人畫像（微笑）（`man`）<br>2. 男人畫像（咧笑）（`manGrin`） |
| 8 | box | 1. 八音盒（闔上）（`boxC`）<br>2. 八音盒（打開）（`boxO`） |
| 9 | wallL | 1. 左牆：完整封磚（`wallL`）<br>2. 左牆：破牆（`brokenL`） |
| 10 | wallR | 1. 右牆：完整封磚（左牆翻轉）（`wallR`）<br>2. 右牆：破牆（翻轉）（`brokenR`） |
| 11 | bricks | 1. 碎磚（左）（`bricksL`）<br>2. 碎磚（右，翻轉）（`bricksR`） |
| 12 | scratch | 1. 求救刮痕（`scratch`） |
| 13 | chain | 1. 斷鐵鏈（`chain`） |
| 14 | warm | 1. 祭壇暖光＋地面反光（`warmGlow`） |
| 15 | candle | 1. 主蠟燭與燭芯（`candle`） |
| 16 | flame | 1. 弱火苗（`flameS`）<br>2. 旺火苗（`flameB`） |
| 17 | door | 1. 門下雙腳影（`doorShadow`） |
| 18 | beast | 1. 野獸投影（`beast`） |
| 19 | bell | 1. 古鐘與鐘舌（`bell`） |
| 20 | bcrack | 1. 鐘面裂紋（`bellCrack`） |
| 21 | sym0 | 1. 磚塊符號・對（金）（`symG0`）<br>2. 磚塊符號・錯（紅）（`symR0`）<br>3. 磚塊符號・未揭曉（暗）（`symD0`） |
| 22 | sym1 | 1. 畫框符號・對（`symG1`）<br>2. 畫框符號・錯（`symR1`）<br>3. 畫框符號・未揭曉（`symD1`） |
| 23 | sym2 | 1. 蠟燭符號・對（`symG2`）<br>2. 蠟燭符號・錯（`symR2`）<br>3. 蠟燭符號・未揭曉（`symD2`） |
| 24 | qr | 1. QR code＋提醒文字（我們做，放上方 1/3）（`qr`） |
| 25 | tone | 1. 純黑（調暗用，我們做）（`dimBlack`）<br>2. 暗紅（我們做）（`redTint`）<br>3. 月光（我們做）（`moonLight`）<br>4. 暖白（我們做）（`brightTint`） |
| 26 | sub | 1. 字幕（Arena 的 Text Block，放上方 1/3 的黑色區，白字置中；文字由 interactive 用 OSC 送）（`subtitle`）<br>2. sub_01（`sub_01`）<br>3. sub_02（`sub_02`）<br>4. sub_03（`sub_03`）<br>5. sub_04（`sub_04`）<br>6. sub_05（`sub_05`）<br>7. sub_06（`sub_06`）<br>8. sub_07（`sub_07`）<br>9. sub_08（`sub_08`）<br>10. sub_09（`sub_09`）<br>11. sub_10（`sub_10`）<br>12. sub_11（`sub_11`）<br>13. sub_12（`sub_12`）<br>14. sub_13（`sub_13`）<br>15. sub_14（`sub_14`）<br>16. sub_15（`sub_15`）<br>17. sub_16（`sub_16`）<br>18. sub_17（`sub_17`）<br>19. sub_18（`sub_18`）<br>20. sub_19（`sub_19`）<br>21. sub_20（`sub_20`）<br>22. sub_21（`sub_21`）<br>23. sub_22（`sub_22`）<br>24. sub_23（`sub_23`）<br>25. sub_24（`sub_24`）<br>26. sub_25（`sub_25`）<br>27. sub_26（`sub_26`）<br>28. sub_27（`sub_27`）<br>29. sub_28（`sub_28`）<br>30. sub_29（`sub_29`）<br>31. sub_30（`sub_30`）<br>32. sub_31（`sub_31`）<br>33. sub_32（`sub_32`）<br>34. sub_33（`sub_33`）<br>35. sub_34（`sub_34`）<br>36. sub_35（`sub_35`）<br>37. sub_36（`sub_36`）<br>38. sub_37（`sub_37`）<br>39. sub_38（`sub_38`）<br>40. sub_39（`sub_39`）<br>41. sub_40（`sub_40`）<br>42. sub_41（`sub_41`）<br>43. sub_42（`sub_42`）<br>44. sub_43（`sub_43`）<br>45. sub_44（`sub_44`）<br>46. sub_45（`sub_45`）<br>47. sub_46（`sub_46`）<br>48. sub_47（`sub_47`）<br>49. sub_48（`sub_48`）<br>50. sub_49（`sub_49`）<br>51. sub_50（`sub_50`）<br>52. sub_51（`sub_51`）<br>53. sub_52（`sub_52`）<br>54. sub_53（`sub_53`）<br>55. sub_54（`sub_54`）<br>56. sub_55（`sub_55`）<br>57. sub_56（`sub_56`）<br>58. sub_57（`sub_57`）<br>59. sub_58（`sub_58`）<br>60. sub_59（`sub_59`）<br>61. sub_60（`sub_60`）<br>62. sub_61（`sub_61`）<br>63. sub_62（`sub_62`）<br>64. sub_63（`sub_63`）<br>65. sub_64（`sub_64`） |
| 27 | fx | 1. 全黑（`black`）<br>2. 全紅（驚嚇閃一下）（`redFlash`） |

## floor（地板）

| 圖層 | 名稱 | 格子 |
|---|---|---|
| 1 | floor | 1. 石板地（只亮中央一條路，兩側漸黑）（`floor`） |
| 2 | tint | 1. 暖色疊層（大廳）（`tint_hall`）<br>2. 青色疊層（地窖）（`tint_cellar`）<br>3. 冷色疊層（禮拜堂）（`tint_chapel`）<br>4. tint_tower（`tint_tower`）<br>5. tint_dawn（`tint_dawn`） |
| 3 | shadow | 1. shadow_0（`shadow_0`）<br>2. shadow_45（`shadow_45`）<br>3. shadow_90（`shadow_90`）<br>4. shadow_135（`shadow_135`）<br>5. shadow_180（`shadow_180`）<br>6. shadow_225（`shadow_225`）<br>7. shadow_270（`shadow_270`）<br>8. shadow_315（`shadow_315`） |
| 4 | arrowF | 1. 箭頭・暗（`arrow_dim`）<br>2. 箭頭・亮（`arrow_on`）<br>3. 箭頭・金（`arrow_gold`）<br>4. 箭頭・紅（`arrow_red`） |
| 5 | arrowL | 1. arrowL_dim（`arrowL_dim`）<br>2. arrowL_on（`arrowL_on`）<br>3. arrowL_gold（`arrowL_gold`）<br>4. arrowL_red（`arrowL_red`） |
| 6 | arrowR | 1. arrowR_dim（`arrowR_dim`）<br>2. arrowR_on（`arrowR_on`）<br>3. arrowR_gold（`arrowR_gold`）<br>4. arrowR_red（`arrowR_red`） |
| 7 | fx | 1. 全黑（`black`）<br>2. 全紅（`red`） |

- 地板的影子：圖放在正前方邊緣，程式旋轉整個 shadow 圖層，讓影子繞著觀眾移動（0° 前、90° 右）。
- 箭頭三個圖層各自轉好方向（前、左、右），四格是同一個箭頭的四種顏色。
