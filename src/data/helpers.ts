import type {
  GameHookType,
  HookContext,
  RelicDefinition,
  RelicInstance,
  TileDefinition,
  TileInstance,
} from '../types/game';

/**
 * 浮動小数点誤差を防ぐための小数第2位丸めヘルパー
 */
export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * マスのレベルと永続コインボーナスを考慮した基礎コイン出力を計算する
 */
export function calcScaledTileCoins(baseCoins: number, tile: TileInstance): number {
  return Math.max(0, Math.round(baseCoins * tile.level + tile.permanentBonusCoins));
}

/**
 * マスのレベルと永続倍率ボーナスを考慮した倍率加算量を計算する
 */
export function calcScaledTileMult(baseMult: number, tile: TileInstance): number {
  return Math.max(0, round2(baseMult * tile.level + tile.permanentBonusMult));
}

/**
 * 盤面上の特定定義IDまたはインデックスから自身のTileInstanceを取得する（ON_LAP_COMPLETE等の汎用フック用）
 */
export function getSelfTile(ctx: HookContext<GameHookType>): TileInstance | undefined {
  const src = ctx.selfSource;
  if (src.kind !== 'tile') {
    return ctx.state.board.tiles[0];
  }
  const byId = ctx.state.board.tiles.find((t) => t.instanceId === src.instanceId);
  if (byId) return byId;
  return ctx.state.board.tiles[src.tileIndex];
}

/**
 * 24マス円環盤面における両隣（前後1マス）のTileInstanceを取得する
 */
export function getAdjacentTiles(
  tiles: readonly TileInstance[],
  centerIndex: number,
): readonly TileInstance[] {
  const len = tiles.length;
  if (len === 0) return [];
  const prevIdx = (centerIndex - 1 + len) % len;
  const nextIdx = (centerIndex + 1) % len;
  const result: TileInstance[] = [];
  if (tiles[prevIdx] && prevIdx !== centerIndex) result.push(tiles[prevIdx]);
  if (tiles[nextIdx] && nextIdx !== centerIndex && nextIdx !== prevIdx) {
    result.push(tiles[nextIdx]);
  }
  return result;
}

/**
 * フック評価中のレリック自身のRelicInstanceを取得する
 */
export function getSelfRelic(ctx: HookContext<GameHookType>): RelicInstance | undefined {
  const src = ctx.selfSource;
  if (src.kind !== 'relic') return undefined;
  return ctx.state.player.relics.find((r) => r.instanceId === src.instanceId);
}

/**
 * レリックのカスタムステートから数値を安全に読み取る
 */
export function getRelicNumberState(
  relic: RelicInstance | undefined,
  key: string,
  fallback: number,
): number {
  if (!relic) return fallback;
  const val = relic.state[key];
  return typeof val === 'number' ? val : fallback;
}

/**
 * 配列レコード化ヘルパー（idをキーとしたイミュータブル辞書を生成）
 */
export function toRecordById<T extends { readonly id: string }>(
  items: readonly T[],
): Readonly<Record<string, T>> {
  const record: Record<string, T> = {};
  for (const item of items) {
    record[item.id] = item;
  }
  return Object.freeze(record);
}

export type AnyCatalogDef = TileDefinition | RelicDefinition;
