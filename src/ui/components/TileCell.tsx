import React from 'react';
import type {
  TileDefinition,
  TileInstance,
} from '../../types/game';
import {
  GameIcon,
  getPerimeterGridPosition,
  getTileModifierInfo,
} from '../utils/iconMapper';

export type TilePlacementPreview =
  | 'none'
  | 'lvup'
  | 'overwrite'
  | 'consumable_target'
  | 'disabled';

interface TileCellProps {
  readonly tile: TileInstance;
  readonly tileDef: TileDefinition;
  readonly hasPlayer: boolean;
  readonly isSelected: boolean;
  readonly isTriggered: boolean;
  readonly isMutated: boolean;
  readonly placementPreview: TilePlacementPreview;
  readonly onSelect: () => void;
  readonly onHover: () => void;
}

export const TileCell: React.FC<TileCellProps> = ({
  tile,
  tileDef,
  hasPlayer,
  isSelected,
  isTriggered,
  isMutated,
  placementPreview,
  onSelect,
  onHover,
}) => {
  const pos = getPerimeterGridPosition(tile.index);

  const hasPassHook = Boolean(
    tileDef.hooks.ON_TILE_PASS || tileDef.hooks.ON_LAP_COMPLETE
  );
  const hasLandHook = Boolean(tileDef.hooks.ON_TILE_LAND);

  const isFrozen = tile.modifiers.some((m) => m.type === 'frozen');
  const isGolden = tile.modifiers.some((m) => m.type === 'golden');

  // Calculate readable primary output summary
  const effectiveCoins =
    typeof tileDef.baseCoins === 'number'
      ? (tileDef.baseCoins * tile.level + tile.permanentBonusCoins) *
        (isGolden ? 2 : 1)
      : tile.permanentBonusCoins > 0
        ? tile.permanentBonusCoins * (isGolden ? 2 : 1)
        : null;

  const effectiveMult =
    typeof tileDef.baseMult === 'number'
      ? tileDef.baseMult * tile.level + tile.permanentBonusMult
      : tile.permanentBonusMult > 0
        ? tile.permanentBonusMult
        : null;

  let outputLabel = '';
  if (effectiveCoins !== null && effectiveCoins !== 0) {
    outputLabel = `${effectiveCoins > 0 ? `+${effectiveCoins}` : effectiveCoins}🪙`;
  } else if (effectiveMult !== null && effectiveMult !== 0) {
    outputLabel = `+${effectiveMult.toFixed(1)}x`;
  } else if (tile.charges > 0) {
    outputLabel = `⚡${tile.charges}`;
  } else if (tileDef.category === 'start') {
    outputLabel = 'PAYDAY';
  }

  const isTargetable =
    placementPreview === 'lvup' ||
    placementPreview === 'overwrite' ||
    placementPreview === 'consumable_target';

  const classes = [
    'tile-cell',
    `cat-${tileDef.category}`,
    hasPlayer ? 'has-player' : '',
    isSelected ? 'is-selected' : '',
    isTriggered ? 'is-triggered' : '',
    isMutated ? 'is-mutated' : '',
    isFrozen ? 'is-frozen' : '',
    isTargetable ? 'is-targetable' : '',
    placementPreview === 'lvup' ? 'is-same-tile-lvup' : '',
    placementPreview === 'disabled' ? 'is-target-disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      id={`board-tile-${tile.index}`}
      className={classes}
      style={{
        gridRow: pos.row,
        gridColumn: pos.col,
      }}
      onClick={onSelect}
      onMouseEnter={onHover}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      title={`[#${tile.index}] ${tileDef.name} (Lv.${tile.level}) — ${tileDef.description}`}
    >
      {/* Placement / Targeting Preview Badge */}
      {placementPreview === 'lvup' && (
        <div className="tile-placement-badge lvup">
          LV UP! (+1)
        </div>
      )}
      {placementPreview === 'overwrite' && (
        <div className="tile-placement-badge overwrite">
          上書き変換
        </div>
      )}
      {placementPreview === 'consumable_target' && (
        <div className="tile-placement-badge target">
          選択可能
        </div>
      )}

      {/* Bouncing Clover Pawn Token */}
      {hasPlayer && (
        <div className="player-pawn-token" title="現在位置">
          🍀
        </div>
      )}

      {/* Top Row: Index & Trigger Type */}
      <div className="tile-top-row">
        <span className="tile-index-num">
          #{tile.index.toString().padStart(2, '0')}
        </span>
        {tileDef.category === 'start' ? (
          <span className="tile-mode-pill payday">START</span>
        ) : hasPassHook && hasLandHook ? (
          <span className="tile-mode-pill pass">PASS/LAND</span>
        ) : hasPassHook ? (
          <span className="tile-mode-pill pass">PASS</span>
        ) : (
          <span className="tile-mode-pill land">LAND</span>
        )}
      </div>

      {/* Center Row: Icon & Name */}
      <div className="tile-center-row">
        <div className="tile-icon-box">
          <GameIcon
            iconKey={tileDef.iconKey}
            fallbackCategory={tileDef.category}
            size={14}
          />
        </div>
        <span className="tile-short-name">{tileDef.name}</span>
      </div>

      {/* Bottom Row: Output & Level */}
      <div className="tile-bottom-row">
        <span className="tile-output-text">{outputLabel}</span>
        <span className={`tile-lv-badge ${tile.level > 1 ? 'upgraded' : ''}`}>
          Lv.{tile.level}
        </span>
      </div>

      {/* Enchantment / Modifier Indicators */}
      {tile.modifiers.length > 0 && (
        <div className="tile-modifiers-strip">
          {tile.modifiers.map((mod, i) => {
            const info = getTileModifierInfo(mod.type);
            return (
              <span
                key={`${mod.type}-${i}`}
                className="tile-mod-dot"
                title={info.label}
              >
                {info.icon}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
