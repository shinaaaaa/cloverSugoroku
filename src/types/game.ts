/**
 * @file src/types/game.ts
 * @description
 * 『CloverSugoroku』（デッキ構築・シナジー重視ローグライクすごろく）の共通コア型定義・定数契約。
 *
 * 【マルチエージェント開発における厳守事項】
 * 1. 本ファイルと `GAME_RULES.md` は全担当（Engine / Data / UI・演出）間の「単一の真実の契約」である。
 * 2. `GameState` は必ず 100% JSON シリアライズ可能に保つこと（関数・クラスインスタンス・Map/Set を含めない）。
 * 3. アイテムやマスのロジック（関数）は `GameDataRegistry` 側の Definition にのみ保持し、
 *    状態変更は直接ミューテーションせず、必ず `GameEffect` 配列を返却して Engine に解決させること。
 * 4. UI・演出担当は Engine が返却する `PresentationEvent[]` を順番に再生することでアニメーションを構築し、
 *    ゲームロジック内部に `setTimeout` 等の非同期処理を混入させないこと。
 */

// ============================================================================
// 0. ゲーム基本ルール定数（全エージェント共通基準値）
// ============================================================================

export const GAME_RULES_CONSTANTS = {
  /** 盤面の総マス数（単一ループ固定・index 0 はスタートマス固定） */
  BOARD_TILE_COUNT: 24,
  /** 1ラウンドあたりの基本ダイスロール回数 */
  BASE_ROLLS_PER_ROUND: 5,
  /** 通常クリアまでの全ラウンド数（以降はエンドレスモード） */
  STANDARD_FINAL_ROUND: 8,
  /** ボス制約が発生するラウンド番号一覧 */
  BOSS_ROUND_NUMBERS: [3, 6, 8] as readonly number[],
  /** ラン開始時の初期装備ダイス数（1D6） */
  INITIAL_EQUIPPED_DICE_COUNT: 1,
  /** 最大同時装備ダイス数（ショップ等で増設可能） */
  MAX_EQUIPPED_DICE_LIMIT: 3,
  /** 初期の最大レリック装備枠 */
  INITIAL_MAX_RELIC_SLOTS: 6,
  /** 初期の最大消費アイテム所持枠 */
  INITIAL_MAX_CONSUMABLE_SLOTS: 3,
  /** 早期精算時、残り1ロールあたり獲得できる基本クローバーチケット数 */
  EARLY_CASHOUT_TICKETS_PER_ROLL: 1,
  /** ノルマ徴収後の余剰コインに対する基本利子レート（10コインにつき+1コイン＝0.1） */
  BASE_INTEREST_RATE: 0.1,
  /** 1ラウンドあたりの基本利子獲得上限コイン */
  BASE_INTEREST_CAP: 30,
  /** フック連鎖・リトリガーの最大再帰深度（無限ループ安全装置） */
  MAX_TRIGGER_DEPTH: 8,
} as const;

// ============================================================================
// 1. 基本プリミティブ・識別子・共通列挙型
// ============================================================================

/** 静的マスターデータの識別子（`src/data/` で定義されるカタログID） */
export type TileDefId = string;
export type RelicDefId = string;
export type DiceDefId = string;
export type ConsumableDefId = string;
export type RoundModifierId = string;
export type EventChoiceId = string;

/** ランタイム中に盤面やインベントリ上で一意に割り振られるインスタンスID */
export type TileInstanceId = string;
export type RelicInstanceId = string;
export type DiceInstanceId = string;
export type ConsumableInstanceId = string;
export type ShopOfferId = string;

/** レアリティ定義 */
export type Rarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'cursed';

/**
 * シナジータグ
 * アイテムやマス、ダイス目が共有する属性。
 * 「'clover' タグを持つマスに止まるたび倍率+0.5」などのシナジー判定に使用する。
 */
export type SynergyTag =
  | 'clover'      // クローバー系（幸運・確率発動・チケット生成）
  | 'gold'        // 黄金・コイン獲得・利子特化
  | 'multiplier'  // 倍率スケーリング系
  | 'gamble'      // ハイリスク・ハイリターン・ギャンブル系
  | 'lucky_7'     // 7絡みシナジー（出目合計7、7/14/21番マスなど）
  | 'odd'         // 奇数シナジー
  | 'even'        // 偶数シナジー
  | 'lap'         // 周回（スタート通過・長距離走行）シナジー
  | 'pass'        // 通過発動特化シナジー
  | 'chain'       // 再発動（リトリガー）・連鎖系
  | 'hazard'      // トラップ・自傷シナジー（デメリットをメリットに変換可能）
  | 'cursed'      // 呪い・高負荷高報酬
  | 'food'        // 消費・回数制限付き成長系
  | 'machine'     // メカ・チャージ蓄積系
  | 'shop'        // ショップ・リロール・割引シナジー
  | 'warp';       // 移動操作・加速・テレポート系

/** シリアライズ可能なカスタムステート辞書（スタック数やフラグ管理用） */
export type CustomStateValue = number | string | boolean;
export type CustomStateMap = Record<string, CustomStateValue>;

/** 効果の発生源メタデータ（UIでのハイライト・ポップアップ演出の紐付けに使用） */
export type EffectSource =
  | { readonly kind: 'tile'; readonly instanceId: TileInstanceId; readonly defId: TileDefId; readonly tileIndex: number }
  | { readonly kind: 'relic'; readonly instanceId: RelicInstanceId; readonly defId: RelicDefId; readonly slotIndex: number }
  | { readonly kind: 'dice'; readonly instanceId: DiceInstanceId; readonly defId: DiceDefId; readonly faceIndex: number }
  | { readonly kind: 'consumable'; readonly instanceId: ConsumableInstanceId; readonly defId: ConsumableDefId }
  | { readonly kind: 'round_modifier'; readonly modifierId: RoundModifierId }
  | { readonly kind: 'system'; readonly reason: string };

/** 決定論的乱数ジェネレータの読み取りインターフェース（シード再現性保証用） */
export interface SeededRngView {
  /** 0以上1未満の浮動小数点乱数を返す */
  nextFloat(): number;
  /** min以上max以下の整数乱数を返す */
  nextInt(min: number, max: number): number;
  /** 基礎確率(0.0〜1.0)とプレイヤーの幸運値(luck)を考慮して抽選を行う */
  rollChance(baseProbability: number, luckMultiplier?: number): boolean;
  /** 配列からランダムに1要素を選択する */
  pickOne<T>(items: readonly T[]): T | undefined;
}

// ============================================================================
// 2. ダイス（Dice）関連の型定義
// ============================================================================

/** ダイス面の特殊属性 */
export type DiceFaceType =
  | 'normal'      // 通常の出目
  | 'gold'        // 出た時点でコイン獲得
  | 'clover'      // 出た時点で幸運発動率アップ / チケット獲得
  | 'multiplier'  // このターンの獲得倍率加算
  | 'reroll'      // 移動後にフリーロール+1または振り直し誘発
  | 'skull'       // ハザード面（デメリットがあるが高出目・呪いシナジー用）
  | 'wild';       // コンボ判定時に任意の目として扱えるワイルド面

/** ダイスの1面ごとの定義（デッキ構築で面単位の強化・書き換えが可能） */
export interface DiceFace {
  /** 面インデックス（0〜faces.length-1） */
  readonly faceIndex: number;
  /** 移動歩数（0やマイナス移動も許容） */
  readonly steps: number;
  /** 面の特殊タイプ */
  readonly faceType: DiceFaceType;
  /** 出た瞬間に加算される基礎コイン（任意） */
  readonly bonusCoins?: number;
  /** 出た瞬間に加算されるターン倍率（任意） */
  readonly bonusMult?: number;
  /** 出た瞬間に加算されるクローバーチケット（任意） */
  readonly bonusTickets?: number;
  /** シナジー判定用タグ */
  readonly tags?: readonly SynergyTag[];
}

/** ダイスの静的マスターデータ定義 */
export interface DiceDefinition {
  readonly id: DiceDefId;
  readonly name: string;
  readonly description: string;
  readonly rarity: Rarity;
  /** ショップでの購入価格（原則クローバーチケット建て） */
  readonly shopTicketPrice: number;
  readonly sellCoinValue: number;
  readonly iconKey: string;
  readonly defaultFaces: readonly DiceFace[];
  readonly tags: readonly SynergyTag[];
}

/** プレイヤーが所持・装備しているダイスのランタイム個体 */
export interface DiceInstance {
  readonly instanceId: DiceInstanceId;
  readonly definitionId: DiceDefId;
  /** 現在カスタマイズされている各面の状態 */
  readonly faces: readonly DiceFace[];
  /** ボス制約等でこのターン振れない場合 true */
  readonly isLocked?: boolean;
}

/** 複数ダイス同時ロール時に成立する役（コンボ） */
export type RollComboType =
  | 'pair'          // ゾロ目（2個一致）
  | 'triple'        // 3個以上一致
  | 'straight'      // 連番（例: 2-3-4）
  | 'lucky_seven'   // 合計出目がちょうど7
  | 'snake_eyes'    // 1のゾロ目
  | 'all_even'      // すべて偶数（ダイス2個以上）
  | 'all_odd';      // すべて奇数（ダイス2個以上）

/** 個別ダイス1個分のロール結果 */
export interface IndividualDieRoll {
  readonly diceInstanceId: DiceInstanceId;
  readonly diceDefId: DiceDefId;
  readonly rolledFaceIndex: number;
  readonly face: DiceFace;
  /** レリック等による補正後の最終歩数寄与値 */
  readonly effectiveSteps: number;
  /** 振り直しが発生した回数 */
  readonly rerollCount: number;
}

/** 1回のロールアクション全体の集計結果 */
export interface RollResult {
  readonly individualRolls: readonly IndividualDieRoll[];
  /** ダイス出目の素の合計歩数 */
  readonly rawTotalSteps: number;
  /** レリック・消費アイテム・ラウンド制約適用後の最終移動歩数 */
  readonly finalTotalSteps: number;
  /** 成立したダイス役一覧 */
  readonly combos: readonly RollComboType[];
  /** 移動方向（1: 時計回り通常進行, -1: 逆走） */
  readonly direction: 1 | -1;
}

// ============================================================================
// 3. 盤面・マス（Board & Tile）関連の型定義
// ============================================================================

/** マスの大分類カテゴリ */
export type TileCategory =
  | 'start'       // 0番固定のスタート兼PAYDAYマス（通過で周回報酬、ぴったり停止で2倍報酬）
  | 'coin'        // コイン獲得マス（原則停止時発動）
  | 'multiplier'  // 倍率増加マス
  | 'clover'      // クローバー・チケット・幸運マス
  | 'gate'        // 通過型ゲートマス（通過するだけでコイン・倍率・チャージ供給）
  | 'gamble'      // スロット・ルーレット等のギャンブルマス
  | 'shop'        // 盤面内ミニショップ・行商人マス
  | 'upgrade'     // マス強化・ダイス面強化マス
  | 'warp'        // 加速（+N歩進む）・ワープマス（24マス盤面の高速周回エンジン）
  | 'hazard'      // 税金・コイン減少・呪いマス（自傷シナジーの起点にもなる）
  | 'event';      // 選択肢イベント発生マス

/** マスに付与される状態変化・エンチャント */
export type TileModifierType =
  | 'golden'          // 獲得コイン2倍
  | 'clover_blessed'  // 発動時にチケット+1
  | 'amplified'       // 発動回数+1（リトリガー）
  | 'fragile'         // 停止して発動すると破壊され基本コインマスに戻る
  | 'frozen'          // 1ラウンドの間、効果が発動しない
  | 'cursed_mark';    // 停止時にペナルティがあるが両隣マスの出力を2倍にする

export interface TileModifier {
  readonly type: TileModifierType;
  /** 残り持続ラウンド数（undefined の場合は永続） */
  readonly durationRounds?: number;
  /** 残り発動回数（undefined の場合は回数無制限） */
  readonly remainingTriggers?: number;
}

/** イベントマス停止時などに提示されるプレイヤー選択肢 */
export interface TileChoiceOption {
  readonly id: EventChoiceId;
  readonly label: string;
  readonly description: string;
  /** 選択可能条件（コイン不足などで選べない場合の制御用） */
  readonly minCoinsRequired?: number;
  readonly effects: readonly GameEffect[];
}

/** マスの静的マスターデータ定義 */
export interface TileDefinition {
  readonly id: TileDefId;
  readonly name: string;
  readonly description: string;
  /** アイテム詳細で読める背景エピソード（クロエ関連マス等） */
  readonly flavorText?: string;
  /** 入手・停止時にクロエが呟く専用一言コメント */
  readonly chloeComment?: string;
  readonly category: TileCategory;
  readonly rarity: Rarity;
  readonly iconKey: string;
  readonly tags: readonly SynergyTag[];
  /** ショップのタイルパックとして出現する際の基準コイン価格 */
  readonly baseShopCoinPrice: number;
  /**
   * プレイヤーによる上書き配置を禁止するかどうか（`index 0` のスタートマスは `true`）。
   * 通常のマスは `false` または省略とし、同一 `TileDefId` を重ねた場合は `level + 1` に強化される。
   */
  readonly isOverwriteProtected?: boolean;
  /** レベル1時点の基礎コイン獲得量（該当する場合） */
  readonly baseCoins?: number;
  /** レベル1時点の基礎倍率加算量（該当する場合） */
  readonly baseMult?: number;
  /** マス自身が持つイベントフック群（停止時・通過時・ラウンド終了時など） */
  readonly hooks: TileHookMap;
}

/** 盤面上に配置されているマスのランタイム個体 */
export interface TileInstance {
  readonly instanceId: TileInstanceId;
  readonly definitionId: TileDefId;
  /** 盤面ループ上のインデックス（0 〜 23） */
  readonly index: number;
  /** マスの強化レベル（初期値 1。同一タイル上書きや強化効果で上昇し、基礎出力がスケールする） */
  readonly level: number;
  /** 成長系マスが蓄積した永続基礎コインボーナス */
  readonly permanentBonusCoins: number;
  /** 成長系マスが蓄積した永続基礎倍率ボーナス */
  readonly permanentBonusMult: number;
  /** チャージ系マスの現在蓄積値 */
  readonly charges: number;
  /** このラン中に通過された累計回数 */
  readonly passCount: number;
  /** このラン中に停止された累計回数 */
  readonly landCount: number;
  /** 付与されているエンチャント・状態異常一覧 */
  readonly modifiers: readonly TileModifier[];
  /** マス固有のシリアライズ可能カスタムステート */
  readonly state: CustomStateMap;
}

/** すごろく盤面全体の状態（24マス単一ループ固定） */
export interface BoardState {
  /** 長さ24のループ状マス配列（index 0 がスタート/PAYDAYマス） */
  readonly tiles: readonly TileInstance[];
  /** 現在のランで完了した累計周回数 */
  readonly totalLapsCompleted: number;
  /** 現在のラウンドで完了した周回数 */
  readonly roundLapsCompleted: number;
}

// ============================================================================
// 4. 所持アイテム（Relic / Consumable）関連の型定義
// ============================================================================

/**
 * レリック（常時発動チャーム / パッシブアイテム）の静的定義
 * 原則としてショップで「クローバーチケット」を消費して購入する。
 */
export interface RelicDefinition {
  readonly id: RelicDefId;
  readonly name: string;
  readonly description: string;
  readonly flavorText?: string;
  /** 入手時にクロエが呟く専用一言コメント */
  readonly chloeComment?: string;
  readonly rarity: Rarity;
  readonly iconKey: string;
  /** ショップ購入時のクローバーチケット価格 */
  readonly shopTicketPrice: number;
  /** 緊急売却時に得られるコイン額 */
  readonly sellCoinValue: number;
  readonly tags: readonly SynergyTag[];
  /**
   * 確率発動型レリックの基礎発動率（0.0〜1.0）。
   * 未指定の場合は条件を満たせば 100% 発動。
   */
  readonly baseTriggerChance?: number;
  /**
   * 耐久値・最大発動回数（指定されている場合、回数使い切りで自壊し ON_ITEM_DESTROYED を誘発）。
   */
  readonly maxUses?: number;
  /** 獲得時に初期化されるカスタムステート初期値 */
  readonly initialState?: CustomStateMap;
  /** イベントフックごとのハンドラ定義 */
  readonly hooks: RelicHookMap;
}

/** プレイヤーが装備中のレリック個体 */
export interface RelicInstance {
  readonly instanceId: RelicInstanceId;
  readonly definitionId: RelicDefId;
  /** 装備スロット順（0から左→右の順でフックが評価される！配置順がシナジーに直結する） */
  readonly slotIndex: number;
  /** 耐久型レリックの残り使用回数 */
  readonly usesRemaining?: number;
  /** ボス制約等で一時無効化されている場合 true */
  readonly isDisabled: boolean;
  readonly triggerCountThisTurn: number;
  readonly triggerCountThisRound: number;
  readonly triggerCountTotal: number;
  /** 成長値やカウンタを保持するカスタムステート */
  readonly state: CustomStateMap;
}

/** 消費アイテム（アクティブアイテム）のターゲット種別 */
export type ConsumableTargetType =
  | 'none'        // ターゲット指定不要（即座に発動）
  | 'tile'        // 盤面の特定マス1つを選択して発動
  | 'dice'        // 所持ダイス1つを選択して発動
  | 'relic';      // 所持レリック1つを選択して発動

/** 消費アイテムが使用可能なフェーズ */
export type UsablePhase = 'PRE_ROLL' | 'SHOP';

/**
 * 消費アイテム（インチキダイス・盤面改変カード・緊急換金アイテム等）の静的定義
 * 原則としてショップで「余剰コイン」を消費して購入する。
 */
export interface ConsumableDefinition {
  readonly id: ConsumableDefId;
  readonly name: string;
  readonly description: string;
  readonly flavorText?: string;
  /** 入手または使用時にクロエが呟く専用一言コメント */
  readonly chloeComment?: string;
  readonly rarity: Rarity;
  readonly iconKey: string;
  /** ショップ購入時のコイン価格 */
  readonly shopCoinPrice: number;
  readonly sellCoinValue: number;
  readonly tags: readonly SynergyTag[];
  readonly targetType: ConsumableTargetType;
  readonly usablePhases: readonly UsablePhase[];
  /** 使用時に実行される純粋評価関数 */
  readonly onUse: (ctx: ConsumableUseContext) => readonly GameEffect[];
}

/** 消費アイテムのランタイム個体 */
export interface ConsumableInstance {
  readonly instanceId: ConsumableInstanceId;
  readonly definitionId: ConsumableDefId;
}

/** 消費アイテム使用時の評価コンテキスト */
export interface ConsumableUseContext {
  readonly state: Readonly<GameState>;
  readonly registry: Readonly<GameDataRegistry>;
  readonly consumable: Readonly<ConsumableInstance>;
  readonly targetTileId?: TileInstanceId;
  readonly targetDiceId?: DiceInstanceId;
  readonly targetRelicId?: RelicInstanceId;
  readonly rng: SeededRngView;
}

// ============================================================================
// 5. イベントフック（Event Hooks）と効果コマンド（GameEffect）の型定義
// ============================================================================

/**
 * ゲーム内でアイテム（Relic）やマス（Tile）が介入可能な全イベントフック種別。
 *
 * 【標準評価順序】
 * 1. ラウンド制約（RoundModifier）
 * 2. 該当マス自身のフック（TileDefinition.hooks）
 * 3. 装備レリックの左から右順（slotIndex 昇順）
 */
export type GameHookType =
  // --- ラン・ラウンド・ターン進行系 ---
  | 'ON_RUN_START'          // ラン開始時
  | 'ON_ROUND_START'        // ラウンド（ノルマ区間）開始時（※プレイヤー位置は前ラウンドから引き継ぎ）
  | 'ON_TURN_START'         // 各ロール前のターン開始時
  | 'ON_TURN_END'           // 移動・停止処理がすべて完了したターン終了時
  | 'ON_EARLY_CASHOUT'      // ロール回数を残して早期精算を実行した時
  | 'ON_ROUND_END'          // 残りロール0または早期精算後のラウンド終了時
  | 'ON_QUOTA_CHECK'        // ノルマ徴収判定時（未達でも復活チャーム等で救済介入可能）
  // --- ダイスロール系 ---
  | 'ON_BEFORE_ROLL'        // ダイスを振る直前（一時ダイス追加・確定出目付与など）
  | 'ON_DICE_ROLLED'        // ダイス出目確定時（ゾロ目シナジー、特定出目の振り直し・書き換え）
  | 'ON_STEPS_CALCULATED'   // 最終移動歩数の確定直前（歩数2倍、逆走化など）
  // --- 移動・盤面イベント系 ---
  | 'ON_MOVE_START'         // コマが移動を開始する直前
  | 'ON_STEP'               // 1マス進むごと
  | 'ON_TILE_PASS'          // マスを通過した時（※最終停止マスでは発火せず ON_TILE_LAND が発火）
  | 'ON_LAP_COMPLETE'       // 0番スタートマスを通過または停止して1周達成した時
  | 'ON_TILE_LAND'          // 移動完了してマスに停止した時
  | 'ON_TILE_TRIGGERED'     // いずれかのマス効果が発動完了した直後（連鎖シナジー用）
  | 'ON_TILE_MODIFIED'      // マスの上書き・レベルアップ・エンチャント付与・破壊が行われた時
  // --- 経済・ショップ・インベントリ系 ---
  | 'ON_COINS_GAINING'      // コイン獲得計算中（獲得量の乗算・加算介入）
  | 'ON_COINS_GAINED'       // コイン獲得確定後（「コインを得るたび〜」系）
  | 'ON_COINS_SPENT'        // コイン消費後（ショップ購入・リロール・イベント支払い等 ※ノルマ徴収は除く）
  | 'ON_TICKETS_GAINED'     // クローバーチケット獲得時
  | 'ON_SHOP_ENTER'         // ショップ入場時（無料リロール付与・割引など）
  | 'ON_SHOP_REROLL'        // ショップリロール実行時
  | 'ON_ITEM_ACQUIRED'      // レリック・ダイス・消費アイテム・タイル獲得時
  | 'ON_ITEM_SOLD'          // アイテム売却時
  | 'ON_ITEM_DESTROYED'     // レリック自壊やマス破壊発生時（破壊シナジー用）
  | 'ON_CONSUMABLE_USED';   // 消費アイテム使用時

/** 各イベントフックに渡される固有ペイロードの厳密なマッピング定義 */
export interface HookPayloadMap {
  ON_RUN_START: Record<string, never>;
  ON_ROUND_START: {
    readonly roundNumber: number;
    readonly targetCoins: number;
    readonly startPositionIndex: number;
  };
  ON_TURN_START: {
    readonly turnNumberInRound: number;
    readonly rollsRemaining: number;
  };
  ON_TURN_END: {
    readonly turnNumberInRound: number;
    readonly coinsGainedThisTurn: number;
  };
  ON_EARLY_CASHOUT: {
    readonly unusedRolls: number;
    readonly baseTicketsAwarded: number;
  };
  ON_ROUND_END: {
    readonly roundNumber: number;
    readonly currentCoins: number;
    readonly targetCoins: number;
  };
  ON_QUOTA_CHECK: {
    readonly currentCoins: number;
    readonly targetCoins: number;
    readonly isCleared: boolean;
    readonly shortfall: number;
  };
  ON_BEFORE_ROLL: {
    readonly activeDice: readonly DiceInstance[];
  };
  ON_DICE_ROLLED: {
    readonly roll: RollResult;
  };
  ON_STEPS_CALCULATED: {
    readonly roll: RollResult;
    readonly currentSteps: number;
  };
  ON_MOVE_START: {
    readonly fromTileIndex: number;
    readonly plannedSteps: number;
    readonly direction: 1 | -1;
  };
  ON_STEP: {
    readonly fromTileIndex: number;
    readonly toTileIndex: number;
    readonly stepIndex: number;
    readonly totalSteps: number;
  };
  ON_TILE_PASS: {
    readonly tile: TileInstance;
    readonly tileDef: TileDefinition;
    readonly stepIndex: number;
    readonly totalSteps: number;
  };
  ON_LAP_COMPLETE: {
    readonly totalLapsCompleted: number;
    readonly roundLapsCompleted: number;
    readonly stoppedExactlyOnStart: boolean;
  };
  ON_TILE_LAND: {
    readonly tile: TileInstance;
    readonly tileDef: TileDefinition;
    readonly stepsMoved: number;
    readonly roll?: RollResult;
  };
  ON_TILE_TRIGGERED: {
    readonly tile: TileInstance;
    readonly tileDef: TileDefinition;
    readonly triggerReason: 'pass' | 'land' | 'retrigger' | 'adjacent';
  };
  ON_TILE_MODIFIED: {
    readonly tile: TileInstance;
    readonly modificationType: 'upgrade' | 'transform' | 'modifier_added' | 'destroyed';
    readonly previousDefId?: TileDefId;
  };
  ON_COINS_GAINING: {
    readonly baseAmount: number;
    readonly currentTurnMult: number;
    readonly source: EffectSource;
  };
  ON_COINS_GAINED: {
    readonly finalAmount: number;
    readonly source: EffectSource;
  };
  ON_COINS_SPENT: {
    readonly amountSpent: number;
    readonly reason: 'shop_buy' | 'shop_reroll' | 'dice_forge' | 'tile_cost' | 'event_choice';
  };
  ON_TICKETS_GAINED: {
    readonly amountGained: number;
    readonly source: EffectSource;
  };
  ON_SHOP_ENTER: {
    readonly roundCleared: number;
    readonly excessCoinsAfterQuota: number;
  };
  ON_SHOP_REROLL: {
    readonly rerollCountThisShop: number;
    readonly costPaid: number;
  };
  ON_ITEM_ACQUIRED: {
    readonly itemKind: 'relic' | 'dice' | 'consumable' | 'tile';
    readonly defId: string;
    readonly instanceId: string;
  };
  ON_ITEM_SOLD: {
    readonly itemKind: 'relic' | 'dice' | 'consumable';
    readonly defId: string;
    readonly coinsReceived: number;
  };
  ON_ITEM_DESTROYED: {
    readonly itemKind: 'relic' | 'tile';
    readonly defId: string;
    readonly instanceId: string;
  };
  ON_CONSUMABLE_USED: {
    readonly consumable: ConsumableInstance;
    readonly consumableDef: ConsumableDefinition;
  };
}

/**
 * フック評価時にアイテム／マスへ渡される読み取り専用コンテキスト
 */
export interface HookContext<H extends GameHookType = GameHookType> {
  readonly hook: H;
  readonly payload: HookPayloadMap[H];
  /** 現在のゲーム全体状態（直接書き換え禁止） */
  readonly state: Readonly<GameState>;
  /** 静的マスターデータ参照辞書（タグ判定や隣接マスの定義参照に使用） */
  readonly registry: Readonly<GameDataRegistry>;
  /** このフックを評価している自身の発生源情報 */
  readonly selfSource: EffectSource;
  /** 現在の連鎖深度（無限ループ防止用。MAX_TRIGGER_DEPTH で打ち切られる） */
  readonly triggerDepth: number;
  /** シード固定乱数ジェネレータ */
  readonly rng: SeededRngView;
}

/** フックハンドラ関数シグネチャ */
export type HookHandler<H extends GameHookType> = (
  ctx: HookContext<H>
) => readonly GameEffect[];

/** レリック用フックマップ（必要なフックのみ定義可能） */
export type RelicHookMap = {
  readonly [H in GameHookType]?: HookHandler<H>;
};

/** マス用フックマップ（必要なフックのみ定義可能） */
export type TileHookMap = {
  readonly [H in GameHookType]?: HookHandler<H>;
};

/**
 * アトミックなゲーム状態変更コマンド（GameEffect）。
 * アイテムやマスはこの配列を返し、Engine が順次解決して `GameState` 更新と `PresentationEvent` 発行を行う。
 */
export type GameEffect =
  // --- 通貨・倍率・利子・スコア操作 ---
  | {
      readonly type: 'ADD_COINS';
      readonly amount: number;
      /** true の場合、現在のターン倍率・ラウンド倍率の影響を受ける（デフォルト true 推奨） */
      readonly applyMultiplier?: boolean;
    }
  | {
      readonly type: 'LOSE_COINS';
      readonly amount: number;
    }
  | {
      /** 現在のコイン所持量を直接乗算する（例: 所持金1.5倍など強力効果用） */
      readonly type: 'MULTIPLY_CURRENT_COINS';
      readonly factor: number;
      readonly maxGainCap?: number;
    }
  | {
      /** 現在のターン倍率を加算する（例: +0.5x, +2.0x） */
      readonly type: 'ADD_TURN_MULT';
      readonly delta: number;
    }
  | {
      /** 現在のターン倍率をさらに乗算する（例: ×1.5, ×2.0 — XMult相当） */
      readonly type: 'MULTIPLY_TURN_MULT';
      readonly factor: number;
    }
  | {
      /** ラウンド終了まで持続する基礎倍率を加算する */
      readonly type: 'ADD_ROUND_MULT';
      readonly delta: number;
    }
  | {
      readonly type: 'ADD_TICKETS';
      readonly amount: number;
    }
  | {
      readonly type: 'ADD_LUCK';
      readonly delta: number;
      readonly duration: 'turn' | 'round' | 'permanent';
    }
  | {
      /** 余剰コイン利子の上限や利率を永続強化する */
      readonly type: 'MODIFY_INTEREST_STATS';
      readonly interestCapDelta?: number;
      readonly interestRateDelta?: number;
    }
  // --- ロール回数・ダイス操作 ---
  | {
      /** 残りダイスロール回数を増減する */
      readonly type: 'MODIFY_ROLLS_REMAINING';
      readonly delta: number;
    }
  | {
      /** `ON_DICE_ROLLED` / `ON_STEPS_CALCULATED` 中に移動歩数を増減する */
      readonly type: 'MODIFY_ROLL_STEPS';
      readonly delta?: number;
      readonly multiply?: number;
      readonly setExact?: number;
    }
  | {
      /** 特定のダイスを振り直させる（`ON_DICE_ROLLED` 用） */
      readonly type: 'REROLL_DIE';
      readonly targetDiceInstanceId: DiceInstanceId;
    }
  | {
      /** 次のロール時に一時的なボーナスダイスを追加する */
      readonly type: 'ADD_TEMPORARY_DIE';
      readonly diceDefId: DiceDefId;
    }
  | {
      /** 所持ダイスの特定の面を永続強化・書き換えする */
      readonly type: 'UPGRADE_DICE_FACE';
      readonly targetDiceInstanceId: DiceInstanceId;
      readonly faceIndex: number;
      readonly patch: Partial<Omit<DiceFace, 'faceIndex'>>;
    }
  // --- コマ移動・盤面・再発動（リトリガー）操作 ---
  | {
      /** 追加で指定歩数移動させる（加速マス等で24マス盤面を駆け抜ける用） */
      readonly type: 'MOVE_EXTRA_STEPS';
      readonly steps: number;
      readonly direction?: 1 | -1;
    }
  | {
      /** 指定したインデックスのマスへ直接ワープする（途中の ON_TILE_PASS は発火しない） */
      readonly type: 'WARP_TO_TILE';
      readonly targetTileIndex: number;
      readonly triggerLandEffect: boolean;
    }
  | {
      /** 指定マス（省略時は現在停止・通過中のマス）の効果を再発動（リトリガー）させる */
      readonly type: 'RETRIGGER_TILE';
      readonly targetTileInstanceId?: TileInstanceId;
      readonly times: number;
    }
  | {
      /** 指定レリック（例: 右隣のレリック）をコピー発動・再発動させる */
      readonly type: 'RETRIGGER_RELIC';
      readonly targetRelicInstanceId: RelicInstanceId;
      readonly times: number;
    }
  | {
      /** マスのレベルアップまたは永続ボーナス加算 */
      readonly type: 'UPGRADE_TILE';
      readonly targetTileInstanceId: TileInstanceId;
      readonly levelDelta?: number;
      readonly bonusCoinsDelta?: number;
      readonly bonusMultDelta?: number;
      readonly chargesDelta?: number;
    }
  | {
      /** マスを別の種類のマスへ上書き変換する（index 0 は変換不可） */
      readonly type: 'TRANSFORM_TILE';
      readonly targetTileInstanceId: TileInstanceId;
      readonly newTileDefId: TileDefId;
      readonly keepBonuses?: boolean;
    }
  | {
      /** マスにエンチャント（Golden / Amplified 等）を付与する */
      readonly type: 'ADD_TILE_MODIFIER';
      readonly targetTileInstanceId: TileInstanceId;
      readonly modifier: TileModifier;
    }
  | {
      /** マスを破壊し、デフォルトの基本コインマスへ戻す（破壊シナジーを誘発） */
      readonly type: 'DESTROY_TILE';
      readonly targetTileInstanceId: TileInstanceId;
      readonly replacementTileDefId?: TileDefId;
    }
  // --- レリック状態・アイテム生成・特殊救済操作 ---
  | {
      /** レリック自身のカスタムステート（スタック数など）を更新する */
      readonly type: 'UPDATE_SELF_STATE';
      readonly key: string;
      readonly operation: 'set' | 'add';
      readonly value: CustomStateValue;
    }
  | {
      /** レリック自身を破壊する（使い切りチャームや緊急身代わりチャーム用） */
      readonly type: 'DESTROY_SELF_RELIC';
    }
  | {
      /** ランダムまたは指定の消費アイテムをインベントリに追加する（空きがある場合） */
      readonly type: 'GRANT_CONSUMABLE';
      readonly consumableDefId?: ConsumableDefId;
      readonly rarityFilter?: Rarity;
    }
  | {
      /** ショップの割引率や無料リロール回数を変更する */
      readonly type: 'MODIFY_SHOP_STATE';
      readonly freeRerollsDelta?: number;
      readonly discountRateDelta?: number;
    }
  | {
      /** `ON_QUOTA_CHECK` にてノルマ未達でも強制的にラウンドクリア扱いにする（復活チャーム用） */
      readonly type: 'WAIVE_QUOTA_SHORTFALL';
    }
  | {
      /** プレイヤーにイベント選択肢を提示し、`TILE_CHOICE` フェーズへ移行させる */
      readonly type: 'PROMPT_TILE_CHOICE';
      readonly title: string;
      readonly description: string;
      readonly options: readonly TileChoiceOption[];
    }
  | {
      /** UI上に演出用のポップアップテキストを表示させる（例: "JACKPOT!", "LUCK UP!"） */
      readonly type: 'EMIT_CALLOUT';
      readonly message: string;
      readonly tone: 'neutral' | 'positive' | 'jackpot' | 'warning' | 'danger';
    };

// ============================================================================
// 6. ゲーム進行フェーズ・ショップ・全体の状態（GameState）
// ============================================================================

/** ゲームの状態マシンフェーズ */
export type GamePhase =
  | 'RUN_INIT'            // ラン初期設定・初期デッキ生成中
  | 'ROUND_START'         // ラウンド開始演出・目標金額＆ボス制約提示
  | 'PRE_ROLL'            // プレイヤー操作待ち（ロール、早期精算、消費アイテム使用、レリック並び替え可能）
  | 'ROLLING_AND_MOVING'  // ダイスロール〜移動〜停止フック解決中
  | 'TILE_CHOICE'         // イベントマス等の選択肢入力待ち
  | 'QUOTA_EVALUATION'    // ラウンド終了時の目標金額徴収・利子精算演出中
  | 'REWARD_DRAFT'        // ラウンド突破報酬（無料の新規マス3択→盤面上書き配置）選択中
  | 'SHOP'                // ラウンド間ショップ（チケットでレリック/ダイス、余剰コインでマス/消耗品/鍛冶/リロール）
  | 'RUN_VICTORY'         // 第8ラウンド目標達成（エンドレスモード突入選択可能）
  | 'GAME_OVER';          // 目標金額未達によるゲームオーバー

/** ラウンド（デッドライン）ごとのボス制約定義 */
export interface RoundModifier {
  readonly id: RoundModifierId;
  readonly name: string;
  readonly description: string;
  readonly iconKey: string;
  readonly hooks?: RelicHookMap;
}

/** 現在進行中のラウンド（ノルマ区間）情報 */
export interface RoundState {
  /** 現在のラウンド番号（1〜8、エンドレスは9〜） */
  readonly roundNumber: number;
  /** このラウンド終了時に徴収される目標コイン額（ノルマ） */
  readonly targetCoins: number;
  /** 現在の残りダイスロール回数 */
  readonly rollsRemaining: number;
  /** このラウンド開始時の最大ロール回数（基本 5） */
  readonly maxRolls: number;
  /** ラウンド内の現在ターン番号（1始まり） */
  readonly turnNumberInRound: number;
  /** このターン中有効な倍率（毎ターン開始時に `roundMultiplier` へリセット） */
  readonly turnMultiplier: number;
  /** このラウンド中有効な基礎倍率（初期値 1.0） */
  readonly roundMultiplier: number;
  /** 次のロールにのみ追加される一時ダイス定義IDリスト */
  readonly temporaryDiceDefIds: readonly DiceDefId[];
  /** ボスラウンド（3, 6, 8R等）で適用される特殊ルール・制約 */
  readonly activeModifier?: RoundModifier;
  /** `WAIVE_QUOTA_SHORTFALL` によってノルマ免除が発動済みの場合 true */
  readonly quotaWaived?: boolean;
}

/** プレイヤーの所持資産・装備状態 */
export interface PlayerState {
  /** 盤面上の現在位置インデックス（0 〜 23。ラウンドを跨いでも引き継がれる） */
  readonly positionIndex: number;
  /** 現在の所持コイン（ラウンド終了時にノルマ分が徴収され、余剰分をショップや利子運用に回す） */
  readonly coins: number;
  /** クローバーチケット所持数（レリック・ダイス購入用のコア通貨） */
  readonly tickets: number;
  /** 余剰コインに対する利子レート（初期値 0.1 = 10%） */
  readonly interestRate: number;
  /** 1ラウンドあたりの最大利子獲得上限（初期値 30コイン） */
  readonly interestCap: number;
  /** 確率発動系効果にかかる幸運ステータス（初期値 1.0） */
  readonly baseLuck: number;
  readonly turnLuckBonus: number;
  readonly roundLuckBonus: number;
  /** 毎ロール同時に振る装備中ダイス一覧（初期は1D6が1個、最大3個まで拡張可能） */
  readonly equippedDice: readonly DiceInstance[];
  readonly maxEquippedDice: number;
  /** 装備中のレリック一覧（slotIndex 昇順） */
  readonly relics: readonly RelicInstance[];
  readonly maxRelicSlots: number;
  /** 所持中の消費アイテム一覧 */
  readonly consumables: readonly ConsumableInstance[];
  readonly maxConsumableSlots: number;
}

/** ショップに並ぶ商品バリエーション（デュアル経済対応） */
export type ShopOfferItem =
  | { readonly itemKind: 'relic'; readonly defId: RelicDefId }
  | { readonly itemKind: 'dice'; readonly defId: DiceDefId }
  | { readonly itemKind: 'consumable'; readonly defId: ConsumableDefId }
  | { readonly itemKind: 'tile_pack'; readonly tileDefId: TileDefId }
  | {
      /** ダイス面鍛冶サービス（余剰コインで購入し、指定ダイスの1面を強化する） */
      readonly itemKind: 'dice_upgrade';
      readonly title: string;
      readonly description: string;
      readonly patch: Partial<Omit<DiceFace, 'faceIndex'>>;
    };

export interface ShopOffer {
  readonly offerId: ShopOfferId;
  readonly item: ShopOfferItem;
  readonly originalPrice: number;
  readonly currentPrice: number;
  /** レリック・ダイスは `'tickets'`、タイル・消耗品・面鍛冶は `'coins'` が基本 */
  readonly currency: 'coins' | 'tickets';
  readonly isSoldOut: boolean;
}

/** ショップフェーズの状態 */
export interface ShopState {
  readonly offers: readonly ShopOffer[];
  readonly rerollCount: number;
  readonly currentRerollCost: number;
  readonly freeRerollsRemaining: number;
  /** コイン商品の割引率 0.0〜1.0（例: 0.25 なら 25% OFF） */
  readonly discountRate: number;
}

/** ラウンド終了時の精算結果サマリ（UI表示用） */
export interface QuotaSettlementSummary {
  readonly cleared: boolean;
  readonly waivedByRelic: boolean;
  readonly coinsBeforeDeduction: number;
  readonly coinsDeducted: number;
  readonly excessCoins: number;
  readonly interestEarned: number;
  readonly earlyCashoutTickets: number;
  readonly roundClearRewardTickets: number;
}

/** `TILE_CHOICE` フェーズで保持される保留中のイベント選択肢 */
export interface PendingChoiceState {
  readonly source: EffectSource;
  readonly title: string;
  readonly description: string;
  readonly options: readonly TileChoiceOption[];
}

/** `REWARD_DRAFT` フェーズで提示されるラウンド突破報酬（盤面デッキ構築用の無料新規マス3択） */
export interface RewardDraftState {
  readonly settlement: QuotaSettlementSummary;
  /** 盤面に追加（既存マス index 1〜23 に上書き、同一種ならLv+1）可能なタイル候補3択 */
  readonly tileDraftOptions: readonly TileDefId[];
}

/** リザルト画面・統計表示用の累計スコアデータ */
export interface RunStats {
  readonly maxCoinsReached: number;
  readonly totalCoinsEarned: number;
  readonly totalTicketsEarned: number;
  readonly totalRollsExecuted: number;
  readonly totalEarlyCashouts: number;
  readonly totalLapsCompleted: number;
  readonly highestSingleTurnCoins: number;
  readonly highestTurnMultiplier: number;
  readonly relicsTriggeredCount: number;
}

/**
 * ゲーム全体の完全なシリアライズ可能ステート（Single State Tree）
 */
export interface GameState {
  /** セーブデータ互換性確認用スキーマバージョン */
  readonly schemaVersion: 1;
  /** ラン固有ID */
  readonly runId: string;
  /** 乱数シード文字列 */
  readonly seed: string;
  /** 決定論的PRNGの内部ステートカウンタ */
  readonly rngState: number;
  /** 現在のゲームフェーズ */
  readonly phase: GamePhase;
  /** エンドレスモード突入中かどうか */
  readonly isEndlessMode: boolean;
  /** プレイヤー状態 */
  readonly player: PlayerState;
  /** 盤面状態（24マス単一ループ） */
  readonly board: BoardState;
  /** 現在のラウンド状態 */
  readonly round: RoundState;
  /** 直近のダイスロール結果（UI表示用） */
  readonly lastRoll?: RollResult;
  /** イベント選択肢待ち状態（`phase === 'TILE_CHOICE'` 時のみ存在） */
  readonly pendingChoice?: PendingChoiceState;
  /** ラウンド突破報酬ドラフト状態（`phase === 'REWARD_DRAFT'` 時のみ存在） */
  readonly rewardDraft?: RewardDraftState;
  /** ショップ状態（`phase === 'SHOP'` 時のみ存在） */
  readonly shop?: ShopState;
  /** ラン累計統計 */
  readonly stats: RunStats;
}

// ============================================================================
// 7. プレイヤー入力アクション（UI -> Engine）と演出イベント（Engine -> UI）
// ============================================================================

/** UI担当がディスパッチする全プレイヤー操作アクション */
export type PlayerAction =
  | { readonly type: 'START_RUN'; readonly seed?: string }
  | { readonly type: 'ADVANCE_ROUND_START' }
  | { readonly type: 'ROLL_DICE' }
  | {
      /**
       * 早期精算アクション（`PRE_ROLL` 中に `player.coins >= round.targetCoins` かつ `rollsRemaining > 0` で実行可能）。
       * 残りロール数をチケットに変換して即座にラウンド精算へ進む。
       */
      readonly type: 'CASH_OUT_EARLY';
    }
  | {
      readonly type: 'USE_CONSUMABLE';
      readonly consumableInstanceId: ConsumableInstanceId;
      readonly targetTileId?: TileInstanceId;
      readonly targetDiceId?: DiceInstanceId;
      readonly targetRelicId?: RelicInstanceId;
    }
  | {
      /** レリックの発動順序（左→右）を入れ替える */
      readonly type: 'REORDER_RELICS';
      readonly orderedRelicInstanceIds: readonly RelicInstanceId[];
    }
  | {
      readonly type: 'SELL_RELIC';
      readonly relicInstanceId: RelicInstanceId;
    }
  | {
      readonly type: 'SELL_CONSUMABLE';
      readonly consumableInstanceId: ConsumableInstanceId;
    }
  | {
      readonly type: 'SELECT_TILE_CHOICE';
      readonly optionId: EventChoiceId;
    }
  | {
      /**
       * ラウンド報酬ドラフトでタイルを選んで盤面の指定インデックス（1〜23）に上書き配置する。
       * 配置先が同じ `TileDefId` の場合は上書きではなくそのマスの `level + 1` 強化となる。
       */
      readonly type: 'PICK_REWARD_TILE';
      readonly tileDefId: TileDefId;
      readonly targetBoardIndex: number;
    }
  | {
      /** ラウンド報酬のタイル配置をスキップしてショップへ進む */
      readonly type: 'SKIP_REWARD_TILE';
    }
  | {
      readonly type: 'BUY_SHOP_OFFER';
      readonly offerId: ShopOfferId;
      /** `tile_pack` 購入時に上書き/強化する盤面インデックス（1〜23） */
      readonly targetBoardIndex?: number;
      /** `dice` 購入時、既に最大ダイス数(3個)装備済みの場合に入れ替える既存ダイスID */
      readonly replaceDiceInstanceId?: DiceInstanceId;
      /** `dice_upgrade` 購入時に強化する対象ダイスIDと面インデックス */
      readonly targetDiceInstanceId?: DiceInstanceId;
      readonly targetFaceIndex?: number;
    }
  | { readonly type: 'REROLL_SHOP' }
  | { readonly type: 'LEAVE_SHOP' }
  | { readonly type: 'ENTER_ENDLESS_MODE' };

/**
 * UI・演出担当がアニメーション／SE再生キューとして消費する時系列イベントログ。
 * Engine は1回の `dispatch` で発生した全連鎖をこの配列に順序通り記録して返す。
 */
export type PresentationEvent =
  | { readonly type: 'PHASE_CHANGED'; readonly from: GamePhase; readonly to: GamePhase }
  | { readonly type: 'DICE_ROLLED'; readonly roll: RollResult }
  | {
      readonly type: 'DICE_REROLLED';
      readonly diceInstanceId: DiceInstanceId;
      readonly previousFace: DiceFace;
      readonly newFace: DiceFace;
      readonly source: EffectSource;
    }
  | {
      readonly type: 'STEPS_MODIFIED';
      readonly fromSteps: number;
      readonly toSteps: number;
      readonly source: EffectSource;
    }
  | {
      readonly type: 'PLAYER_STEPPED';
      readonly fromIndex: number;
      readonly toIndex: number;
      readonly stepNumber: number;
      readonly totalSteps: number;
    }
  | {
      readonly type: 'PLAYER_WARPED';
      readonly fromIndex: number;
      readonly toIndex: number;
      readonly source: EffectSource;
    }
  | {
      readonly type: 'LAP_COMPLETED';
      readonly lapCount: number;
      readonly exactStopOnStart: boolean;
    }
  | {
      readonly type: 'TILE_TRIGGERED';
      readonly tileInstanceId: TileInstanceId;
      readonly tileDefId: TileDefId;
      readonly tileIndex: number;
      readonly reason: 'pass' | 'land' | 'retrigger' | 'adjacent';
    }
  | {
      readonly type: 'RELIC_TRIGGERED';
      readonly relicInstanceId: RelicInstanceId;
      readonly relicDefId: RelicDefId;
      readonly slotIndex: number;
      readonly hook: GameHookType;
    }
  | {
      readonly type: 'COINS_CHANGED';
      readonly delta: number;
      readonly newTotal: number;
      readonly appliedMultiplier?: number;
      readonly source: EffectSource;
    }
  | {
      readonly type: 'TICKETS_CHANGED';
      readonly delta: number;
      readonly newTotal: number;
      readonly source: EffectSource;
    }
  | {
      readonly type: 'MULTIPLIER_CHANGED';
      readonly scope: 'turn' | 'round';
      readonly previousValue: number;
      readonly newValue: number;
      readonly source: EffectSource;
    }
  | {
      readonly type: 'ROLLS_REMAINING_CHANGED';
      readonly delta: number;
      readonly newRemaining: number;
      readonly source: EffectSource;
    }
  | {
      readonly type: 'EARLY_CASHOUT_EXECUTED';
      readonly unusedRolls: number;
      readonly ticketsAwarded: number;
    }
  | {
      readonly type: 'TILE_MUTATED';
      readonly tileIndex: number;
      readonly tileInstanceId: TileInstanceId;
      readonly mutation: 'upgraded' | 'transformed' | 'modifier_added' | 'destroyed';
      readonly source: EffectSource;
    }
  | {
      readonly type: 'ITEM_DESTROYED';
      readonly itemKind: 'relic' | 'tile';
      readonly instanceId: string;
      readonly defId: string;
    }
  | {
      readonly type: 'CALLOUT_MESSAGE';
      readonly message: string;
      readonly tone: 'neutral' | 'positive' | 'jackpot' | 'warning' | 'danger';
      readonly source: EffectSource;
    }
  | {
      readonly type: 'QUOTA_SETTLED';
      readonly settlement: QuotaSettlementSummary;
    };

// ============================================================================
// 8. モジュール間接続インターフェース（Data <-> Engine <-> UI）
// ============================================================================

/** ラウンドごとのノルマ金額・最大ロール数・クリア報酬テーブル設定 */
export interface RoundProgressionConfig {
  readonly roundNumber: number;
  readonly targetCoins: number;
  readonly baseMaxRolls: number;
  readonly clearRewardTickets: number;
  readonly isBossRound: boolean;
}

/**
 * 「アイテム・マスデータ担当」が構築してエクスポートする静的マスターデータレジストリ。
 */
export interface GameDataRegistry {
  readonly tiles: Readonly<Record<TileDefId, TileDefinition>>;
  readonly relics: Readonly<Record<RelicDefId, RelicDefinition>>;
  readonly dice: Readonly<Record<DiceDefId, DiceDefinition>>;
  readonly consumables: Readonly<Record<ConsumableDefId, ConsumableDefinition>>;
  readonly roundModifiers: Readonly<Record<RoundModifierId, RoundModifier>>;
  readonly roundProgression: readonly RoundProgressionConfig[];
  /** 新規ラン開始時の初期盤面タイル定義ID配列（長さは必ず 24、index 0 は start マス） */
  readonly initialBoardLayout: readonly TileDefId[];
  /** 新規ラン開始時の初期装備ダイス定義ID配列（初期は基本1D6が1個） */
  readonly initialDiceLoadout: readonly DiceDefId[];
  /** 新規ラン開始時に配布される初期消費アイテム定義ID配列（任意・イカサマダイス1個など） */
  readonly initialConsumables: readonly ConsumableDefId[];
}

/** Engine の1ステップ実行結果 */
export interface EngineStepResult {
  readonly nextState: GameState;
  readonly events: readonly PresentationEvent[];
  /** 不正なアクション（フェーズ不一致や通貨不足など）が拒否された場合のエラー理由 */
  readonly rejectedReason?: string;
}

/**
 * 「ゲームロジック担当」が実装し、「UI・演出担当」が呼び出す純粋ゲームエンジン契約。
 */
export interface IGameEngine {
  /** 新規ランの初期状態を生成する */
  createInitialState(
    registry: GameDataRegistry,
    seed?: string
  ): EngineStepResult;

  /** プレイヤーアクションを受け取り、次の状態と演出イベント列を純粋関数として返す */
  dispatch(
    state: GameState,
    action: PlayerAction,
    registry: GameDataRegistry
  ): EngineStepResult;
}
