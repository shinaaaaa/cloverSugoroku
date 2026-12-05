import React from 'react';
import {
  Clover,
  Coins,
  Flame,
  Dices,
  Skull,
  Sparkles,
  Crown,
  Zap,
  Repeat,
  ShieldAlert,
  Hammer,
  ShoppingBag,
  HelpCircle,
  Compass,
  Gem,
  Ticket,
  TrendingUp,
  Lock,
  Hourglass,
  Heart,
  Wrench,
  Star,
  Flag,
} from 'lucide-react';
import type {
  DiceFace,
  DiceFaceType,
  Rarity,
  RollComboType,
  SynergyTag,
  TileCategory,
  TileModifierType,
} from '../../types/game';

interface GameIconProps {
  readonly iconKey?: string;
  readonly fallbackCategory?: TileCategory;
  readonly size?: number;
}

export const GameIcon: React.FC<GameIconProps> = ({
  iconKey = '',
  fallbackCategory,
  size = 16,
}) => {
  const trimmed = iconKey.trim();

  // If the data catalog provides an emoji directly, render it crisply
  if (trimmed.length > 0 && /[^\x00-\x7F]/.test(trimmed)) {
    return (
      <span style={{ fontSize: `${size}px`, lineHeight: 1 }} aria-hidden="true">
        {trimmed}
      </span>
    );
  }

  const key = trimmed.toLowerCase();

  if (key.includes('clover') || key.includes('luck') || key.includes('leaf')) {
    return <Clover size={size} />;
  }
  if (key.includes('ticket') || key.includes('voucher') || key.includes('coupon')) {
    return <Ticket size={size} />;
  }
  if (key.includes('start') || key.includes('payday') || key.includes('flag')) {
    return <Flag size={size} />;
  }
  if (
    key.includes('coin') ||
    key.includes('gold') ||
    key.includes('bank') ||
    key.includes('vault') ||
    key.includes('interest') ||
    key.includes('money')
  ) {
    return <Coins size={size} />;
  }
  if (key.includes('gem') || key.includes('diamond') || key.includes('jewel') || key.includes('ruby')) {
    return <Gem size={size} />;
  }
  if (key.includes('mult') || key.includes('fire') || key.includes('flame') || key.includes('heat')) {
    return <Flame size={size} />;
  }
  if (key.includes('trend') || key.includes('scale') || key.includes('grow')) {
    return <TrendingUp size={size} />;
  }
  if (key.includes('dice') || key.includes('die') || key.includes('roll') || key.includes('gamble') || key.includes('slot')) {
    return <Dices size={size} />;
  }
  if (key.includes('skull') || key.includes('curse') || key.includes('death') || key.includes('poison')) {
    return <Skull size={size} />;
  }
  if (key.includes('tax') || key.includes('hazard') || key.includes('trap') || key.includes('alert') || key.includes('debt')) {
    return <ShieldAlert size={size} />;
  }
  if (key.includes('warp') || key.includes('boost') || key.includes('coil') || key.includes('bolt') || key.includes('zap')) {
    return <Zap size={size} />;
  }
  if (key.includes('gate') || key.includes('pass') || key.includes('compass') || key.includes('lap')) {
    return <Compass size={size} />;
  }
  if (key.includes('chain') || key.includes('retrigger') || key.includes('echo') || key.includes('repeat') || key.includes('mirror')) {
    return <Repeat size={size} />;
  }
  if (key.includes('forge') || key.includes('anvil') || key.includes('hammer') || key.includes('upgrade')) {
    return <Hammer size={size} />;
  }
  if (key.includes('machine') || key.includes('gear') || key.includes('wrench') || key.includes('cog')) {
    return <Wrench size={size} />;
  }
  if (key.includes('shop') || key.includes('merchant') || key.includes('market') || key.includes('bag')) {
    return <ShoppingBag size={size} />;
  }
  if (key.includes('crown') || key.includes('boss') || key.includes('king') || key.includes('vip')) {
    return <Crown size={size} />;
  }
  if (key.includes('lock') || key.includes('seal') || key.includes('chain_lock')) {
    return <Lock size={size} />;
  }
  if (key.includes('time') || key.includes('clock') || key.includes('hour')) {
    return <Hourglass size={size} />;
  }
  if (key.includes('heart') || key.includes('life') || key.includes('revive') || key.includes('food')) {
    return <Heart size={size} />;
  }
  if (key.includes('seven') || key.includes('7') || key.includes('star') || key.includes('jackpot')) {
    return <Star size={size} />;
  }
  if (key.includes('event') || key.includes('question') || key.includes('mystery') || key.includes('choice')) {
    return <HelpCircle size={size} />;
  }

  switch (fallbackCategory) {
    case 'start':
      return <Flag size={size} />;
    case 'coin':
      return <Coins size={size} />;
    case 'multiplier':
      return <Flame size={size} />;
    case 'clover':
      return <Clover size={size} />;
    case 'gate':
      return <Compass size={size} />;
    case 'gamble':
      return <Dices size={size} />;
    case 'shop':
      return <ShoppingBag size={size} />;
    case 'upgrade':
      return <Hammer size={size} />;
    case 'warp':
      return <Zap size={size} />;
    case 'hazard':
      return <Skull size={size} />;
    case 'event':
      return <HelpCircle size={size} />;
    default:
      return <Sparkles size={size} />;
  }
};

export function formatNum(n: number): string {
  return Math.floor(n).toLocaleString('ja-JP');
}

export function getRarityLabel(rarity: Rarity): string {
  switch (rarity) {
    case 'common':
      return 'COMMON';
    case 'uncommon':
      return 'UNCOMMON';
    case 'rare':
      return 'RARE';
    case 'epic':
      return 'EPIC';
    case 'legendary':
      return 'LEGENDARY';
    case 'cursed':
      return 'CURSED';
  }
}

export function getComboLabel(combo: RollComboType): string {
  switch (combo) {
    case 'pair':
      return 'PAIR!';
    case 'triple':
      return 'TRIPLE!';
    case 'straight':
      return 'STRAIGHT!';
    case 'lucky_seven':
      return 'LUCKY 7!';
    case 'snake_eyes':
      return 'SNAKE EYES!';
    case 'all_even':
      return 'ALL EVEN!';
    case 'all_odd':
      return 'ALL ODD!';
  }
}

export function getDiceFaceLabel(faceType: DiceFaceType): string {
  switch (faceType) {
    case 'normal':
      return 'STD';
    case 'gold':
      return 'GOLD';
    case 'clover':
      return 'CLVR';
    case 'multiplier':
      return 'MULT';
    case 'reroll':
      return 'FREE';
    case 'skull':
      return 'SKULL';
    case 'wild':
      return 'WILD';
  }
}

export function getDiceFaceBonusSummary(face: DiceFace): string {
  const parts: string[] = [];
  if (face.bonusCoins) parts.push(`+${face.bonusCoins}🪙`);
  if (face.bonusMult) parts.push(`+${face.bonusMult}x`);
  if (face.bonusTickets) parts.push(`+${face.bonusTickets}🎟️`);
  if (parts.length > 0) return parts.join(' ');
  return getDiceFaceLabel(face.faceType);
}

export function getTileModifierInfo(type: TileModifierType): {
  readonly icon: string;
  readonly label: string;
} {
  switch (type) {
    case 'golden':
      return { icon: '✨', label: 'Golden (獲得コイン2倍)' };
    case 'clover_blessed':
      return { icon: '🍀', label: 'Blessed (発動時+1🎟️)' };
    case 'amplified':
      return { icon: '⚡', label: 'Amplified (再発動+1)' };
    case 'fragile':
      return { icon: '🥂', label: 'Fragile (発動後崩壊)' };
    case 'frozen':
      return { icon: '❄️', label: 'Frozen (凍結・無効)' };
    case 'cursed_mark':
      return { icon: '🩸', label: 'Cursed (自傷/両隣2倍)' };
  }
}

export function getSynergyTagLabel(tag: SynergyTag): string {
  switch (tag) {
    case 'clover':
      return '🍀Clover';
    case 'gold':
      return '🪙Gold';
    case 'multiplier':
      return '🔥Mult';
    case 'gamble':
      return '🎰Gamble';
    case 'lucky_7':
      return '7️⃣Lucky7';
    case 'odd':
      return '奇数Odd';
    case 'even':
      return '偶数Even';
    case 'lap':
      return '🏁Lap';
    case 'pass':
      return '⏩Pass';
    case 'chain':
      return '⚡Chain';
    case 'hazard':
      return '⚠️Hazard';
    case 'cursed':
      return '💀Cursed';
    case 'food':
      return '🍒Food';
    case 'machine':
      return '⚙️Mech';
    case 'shop':
      return '🛎️Shop';
    case 'warp':
      return '🌀Warp';
  }
}

/**
 * 7x7 ペリメーター外周時計回り24マスのCSS Grid座標（1-indexed）を返す。
 * - 上辺 0..6   -> row 1, col 1..7
 * - 右辺 7..11  -> row 2..6, col 7
 * - 下辺 12..18 -> row 7, col 7..1 (逆順)
 * - 左辺 19..23 -> row 6..2, col 1 (逆順)
 */
export function getPerimeterGridPosition(tileIndex: number): {
  readonly row: number;
  readonly col: number;
} {
  const idx = ((tileIndex % 24) + 24) % 24;
  if (idx <= 6) {
    return { row: 1, col: idx + 1 };
  }
  if (idx <= 11) {
    return { row: idx - 5, col: 7 };
  }
  if (idx <= 18) {
    return { row: 7, col: 19 - idx };
  }
  return { row: 25 - idx, col: 1 };
}
