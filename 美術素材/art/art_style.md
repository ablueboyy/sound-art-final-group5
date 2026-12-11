# 古堡遊戲｜美術風格規範 V1.0

> 基準：對話中最後確認的大廳母圖。適用於莊園大門、大廳、地窖、禮拜堂、鐘樓。

## 1. 核心概念

夢核（Dreamcore）為主，怪核（Weirdcore）、閾限空間（Liminal Space）、密集恐懼與心理恐怖為輔。畫面介於第一人稱恐怖遊戲與現實記憶之間，不是精緻插畫，也不是完全寫實的攝影。

十九世紀富豪古堡曾經失火。偵探彷彿回到失火當晚，但某個未知存在刻意將現場復原，掩蓋秘密。家具完整、排列工整，卻留有煙垢、焦痕與不合理的材質變異。復原不是修繕，而是對原貌的錯誤模仿，形成空間的偽人感。

**遠看正常，近看異常，仔細觀察才感到噁心。** 不依賴怪物、血腥或突發驚嚇。

## 2. 參考與建築語彙

- 《鬼店》：中央透視、重複圖案、空間壓迫。
- 《布達佩斯大飯店》：精準對稱與受控色彩；不沿用其可愛、明亮或童話感。
- 低保真第一人稱恐怖遊戲、夢核與怪核影像：視野暗化、模糊的現實感。
- 不採用《魷魚遊戲》的色彩及造型語彙。
- 英式哥德復興建築（English Gothic Revival）：尖拱、石砌結構、細長窗格、垂直比例。
- 維多利亞美學運動（Victorian Aesthetic Movement）：深色木作、植物紋壁紙、雕花、織品；控制裝飾量，保留空曠感，避免宮殿式華麗。

## 3. 色彩

| 用途 | 色名 | 色碼 |
|---|---|---|
| 主色 | 深黑綠 | #10120E |
| 主色 | 陰鬱墨綠 | #263328 |
| 主色 | 混濁橄欖綠 | #51591E |
| 主色 | 病態黃綠 | #A6A12D |
| 輔色 | 冷調青綠 | #365B54 |
| 輔色 | 老舊米灰 | #796F57 |
| 輔色 | 鏽蝕棕紅 | #63382B |
| 輔色 | 蒼白灰綠 | #B4B9A3 |
| UI 暗部 | 純黑 | #000000 |

以上沿用先前確認的參考色盤，並非母圖精確取色。中央亮區可有較高彩度的病態黃綠光；向外沉入墨綠與炭黑。酒紅用於完整的窗簾、地毯等局部物件。避免亮金色主導、多色霓虹及均勻高彩度。

## 4. 畫布、構圖與 UI 安全區

- 固定 1:1，目標 2048 × 2048 px；生成工具未必直接提供此解析度，交付前須確認。
- 第一人稱正面平視，鏡頭固定於建築中軸；嚴格左右對稱、一點透視。
- 誇張超廣角、魚眼般的空間膨脹與邊緣變形，近物過大、遠物縮小；主要結構仍朝同一消失點收束。
- 所有重要場景物件集中在下方 2/3；消失點保持水平居中，垂直位置可隨下移構圖調整，不強制位於整張圖幾何中心。
- 上方 1/3 預留 UI 與提示詞：頂端純黑，往下柔和過渡至場景；以黑色不透明度由頂端 100% 至下方約 1/3 處 0% 為製作基準，可將暗化延伸至更下方以貼近母圖。不可出現硬切線、亮燈或重要線索干擾文字。
- 四周另有寬而柔的黑色暗角，畫面中心與下方保持可探索性。不直接生成 UI、文字、游標或人物。

## 5. 光影與影像質感

低調照明、局部病態黃綠光、深陰影、柔和高光溢出。少量薄霧及空氣散射即可，不能遮蔽線索。沿用細微底片顆粒、低保真質感與輕微柔焦；避免銳利的數位渲染、厚霧、精緻油畫感、華麗電影打光。畫面應像玩家正在觀看一個可進入的空間。

## 6. 完整性與異常材質

### 偽復原原則（硬性規範）

家具、窗簾、地毯、鏡子、窗戶、畫框及其他道具均保持完整，不可破裂、撕碎、缺角、倒塌或燒掉半截。允許煙垢、污漬、表面焦痕、變色、灰塵及異常紋理；壁爐可有灰燼。火災痕跡存在，但不得破壞物件輪廓。無明火。未知的復原者只透過環境暗示，不直接出現手或人物。

### AI 幻覺與密集恐懼

大量運用於壁紙、石材、木紋、建築紋飾與織品的局部組織。參考 AI 食物影像中不自然的環狀顆粒、密集孔洞、黏連與錯誤重複，而非把食物放進場景。

- 正常植物紋逐漸變成大小不一、彼此嵌套的孔洞與顆粒。
- 石面、焦痕與雕紋出現類似蜂巢、種莢或有機組織的錯誤結構。
- 材質異化可廣泛分布，但遠看仍應讀作正常裝潢；細看才辨認出不合理的組織。
- 避免直接畫出眼睛、臉孔、血肉、怪物或把所有表面變成均勻的大孔洞。以不自然的模仿、比例及材質引發類似恐怖谷與厭惡的感受，不保證每位玩家都會有相同反應。

## 7. 場景規範

### 大廳（Grand Hall）｜正式風格母圖

挑高空間、中央壁爐與灰燼、上方完整但沾煙垢的大鏡子；左右各一個等高等大的空畫框。兩側高窗與完整暗紅窗簾；左右前景各一張相同雕花木桌，桌面空置，左桌預留八音盒互動位置。完整酒紅地毯可有焦痕與污漬。壁面保留異常侵蝕，整體保持對稱。不得沿用早期版本的破布、殘缺地毯或已放置的八音盒。

### 其他場景（待個別設計）

| 場景 | 英文名稱 | 共用方向 |
|---|---|---|
| 莊園大門 | Manor Gate | 沿用哥德復興外部建築、中央軸線與暗化 |
| 地窖 | Cellar | 沿用石材、異常侵蝕與第一人稱空間感 |
| 禮拜堂 | Chapel | 沿用尖拱、對稱及重複紋飾 |
| 鐘樓 | Bell Tower | 沿用誇張透視與垂直建築比例 |

其他四景的具體物件、配色及謎題尚未確認，不視為正式設定。

## 8. 共用英文 Master Prompt

```text
Square first-person environmental background for a dreamcore psychological horror detective game, suspended between a real place and an uncanny low-fidelity video game memory. A nineteenth-century wealthy English castle after a historical fire, mysteriously restored by an unseen presence attempting to conceal a secret. English Gothic Revival architecture and restrained Victorian Aesthetic Movement interiors, pointed arches, stonework, dark carved wood, botanical wallpaper and patterned textiles. Empty, quiet, spacious, unnaturally orderly, not ornate fantasy concept art.

All furniture, curtains, carpets, mirrors, windows, frames and props are structurally intact and carefully restored to their original shapes. Only surface soot, smoke stains, scorch marks, discoloration and subtle ash remain. The restoration feels like an imperfect imitation of reality.

Strict frontal first-person eye-level view, camera on the central architectural axis, obsessive bilateral symmetry, single central horizontal vanishing point, exaggerated ultra-wide fisheye-like spatial expansion, dramatic foreground scale and receding depth. Concentrate all important environmental objects within the lower two-thirds of the square composition. Reserve the upper third for game UI: pure black at the top, smoothly feathering downward into the environment, with no bright objects or important clues in the UI area. Heavy soft peripheral black vignette, no hard borders.

Near-black green, dark moss green, murky olive and sickly yellow-green illumination, restrained burgundy textile accents, saturated light concentrated in the visible central region and fading into charcoal darkness. Low-key lighting, minimal atmospheric haze, soft highlight halation, subtle analog grain, slightly blurred low-fidelity texture, believable spatial presence without polished photorealism or painterly illustration.

Integrate widespread but locally clustered uncanny material mutations into ordinary botanical wallpaper, stone, wood grain, architectural ornament and textile patterns: irregular nested pores, densely packed ring-shaped granules, fused repetitive organic structures and subtly impossible textures. Normal-looking from a distance, viscerally repulsive upon close inspection. Controlled AI-like material hallucinations rather than obvious horror symbols. No visible entities. Preserve readable environmental clues.

Square 1:1, target 2048 x 2048 pixels, full-bleed background, no UI, no text, no watermark. Match the approved grand hall reference image in visual language, darkness, perspective and material treatment.
```

## 9. 共用排除指令

```text
Avoid cute or playful aesthetics, Squid Game aesthetics, bright cheerful colors, ornate fantasy illustration, glossy CGI, excessive gold ornament, hyperrealistic photography, excessive sharpness, thick fog, flat lighting, uniform saturation, neon cyberpunk, visible monsters, human figures, literal eyes or faces in patterns, gore, active flames, destroyed furniture, torn curtains, ripped carpets, broken mirrors, shattered windows, missing furniture parts, collapsed architecture, excessive debris, off-axis camera, asymmetrical layout, uncontrolled distortion, hard vignette borders, bright details in the upper UI zone, text, HUD, logos and watermarks.
```

## 10. 大廳專用 Scene Prompt

```text
A double-height grand hall with a centered intact Gothic fireplace containing cold ashes, a large intact soot-stained mirror above it, two identical empty picture frames at equal height on either side, matching tall Gothic windows with intact dark burgundy curtains, two identical intact carved wooden side tables in the left and right foreground with completely empty tabletops, and a complete burgundy carpet with subtle scorch discoloration. Dark wood paneling and mutated botanical wallpaper with irregular clustered pores. Preserve perfect architectural symmetry and the dark upper UI region. No music box; reserve the left tabletop for a separate interactive game asset.
```

## 11. 製作流程與驗收

每次生成使用同一張已確認的大廳母圖作為視覺參考，固定 Master Prompt + 場景專用描述 + 排除指令。不要只依賴文字保證一致性。必要時統一後製調色、解析度及 UI 黑色漸層。

- [ ] 1:1；交付解析度符合 2048 × 2048 目標。
- [ ] 上方 1/3 黑色漸層可供 UI 使用，重要物件集中於下方 2/3。
- [ ] 第一人稱、中央軸線、左右對稱與誇張透視一致。
- [ ] 夢核優先，不過度華麗、可愛、寫實或插畫化。
- [ ] 家具與織品全部完整，火災僅留下表面痕跡及合理灰燼。
- [ ] 密集恐懼融入正常材質，細看才顯現異常。
- [ ] 薄霧、暗角、色彩與母圖一致，線索可辨。
- [ ] 無人物、文字、UI、水印及非指定道具。

## 12. 版本備註

最後確認的大廳圖為風格基準，不代表其每個像素均符合製作規格。母圖為方形，但尚未確認達到 2K；黑色漸層的精確不透明度亦需在正式輸出時校正。色盤、英文指令及 UI 漸層實作方式為依對話整理的製作規範。其他場景仍待設計。
