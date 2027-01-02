# Beastbrawl

**[繁體中文](README.md) | [English](README.en.md)**

**JadeFall series（玉降系列）**：Beastbrawl 是 JadeFall 系列之一（系列名在前，遊戲名在後：`JadeFall 系列 — 獸鬥 Beastbrawl`）。共用 canon、核心怪物／元素、art bible 及 pixel-fx 均存放於系列層級，不在本 repo。

https://beastbrawl.dawnstudio.app/ 的線上網站檔案；本 repo 即 deploy 來源。

**Pipeline（自 2026-11-30 起，G1）：** Cloudflare Pages 以 git 連接本 repo；每次 push 至 `main` 均自動 deploy。發佈新 build 的步驟：匯出 artifact，將檔案寫入本機 dist mirror，然後以下列指令 push：

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py beastbrawl <dist-dir> "<message>"

切勿對此項目使用 direct upload（pages-deploy-dir.py 在以 git 連接的項目上會被拒絕）。
Baseline commit = 2026-11-30 線上網站的 byte-identical 快照。

## Icon law（canon conv-1771）

預設畫面（佈陣盤 + 商店、toast、戰鬥、結果）**只顯示 icon + 數字**。文字放在 `aria-label` 及詳情 sheet：點按 synergy 列可看指南，點按敵方可看「下一批敵人」，點按招募卡可看其卡片；選取一隻獸，再點按 bench 旁的「i」（或長按該獸），可看其 radar。

- 圖形只可來自共用的 Dawn Glyph Lib（`dawnstudio.app/lib/dawn-glyph/v1`，即 index.html 內的 `glyph(id, size)`）。欠缺的圖形須先加入 lib，切勿在此自行繪製。若 lib 被封鎖，`glyph()` 會顯示文字並記錄 error。
- 元素 = icon 左上角的 badge。稀有度 = 卡框（`data-rarity`：線條樣式及顏色）。貨幣 = 玉環，絕不用鑽石。價格位於列尾。
- `say(el, html, label)` 會同時寫入 icon 及其文字；盤面上任何新元素均須使用它。

## 按鈕（canon conv-676 / conv-677）

單一來源：index.html 內的 `.btn`，變體為 `primary`、`buy`、`round`、`wide`、`icon`、`danger`。新按鈕須套用這些 class，切勿自行上色。盤面元件（slot、bench chip、招募 tile、synergy 列、敵方、難度）各自為獨立 component。每個隱藏手勢均有可見的對應控制項：bench 長按對應 `#benchInfo`，招募卡長按對應卡上的 radar 按鈕。

## 測試（seam 一旦損壞即 fail）

    node tests/icon-law.cjs [url]       # 以 320x640 檢查 icon law，涵蓋 zh / en / ja / ko；--shots <dir> 儲存每個畫面
    node tests/buttons.cjs [url]        # 單一 .btn 來源、可見邊緣、44px、長按對應按鈕；320x640，深色 + 淺色
    node tests/popups.cjs [url]         # 卡片與詳情頁按外面即關，拖曳跨邊不關；戰果畫面須按鍵才關；320x640
    node tests/first-fight.cjs [url]    # 首戰前只見難度、棋盤、後備席與開戰掣；首戰後招募與共鳴列返回；指南有五行相剋環；360x740
    node tests/game-logic.cjs           # 規則、經濟及存檔：價錢、合成、加成、戰鬥數值、獎勵、壞存檔；KNOWN 行 = 已知未修
    node tests/player-path.cjs          # 按鈕接通規則：招募、佈陣、合成、開鬥、reload、語言；storage 或設定 lib 被封仍可玩
    node tests/presentation.cjs         # 重播、聲音、詳情頁語言、reduced motion、慢字型：所見所聞與規則一致；KNOWN 行 = 已知未修
    node tests/screen-first.mjs         # 360x740 首個畫面：只有一個 ⚙、控制項不多於 22；語言及兌換碼於其內可用；測試線上版本用 --url <url>
    node tests/indexing.test.mjs        # canonical、robots、sitemap、社交預覽 tag 及 og.png
    node tests/focus-lock.cjs [url]     # 預設：以本資料夾啟動本機靜態伺服器；測試線上版本請傳入 https://beastbrawl.dawnstudio.app/
    node tests/cdp-start.cjs           # Chrome 起動：port 由 Chrome 自選，起動慢或失敗均報明原因；亦於 CI 執行
    node tests/series-name.test.mjs     # 系列名在前、遊戲名在後：title、og／twitter、manifest、README；亦於 CI 執行

`tests/cdp.cjs` 是共用的 Chrome harness。`focus-lock.cjs`：經 CDP 控制 headless Chrome，尺寸為 390x844 及 360x740，零 npm dependency。鎖定 GAME FOCUS LOCK（Hector 2026-11-21）及難度準則：
(i) 頂角的鎖定 toggle（點擊範圍 >=44px，icon >=22px），每次點按均切換 icon；(ii) 鎖定期間，畫面不捲動、不位移，亦無任何元素彈出蓋住 arena（對照組：解鎖時 log 確實可捲動）；
(iii) 回合開始（FIGHT）即鎖定，回合結束即解鎖；(iv) 地獄令敵方 攻 x1.7、氣血 x1.8、速 x1.25，勝利所得玉 x1.5，畫面與 sim 均生效，並會保存。
難度數字集中於一個 table：index.html 內的 `DIFFS`（凡境 / 凶境 / 地獄）。

## 存檔與新手禮包

進度存於 `beastbrawl.save`（共用 Dawn Save，另有 `.bak` 及 `.corrupt`）；舊鍵 `shoudou-save-v1` 只讀一次，不改動。新手禮包用共用 Dawn Pack，位於 ⚙，首戰及首次招募後出現。`tests/game-logic.cjs` (a) 及 (g) 守住：舊進度保留、壞檔有備份、印出等於實發、只可買一次。
