import type { GameDataRegistry } from '../types/game';
import { consumableCatalog } from './consumables/consumableCatalog';
import { diceCatalog } from './dice/diceCatalog';
import {
  initialBoardLayout,
  initialConsumables,
  initialDiceLoadout,
  roundProgression,
} from './progression';
import { relicCatalog } from './relics';
import { roundModifierCatalog } from './roundModifiers';
import { tileCatalog } from './tiles';

/**
 * 『CloverSugoroku』標準の静的マスターデータレジストリ
 * - マス定義: 28種
 * - レリック定義: 36種
 * - ダイス定義: 10種
 * - 消費アイテム定義: 14種
 * - ボスラウンド制約: 8種
 */
export const defaultRegistry: GameDataRegistry = Object.freeze({
  tiles: tileCatalog,
  relics: relicCatalog,
  dice: diceCatalog,
  consumables: consumableCatalog,
  roundModifiers: roundModifierCatalog,
  roundProgression,
  initialBoardLayout,
  initialDiceLoadout,
  initialConsumables,
});
