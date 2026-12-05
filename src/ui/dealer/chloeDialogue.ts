import type {
  GameDataRegistry,
  GameState,
  PresentationEvent,
} from '../../types/game';

export type ChloeExpression = 'idle' | 'smug' | 'flustered' | 'shop';
export type ChloeOutfit = 'normal' | 'bonus';
export type ChloeBondStage = 'cold' | 'warming' | 'confidant';

export interface ChloeDialogueEntry {
  readonly expression: ChloeExpression;
  readonly text: string;
}

const ASSET_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';

export const CHLOE_PORTRAIT_URLS: Readonly<Record<ChloeExpression, string>> = {
  idle: `${ASSET_BASE}assets/chloe/chloe_idle.jpg`,
  smug: `${ASSET_BASE}assets/chloe/chloe_smug.jpg`,
  flustered: `${ASSET_BASE}assets/chloe/chloe_flustered.jpg`,
  shop: `${ASSET_BASE}assets/chloe/chloe_shop.jpg`,
};

export const CHLOE_BONUS_PORTRAIT_URLS: Readonly<
  Record<ChloeExpression, string>
> = {
  idle: `${ASSET_BASE}assets/chloe/chloe_bonus_idle.jpg`,
  smug: `${ASSET_BASE}assets/chloe/chloe_bonus_smug.jpg`,
  flustered: `${ASSET_BASE}assets/chloe/chloe_bonus_flustered.jpg`,
  shop: `${ASSET_BASE}assets/chloe/chloe_bonus_shop.jpg`,
};

export function getChloePortraitUrl(
  expression: ChloeExpression,
  outfit: ChloeOutfit = 'normal',
): string {
  return outfit === 'bonus'
    ? CHLOE_BONUS_PORTRAIT_URLS[expression]
    : CHLOE_PORTRAIT_URLS[expression];
}

export function getChloeBondStage(
  roundNumber: number,
  isEndlessMode = false,
): ChloeBondStage {
  if (isEndlessMode || roundNumber >= 6) return 'confidant';
  if (roundNumber >= 3) return 'warming';
  return 'cold';
}

export function getChloeBondLabel(stage: ChloeBondStage): string {
  switch (stage) {
    case 'cold':
      return '店番・案内';
    case 'warming':
      return '深夜の世間話';
    case 'confidant':
      return '閉店後の部屋';
  }
}

function pickRandom(lines: readonly ChloeDialogueEntry[]): ChloeDialogueEntry {
  if (lines.length === 0) {
    return { expression: 'idle', text: '……次、振れば。' };
  }
  const idx = Math.floor(Math.random() * lines.length);
  return lines[idx] ?? lines[0];
}

// ============================================================================
// ラウンド別（CHLOE_BIBLE.md §5 準拠：距離感は一定、デレなし、日常と匂わせ）
// ============================================================================

const ROUND_TOPIC_LINES: Readonly<Record<number, readonly ChloeDialogueEntry[]>> = {
  1: [
    {
      expression: 'idle',
      text: '……そこ座って。説明は面倒だから、サイコロ振ればわかる。……これ、お茶。変なのは入ってない……多分。',
    },
    {
      expression: 'idle',
      text: '……私はただの店番。数字が揃えばそれでいいから、好きに回して。',
    },
  ],
  2: [
    {
      expression: 'idle',
      text: '……お茶、もう飲んだ？ ちょっと視界がチカチカしても、ここの照明のせいだから。',
    },
    {
      expression: 'idle',
      text: '……余ったコインは置いておけば利子がつくよ。……細かい計算は台が勝手にやるから。',
    },
  ],
  3: [
    {
      expression: 'idle',
      text: '……今日の夜ご飯、味噌のカップ麺。昨日もそれ。……選ぶのが面倒なだけ。',
    },
    {
      expression: 'smug',
      text: '……この回、オーナーの変な制限かかってるね。……私は直せないから、そのままやって。',
    },
  ],
  4: [
    {
      expression: 'idle',
      text: '……後ろのラジカセ、うるさい？ 小さくしとく。……古い夜の曲、好きなだけ。',
    },
    {
      expression: 'idle',
      text: '……コンビニのチーズ蒸しパン、半分食べる？ ……いや、あとでにしとく。',
    },
  ],
  5: [
    {
      expression: 'idle',
      text: '……前は地上で、数字を揃えるだけの仕事してた。……0.01円ズレただけで一晩潰れるやつ。',
    },
    {
      expression: 'idle',
      text: '……電卓叩く音だけは今でも好き。意味のない暗算なら、誰にも怒られないし。',
    },
  ],
  6: [
    {
      expression: 'idle',
      text: '……この首の鍵？ 前に借りてた部屋のやつ。もう開かないよ。外すのが面倒なだけ。',
    },
    {
      expression: 'smug',
      text: '……だいぶ目が冴えてる顔してるね。こっちは眠いんだけど。ノルマ高いから気をつけて。',
    },
  ],
  7: [
    {
      expression: 'idle',
      text: '……なんで地下にいるかって？ 静かだったから。それだけ。……ここは数字が合わなくても怒られないし。',
    },
    {
      expression: 'idle',
      text: '……朝日は苦手。午後2時に目覚まし3つ鳴らして、やっと起きるくらいでちょうどいい。',
    },
  ],
  8: [
    {
      expression: 'idle',
      text: '……これが最後の枠。抜けたらお疲れさま。……お茶、冷めてるけど飲んでいけば。',
    },
    {
      expression: 'smug',
      text: '……オーナーの置き手紙、『数字は合ってる？』だって。……あんたの出目、だいぶ狂ってるけどね。',
    },
  ],
};

const SMALL_TALK_LINES: Record<ChloeBondStage, readonly ChloeDialogueEntry[]> = {
  cold: [
    {
      expression: 'idle',
      text: '……何。こっち見ても出目は変わらないよ。',
    },
    {
      expression: 'smug',
      text: '……手が止まってるけど。暗算でもしてるの？',
    },
    {
      expression: 'idle',
      text: '……その緑のお茶、ぬるいでしょ。ケトル沸かすの面倒だっただけ。',
    },
  ],
  warming: [
    {
      expression: 'idle',
      text: '……缶コーヒー、振って残量確かめるの癖なんだよね。……まだ半分ある。',
    },
    {
      expression: 'idle',
      text: '……深夜ラジオ、昔よくハガキ送ってた。……ペンネームは言わない。絶対。',
    },
    {
      expression: 'idle',
      text: '……冷凍のから揚げ、温めすぎて端っこ固くなったやつが好き。……変かな。',
    },
    {
      expression: 'smug',
      text: '……盤面がカラフルになって見えるなら、だいぶ回ってきてるね。私はいつも通りだけど。',
    },
  ],
  confidant: [
    {
      expression: 'idle',
      text: '……退職届、封筒に入れてポストに落とした日の帰り道、ここ見つけたんだよね。灯りだけついてて。',
    },
    {
      expression: 'idle',
      text: '……帰る場所がないわけじゃないよ。帰らなくていいだけ。',
    },
    {
      expression: 'idle',
      text: '……あんた、数字が跳ねるたびに楽しそうだね。私はエクセルのエラー見るだけで胃が痛かったけど。',
    },
    {
      expression: 'smug',
      text: '……座卓の横の布団、踏まないでね。畳むの面倒だから敷きっぱなしなだけ。',
    },
  ],
};

const SHOP_ENTER_LINES: Record<ChloeBondStage, readonly ChloeDialogueEntry[]> = {
  cold: [
    {
      expression: 'shop',
      text: '……チケットあるなら棚のものと替えるよ。おすすめは聞かないで。',
    },
    {
      expression: 'shop',
      text: '……ノルマ引いた残りの小銭、利子にするか使うかは勝手に決めて。',
    },
  ],
  warming: [
    {
      expression: 'shop',
      text: '……私の私物も混ざってるけど、値段ついてるやつなら持ってっていいよ。',
    },
    {
      expression: 'shop',
      text: '……レリックは左から順番に動くよ。足し算が左、掛け算が右。……基本でしょ。',
    },
  ],
  confidant: [
    {
      expression: 'shop',
      text: '……段ボールの奥から変なのも出しといた。帳簿なんて誰も見ないから好きに取って。',
    },
    {
      expression: 'shop',
      text: '……お茶、もう一杯淹れようか。……あんた、まだ目ギラついてるけど。',
    },
  ],
};

// ============================================================================
// 1振りのスコア帯リアクション（CHLOE_BIBLE.md §7 完全準拠）
// ============================================================================

export function getChloeRollSummaryLine(
  coinsDeltaInRoll: number,
  targetCoins: number,
  finalTurnMult: number,
): ChloeDialogueEntry {
  const safeTarget = Math.max(1, targetCoins);
  const ratio = coinsDeltaInRoll / safeTarget;

  if (coinsDeltaInRoll < 0) {
    return pickRandom([
      { expression: 'smug', text: '……あー。痛そう。他人事だけど。' },
      { expression: 'smug', text: '……そこ踏むんだ。わざとじゃないなら不器用だね。' },
    ]);
  }

  if (ratio >= 1.0) {
    return pickRandom([
      { expression: 'flustered', text: '……一振りでノルマ全部？ ……お疲れ。お茶、飲む？' },
      { expression: 'flustered', text: '……は？ ……今の1回で終わったんだけど。台、壊れてないよね。' },
    ]);
  }

  if (finalTurnMult >= 5.0 && ratio >= 0.2) {
    return pickRandom([
      { expression: 'flustered', text: '……数字が勝手に膨らんでいくの、見てて気持ち悪くない？' },
      { expression: 'flustered', text: '……ちょっと。桁の増え方がおかしいんだけど……まあ、いいか。' },
    ]);
  }

  if (ratio >= 0.35) {
    return pickRandom([
      { expression: 'flustered', text: '……は？ ……計算、合わないんだけど。……まあ、いいか。' },
      { expression: 'flustered', text: '……ずいぶん鳴るね。近所いないから別にいいけど。' },
    ]);
  }

  if (ratio >= 0.15) {
    return pickRandom([
      { expression: 'flustered', text: '……何今の。……ちょっと暗算し直す。' },
      { expression: 'idle', text: '……ふーん。今の1振り、悪くないじゃん。' },
    ]);
  }

  if (ratio >= 0.05) {
    return pickRandom([
      { expression: 'idle', text: '……お。ちょっと増えた。' },
      { expression: 'idle', text: '……まあ、順当。次もそのくらい出せば足りるでしょ。' },
    ]);
  }

  if (ratio >= 0.01) {
    return pickRandom([
      { expression: 'idle', text: '……まあ、ゼロよりはマシ。' },
      { expression: 'smug', text: '……地味だね。嫌いじゃないけど、ノルマ間に合うの？' },
    ]);
  }

  return pickRandom([
    { expression: 'smug', text: '……ちまちま。今の、音だけ派手。' },
    { expression: 'smug', text: '……それだけ？ 小銭拾ってるみたいだね。' },
  ]);
}

const SITUATION_LINES = {
  splash_welcome: [
    {
      expression: 'idle',
      text: '……ああ、いらっしゃい。靴そのままでいいから、奥の座卓に座って。今お茶出す。',
    },
  ],
  early_cashout: [
    {
      expression: 'shop',
      text: '……早上がり？ 私もそれがいい。ほら、余ったロール分のチケット。',
    },
    {
      expression: 'idle',
      text: '……深追いしないんだ。賢いね、つまらないけど。',
    },
  ],
  quota_met_pre_roll: [
    {
      expression: 'idle',
      text: '……ノルマはもう足りてるよ。早上がりするならチケット渡すけど、まだ回すの？',
    },
    {
      expression: 'smug',
      text: '……足りてるのにまだ振るんだ。目、だいぶキマってるよ。',
    },
  ],
  low_rolls_pinch: [
    {
      expression: 'smug',
      text: '……あと1回しかないけど、計算合ってる？',
    },
    {
      expression: 'smug',
      text: '……全然足りてないじゃん。何か仕込んでるなら今のうちに使えば。',
    },
  ],
  hazard_hit: [
    {
      expression: 'smug',
      text: '……あー。痛そう。ちゃんと前見て振ればいいのに。',
    },
    {
      expression: 'idle',
      text: '……削られたね。まあ、そういう日もあるでしょ。',
    },
  ],
  dice_combo: [
    {
      expression: 'flustered',
      text: '……へえ、綺麗な目。イカサマじゃないなら大したもんだけど。',
    },
  ],
  snake_eyes: [
    {
      expression: 'smug',
      text: '……1のゾロ目。渋いね、嫌いじゃないけど。',
    },
  ],
  lap_payday: [
    {
      expression: 'idle',
      text: '……1周。ほら、周回分のコイン。基礎倍率も少し足しといた。',
    },
    {
      expression: 'flustered',
      text: '……0番ぴったり。規定通り2倍出しとくよ。変な運の使い方してるね。',
    },
  ],
  reward_draft: [
    {
      expression: 'shop',
      text: '……ノルマ分は引いといた。おまけのマス、同じやつに重ねればレベル上がるから好きに置いて。',
    },
  ],
  quota_waived: [
    {
      expression: 'flustered',
      text: '……あ。身代わりが壊れた。……まあ、規定上はセーフだから通しとくよ。',
    },
  ],
  shop_buy_cursed: [
    {
      expression: 'smug',
      text: '……それ取るんだ。ろくなもんじゃないけど、返品は聞かないよ。',
    },
  ],
  shop_buy_general: [
    {
      expression: 'shop',
      text: '……はい。使い方は自分で考えて。',
    },
    {
      expression: 'idle',
      text: '……それ持ってくんだ。まあ、好きにすれば。',
    },
  ],
  outfit_changed_bonus: [
    {
      expression: 'idle',
      text: '……部屋の中、ちょっと蒸し暑いだけ。ジロジロ見ないで、手元見なよ。',
    },
  ],
  outfit_changed_normal: [
    {
      expression: 'idle',
      text: '……シャツのボタン？ ああ、戻しといた。少し肌寒くなってきたし。',
    },
  ],
  action_rejected: [
    {
      expression: 'smug',
      text: '……足りないか、今は使えないよ。落ち着いて見なよ。',
    },
  ],
  victory: [
    {
      expression: 'idle',
      text: '……8枠ぜんぶ揃えたんだ。お疲れ。……冷めたお茶しかないけど、もう少し居る？',
    },
  ],
  endless_enter: [
    {
      expression: 'smug',
      text: '……まだやるんだ。ほんとに物好きだね。……いいよ、眠くなるまで見ててあげる。',
    },
  ],
  game_over: [
    {
      expression: 'idle',
      text: '……はい、そこまで。数字、足りなかったね。……また暇な夜に来れば。店はずっと開いてるし。',
    },
  ],
} as const satisfies Record<string, readonly ChloeDialogueEntry[]>;

export function getChloeRoundStartLine(state: GameState): ChloeDialogueEntry {
  const byRound = ROUND_TOPIC_LINES[state.round.roundNumber];
  if (byRound && byRound.length > 0) {
    return state.round.activeModifier && byRound[1] ? byRound[1] : pickRandom(byRound);
  }
  return getChloeSmallTalkLine(state);
}

export function getChloeSmallTalkLine(state: GameState): ChloeDialogueEntry {
  const stage = getChloeBondStage(state.round.roundNumber, state.isEndlessMode);
  return pickRandom(SMALL_TALK_LINES[stage]);
}

export function getChloeShopLine(state: GameState): ChloeDialogueEntry {
  const stage = getChloeBondStage(state.round.roundNumber, state.isEndlessMode);
  return pickRandom(SHOP_ENTER_LINES[stage]);
}

export function getChloePhaseArrivalLine(state: GameState): ChloeDialogueEntry {
  switch (state.phase) {
    case 'ROUND_START':
      return getChloeRoundStartLine(state);
    case 'REWARD_DRAFT':
      return pickRandom(SITUATION_LINES.reward_draft);
    case 'SHOP':
      return getChloeShopLine(state);
    case 'RUN_VICTORY':
      return pickRandom(SITUATION_LINES.victory);
    case 'GAME_OVER':
      return pickRandom(SITUATION_LINES.game_over);
    case 'PRE_ROLL': {
      if (
        state.player.coins >= state.round.targetCoins &&
        state.round.rollsRemaining > 0
      ) {
        return pickRandom(SITUATION_LINES.quota_met_pre_roll);
      }
      if (
        state.round.rollsRemaining === 1 &&
        state.player.coins < state.round.targetCoins * 0.75
      ) {
        return pickRandom(SITUATION_LINES.low_rolls_pinch);
      }
      return getChloeSmallTalkLine(state);
    }
    default:
      return getChloeSmallTalkLine(state);
  }
}

export function getChloeReactionForEvent(
  event: PresentationEvent,
  _nextState: GameState,
  registry: GameDataRegistry,
): ChloeDialogueEntry | null {
  switch (event.type) {
    case 'EARLY_CASHOUT_EXECUTED':
      return pickRandom(SITUATION_LINES.early_cashout);

    case 'DICE_ROLLED': {
      if (event.roll.combos.includes('snake_eyes')) {
        return pickRandom(SITUATION_LINES.snake_eyes);
      }
      if (event.roll.combos.length > 0) {
        return pickRandom(SITUATION_LINES.dice_combo);
      }
      return null;
    }

    case 'LAP_COMPLETED':
      return event.exactStopOnStart
        ? SITUATION_LINES.lap_payday[1]
        : SITUATION_LINES.lap_payday[0];

    case 'TILE_TRIGGERED': {
      if (event.reason === 'land') {
        const def = registry.tiles[event.tileDefId];
        if (def?.chloeComment) {
          return { expression: 'idle', text: def.chloeComment };
        }
        if (def?.category === 'hazard') {
          return pickRandom(SITUATION_LINES.hazard_hit);
        }
      }
      return null;
    }

    case 'QUOTA_SETTLED': {
      if (event.settlement.waivedByRelic) {
        return pickRandom(SITUATION_LINES.quota_waived);
      }
      return null;
    }

    default:
      return null;
  }
}

export function getChloeOutfitToggleLine(outfit: ChloeOutfit): ChloeDialogueEntry {
  return outfit === 'bonus'
    ? SITUATION_LINES.outfit_changed_bonus[0]
    : SITUATION_LINES.outfit_changed_normal[0];
}

export function getChloeRejectedLine(): ChloeDialogueEntry {
  return pickRandom(SITUATION_LINES.action_rejected);
}

export function getChloeShopPurchaseLine(
  isCursed: boolean,
  customComment?: string,
): ChloeDialogueEntry {
  if (customComment) {
    return { expression: 'shop', text: customComment };
  }
  return isCursed
    ? pickRandom(SITUATION_LINES.shop_buy_cursed)
    : pickRandom(SITUATION_LINES.shop_buy_general);
}

export function getChloeEndlessLine(): ChloeDialogueEntry {
  return pickRandom(SITUATION_LINES.endless_enter);
}

export function getChloeSplashLine(): ChloeDialogueEntry {
  return pickRandom(SITUATION_LINES.splash_welcome);
}
