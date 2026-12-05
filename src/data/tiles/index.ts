import type { TileDefId, TileDefinition } from '../../types/game';
import { chloeTiles } from '../chloeItems';
import { toRecordById } from '../helpers';
import { economyTiles } from './economyTiles';
import { specialTiles } from './specialTiles';
import { synergyTiles } from './synergyTiles';

export { economyTiles, synergyTiles, specialTiles, chloeTiles };

export const allTileDefinitions: readonly TileDefinition[] = [
  ...economyTiles,
  ...synergyTiles,
  ...specialTiles,
  ...chloeTiles,
];

export const tileCatalog: Readonly<Record<TileDefId, TileDefinition>> =
  toRecordById(allTileDefinitions);
