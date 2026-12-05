import type { RelicDefId, RelicDefinition } from '../../types/game';
import { chloeRelics } from '../chloeItems';
import { toRecordById } from '../helpers';
import { cloverAndDiceRelics } from './cloverAndDiceRelics';
import { hazardAndChainRelics } from './hazardAndChainRelics';
import { movementAndEconomyRelics } from './movementAndEconomyRelics';

export { cloverAndDiceRelics, movementAndEconomyRelics, hazardAndChainRelics, chloeRelics };

export const allRelicDefinitions: readonly RelicDefinition[] = [
  ...cloverAndDiceRelics,
  ...movementAndEconomyRelics,
  ...hazardAndChainRelics,
  ...chloeRelics,
];

export const relicCatalog: Readonly<Record<RelicDefId, RelicDefinition>> =
  toRecordById(allRelicDefinitions);
