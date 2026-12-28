# 星光廣場：小燈與三個提問者

一個用 p5.js 做的像素風互動問答小遊戲。玩家走進熄了燈的廣場，三位提問者各守一個角落，每人身上有 2 點血。走近誰就出題：答對＝攻擊（提問者扣血），答錯或 30 秒沒答＝被反擊（自己扣 1 顆心）。三位提問者的血都打完，廣場的燈就全亮；5 顆心扣完就失敗。跟著你的小燈會在卡住時給線索。

## 直接玩

用瀏覽器打開 `index.html` 就能玩。題庫是用 `data/questions.csv` 讀的，若瀏覽器擋本機檔案讀取，改用下面兩行開一個本機伺服器：

```
python3 -m http.server 8000
# 然後開 http://localhost:8000
```

## 操作

| 平台 | 走動 | 作答 |
| --- | --- | --- |
| 電腦 | 方向鍵或 WASD，或直接用滑鼠點畫面上要去的地方 | 滑鼠點選項，或按 A／B／C／D |
| 手機 | 點畫面上要去的地方，或用右下角方向鍵 | 手指點選項 |

手機請橫著拿，版面會變成左右排（左邊場景、右邊題目面板），一個橫式畫面就能玩完，不用捲動。

## 規則

- 血量對戰：三位提問者各 2 點血，玩家 5 顆心。
- 答對＝攻擊，對手扣 1 點血；第一次答對 +10 分，答錯後再答對 +6 分。
- 答錯或每題 30 秒時間到＝被反擊，自己扣 1 顆心、分數 −2。按「請小燈提示」−3 分，不扣血。
- 三位提問者的血打完＝成功結局（+20 分）；5 顆心扣完＝失敗結局。
- 攻擊、扣心、時間到都有畫面回饋和音效（Web Audio 即時合成，沒有音檔）。
- 開場、換場景、結局都有淡入轉場。

## 檔案分工

| 檔案 | 負責什麼 |
| --- | --- |
| `index.html` | 頁面骨架：標題、分數與生命列、場景畫布、題目面板、怎麼玩、題庫、結尾 |
| `style.css` | 版面與樣式，含橫式手機的 `body.compact` 規則 |
| `sketch.js` | p5.js 主程式：畫場景、載入精靈圖、走動、出題、攻擊與扣血、計分、計時、轉場、結局、音效 |
| `data/questions.csv` | 題庫（30 題），一個檔案就是全部的題目資料 |
| `assets/player.png`、`assets/asker1.png`～`asker3.png` | 角色精靈圖（自製，12×14 像素） |
| `p5.min.js` | p5.js 1.9.4（MIT 授權），放在本機，不依賴 CDN |
| `screenshots/` | 報告與 HackMD 用的截圖 |
| `docs/` | HackMD 文字與專案報告書草稿 |

## 題庫格式（data/questions.csv）

欄位：`id,question,a,b,c,d,answer,tag,difficulty,hint,note`

- `answer` 填 A／B／C／D。
- `tag` 是分類（自然、地理、生活、文化），`difficulty` 是難度（簡單、中等、挑戰）。
- `hint` 是小燈給的線索（不直接講答案），`note` 是答完後的補充說明。

要加題目只要多一行，程式會自動讀進來；每輪從題庫隨機抽 6 題，同一輪不重複。

## 放上 GitHub Pages

```
git init
git add .
git commit -m "星光廣場：互動問答遊戲"
git branch -M main
git remote add origin https://github.com/<你的帳號>/<repo 名稱>.git
git push -u origin main
```

推送後到 repo 的 Settings → Pages，Source 選 `Deploy from a branch`、分支 `main`、資料夾 `/ (root)`，存檔後網址會是 `https://<你的帳號>.github.io/<repo 名稱>/`。整包都是純靜態檔案，不需要 build。

## 授權與素材

見 [ASSETS.md](ASSETS.md)。程式與美術都在這個專案裡自己做的；唯一的外部程式是 p5.js（MIT）。
