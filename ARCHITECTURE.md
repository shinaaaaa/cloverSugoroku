# CloverSugoroku — Architecture & Multi-Agent Ownership Blueprint

## 1. 技術スタック（マルチエージェント並行開発最適化）

- **ビルド・言語**: **Vite + TypeScript (`strict: true`) + React 19**
- **スタイリング**: **Vanilla CSS（CSS Custom Properties / モジュラーCSS設計）**
  - ※TailwindCSSは使用せず、地下アングラカジノラウンジ（深緑ラシャ・真鍮・暖色アンバー＆クリムゾンネオン・質感テクスチャ）をカスタムCSS変数で緻密に構築する。紫系アクセント（Purple on Dark）は厳禁。
- **状態管理・演出再生**: **Zustand**（純粋な `IGameEngine` をラップし、`PresentationEvent[]` の再生キューを制御）
- **サウンドエンジン**: **Web Audio API フルプロシージャル・ステップシーケンサー＆FM/チップチューンシンセ**
  - 『Buckshot Roulette』風の重低音ズンドコ4つ打ちインダストリアルビート × 高速16bitファンク・チップチューンをリアルタイム合成。
- **テスト基盤**: **Vitest**（DOM非依存で `src/engine/` と `src/data/` の全シナジー・境界条件を検証）

---

## 2. ディレクトリ構成（ファイル競合ゼロ設計）

```text
cloverSugoroku/
├── ARCHITECTURE.md                 # アーキテクチャ設計・担当境界定義
├── GAME_RULES.md                   # 公式ゲームルール仕様書
├── index.html                      # Google Fonts ( Cinzel / Chakra Petch / Noto Sans JP / JetBrains Mono )
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   └── assets/
│       └── chloe/                  # 専属ディーラー「クロエ」立ち絵・表情差分アセット
│           ├── chloe_idle.png
│           ├── chloe_smug.png
│           ├── chloe_flustered.png
│           └── chloe_shop.png
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── index.css                   # コアデザインシステム・CSSトークン・質感テクスチャ定義
    ├── types/                      # 【共通契約（Read-Only）】
    │   └── game.ts                 # 全エージェント共通のコアインターフェース・定数
    │
    ├── engine/                     # 【担当1: Engine Architect（純粋TS・React依存禁止）】
    │   ├── index.ts                # gameEngine: IGameEngine エクスポート
    │   ├── rng.ts                  # SeededRng 実装（mulberry32 + 幸運補正抽選）
    │   ├── comboDetector.ts        # ダイス役判定（pair, triple, straight, lucky_seven 等）
    │   ├── hookRunner.ts           # フック評価順制御（RoundModifier -> Tile -> Relic左〜右）
    │   ├── effectResolver.ts       # GameEffect 解決・MAX_TRIGGER_DEPTH 制御・PresentationEvent 生成
    │   ├── turnPipeline.ts         # ロール -> 歩数確定 -> 1歩移動(通過/周回) -> 停止 -> 精算判定
    │   ├── shopSystem.ts           # デュアル通貨ショップ抽選・リロール・売買・ダイス面鍛冶
    │   ├── stateFactory.ts         # createInitialState・インスタンス生成
    │   ├── dispatcher.ts           # PlayerAction ディスパッチ・早期精算・タイル上書き/LvUP処理
    │   └── __tests__/              # Vitest 単体・シナジー連鎖テスト
    │
    ├── data/                       # 【担当2: Synergy Content Designer（純粋TS）】
    │   ├── index.ts                # defaultRegistry: GameDataRegistry エクスポート
    │   ├── progression.ts          # 全8R＋Endlessノルマ表・初期24マス配置・初期ダイス/消耗品
    │   ├── roundModifiers.ts       # ボスラウンド制約（3R, 6R, 8R用）
    │   ├── dice/
    │   │   └── diceCatalog.ts      # 8種以上の個性派ダイス定義
    │   ├── tiles/
    │   │   ├── economyTiles.ts     # スタート/PAYDAY・コイン・倍率・成長マス
    │   │   ├── synergyTiles.ts     # クローバー・通過ゲート・加速コイル・ギャンブルマス
    │   │   └── specialTiles.ts     # ワープ・強化・ハザード・イベント選択肢マス
    │   ├── relics/
    │   │   ├── commonRelics.ts     # 基礎シナジーレリック群
    │   │   ├── rareRelics.ts       # 倍率乗算・役コンボ・リトリガーレリック群
    │   │   └── cursedRelics.ts     # ハイリスク高配当・自壊救済（ノルマ免除）レリック群
    │   ├── consumables/
    │   │   └── consumableCatalog.ts # イカサマダイス・マス変換・黄金スプレー・緊急融資等
    │   └── __tests__/
    │       └── registryValidation.test.ts
    │
    ├── audio/                      # 【担当3: Audio & Dopamine Synth Composer】
    │   ├── index.ts                # soundManager シングルトン＆フック連携API
    │   ├── audioContext.ts         # Web Audio 初期化・マスターコンプレッサー・歪み/フィルターバス
    │   ├── bgmSequencer.ts         # Buckshot風ズンドコ4つ打ち × ファンクチップチューン自動演奏器
    │   └── sfxSynth.ts             # ピッチ上昇コイン音・ダイス物理音・ジャックポット脳汁SE
    │
    ├── store/                      # 【担当4: UI & VFX Experience Engineer】
    │   └── useGameStore.ts         # Zustand ストア・PresentationEvent 非同期再生・速度切替
    │
    └── ui/                         # 【担当4: UI & VFX Experience Engineer】
        ├── components/
        │   ├── SugorokuBoard.tsx   # 24マス外周ループ盤面（7×7ペリメーター配置＋中央ステージ）
        │   ├── TileCell.tsx        # マスカード・レベル・エンチャント・通過/停止アイコン表示
        │   ├── CenterStage.tsx     # 盤面中央：ディーラー「クロエ」演出＋ダイストレイ＋倍率メーター
        │   ├── DealerPortrait.tsx  # クロエ表情差分切替＆状況連動セリフ吹き出し
        │   ├── QuotaBar.tsx        # 目標金額ゲージ・早期精算ボタン・残りロール・通貨・BGM操作
        │   ├── RelicRack.tsx       # レリック一覧（左右入れ替え・売却・発動フラッシュ演出）
        │   ├── DiceLoadoutPanel.tsx # 装備中ダイス一覧＆6面構成インスペクター
        │   ├── ConsumableBelt.tsx  # 消費アイテム使用・ターゲット選択UI
        │   └── FloatingVfxLayer.tsx # ポップアップ数値・コンボカットイン・画面シェイク
        ├── modals/
        │   ├── ShopOverlay.tsx     # デュアル通貨ショップ（チケット枠＆余剰コイン枠＋クロエ接客）
        │   ├── RewardDraftOverlay.tsx # ノルマ徴収ATM精算明細＋無料タイル3択＆盤面配置UI
        │   ├── TileChoiceModal.tsx # イベント選択肢モーダル
        │   └── RunEndModal.tsx     # 勝利（エンドレス突入）/ 取り立てゲームオーバー画面
        └── dealer/
            └── chloeDialogue.ts    # ゲーム状況・コンボ・ピンチ・大勝ちに応じたクロエのセリフ辞書
```
