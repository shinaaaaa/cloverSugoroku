import React from 'react';
import { BookOpen, CornerUpLeft, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import {
  getRarityLabel,
  getTileModifierInfo,
} from '../utils/iconMapper';
import { CenterStage } from './CenterStage';
import { TileCell, type TilePlacementPreview } from './TileCell';

export const SugorokuBoard: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const registry = useGameStore((s) => s.registry);
  const displayPositionIndex = useGameStore((s) => s.displayPositionIndex);
  const activeTriggeredTileIndex = useGameStore(
    (s) => s.activeTriggeredTileIndex,
  );
  const mutatedTileIndex = useGameStore((s) => s.mutatedTileIndex);
  const selectedTileIndex = useGameStore((s) => s.selectedTileIndex);
  const targetingMode = useGameStore((s) => s.targetingMode);

  const setSelectedTileIndex = useGameStore((s) => s.setSelectedTileIndex);
  const setInspectedLore = useGameStore((s) => s.setInspectedLore);
  const cancelTargetingMode = useGameStore((s) => s.cancelTargetingMode);
  const setDraftMinimizedToBoard = useGameStore(
    (s) => s.setDraftMinimizedToBoard,
  );
  const setShopMinimizedToBoard = useGameStore(
    (s) => s.setShopMinimizedToBoard,
  );
  const dispatchAction = useGameStore((s) => s.dispatchAction);

  const playerPos = displayPositionIndex ?? gameState.player.positionIndex;
  const tiles = gameState.board.tiles;
  const inspectedTile = tiles[selectedTileIndex] ?? tiles[0];
  const inspectedDef = registry.tiles[inspectedTile.definitionId];

  const computePlacementPreview = (index: number): TilePlacementPreview => {
    const t = tiles[index];
    const def = registry.tiles[t.definitionId];

    if (
      targetingMode.kind === 'reward_tile' ||
      targetingMode.kind === 'shop_tile_pack'
    ) {
      if (index === 0 || def?.isOverwriteProtected) {
        return 'disabled';
      }
      return t.definitionId === targetingMode.tileDefId ? 'lvup' : 'overwrite';
    }

    if (targetingMode.kind === 'consumable_tile') {
      if (index === 0 || def?.isOverwriteProtected) {
        return 'disabled';
      }
      return 'consumable_target';
    }

    return 'none';
  };

  const handleTileClick = (index: number): void => {
    setSelectedTileIndex(index);
    const tile = tiles[index];
    const def = registry.tiles[tile.definitionId];

    if (targetingMode.kind === 'reward_tile') {
      if (index === 0 || def?.isOverwriteProtected) return;
      void dispatchAction({
        type: 'PICK_REWARD_TILE',
        tileDefId: targetingMode.tileDefId,
        targetBoardIndex: index,
      });
      return;
    }

    if (targetingMode.kind === 'shop_tile_pack') {
      if (index === 0 || def?.isOverwriteProtected) return;
      void dispatchAction({
        type: 'BUY_SHOP_OFFER',
        offerId: targetingMode.offerId,
        targetBoardIndex: index,
      });
      return;
    }

    if (targetingMode.kind === 'consumable_tile') {
      if (index === 0 || def?.isOverwriteProtected) return;
      void dispatchAction({
        type: 'USE_CONSUMABLE',
        consumableInstanceId: targetingMode.consumableInstanceId,
        targetTileId: tile.instanceId,
      });
    }
  };

  let bannerTitle = '';
  let bannerSub = '';
  if (targetingMode.kind === 'reward_tile') {
    const tDef = registry.tiles[targetingMode.tileDefId];
    bannerTitle = `報酬マス配置中：『${tDef?.name ?? ''}』`;
    bannerSub =
      '盤面の #01〜#23 をクリックして配置（同じ種類のマスに重ねると Lv+1 強化！）';
  } else if (targetingMode.kind === 'shop_tile_pack') {
    const tDef = registry.tiles[targetingMode.tileDefId];
    bannerTitle = `タイルパック配置中：『${tDef?.name ?? ''}』 (${targetingMode.price}🪙)`;
    bannerSub =
      '配置先のマス（#01〜#23）をクリックすると購入＆配置が確定します';
  } else if (targetingMode.kind === 'consumable_tile') {
    const cDef = registry.consumables[targetingMode.consumableDefId];
    bannerTitle = `アイテム使用先選択：『${cDef?.name ?? ''}』`;
    bannerSub = '効果を適用したい盤面マス（#01〜#23）をクリックしてください';
  }

  return (
    <section className="board-table-frame" id="sugoroku-board-section">
      {/* Placement / Targeting Banner */}
      {bannerTitle && (
        <div className="placement-command-bar">
          <div className="placement-command-info">
            <strong>{bannerTitle}</strong>
            <span>{bannerSub}</span>
          </div>
          <div className="placement-command-actions">
            {gameState.phase === 'REWARD_DRAFT' && (
              <button
                type="button"
                className="brass-secondary-btn"
                onClick={() => {
                  cancelTargetingMode();
                  setDraftMinimizedToBoard(false);
                }}
              >
                <CornerUpLeft size={14} />
                <span>3択に戻る</span>
              </button>
            )}
            {gameState.phase === 'SHOP' && (
              <button
                type="button"
                className="brass-secondary-btn"
                onClick={() => {
                  cancelTargetingMode();
                  setShopMinimizedToBoard(false);
                }}
              >
                <CornerUpLeft size={14} />
                <span>ショップに戻る</span>
              </button>
            )}
            {targetingMode.kind === 'consumable_tile' && (
              <button
                type="button"
                className="brass-secondary-btn"
                onClick={cancelTargetingMode}
              >
                <X size={14} />
                <span>キャンセル</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 7x7 Perimeter Grid (24 Tiles + 5x5 Center Stage) */}
      <div className="sugoroku-grid-7x7">
        {tiles.map((tile) => {
          const def = registry.tiles[tile.definitionId];
          if (!def) return null;
          return (
            <TileCell
              key={tile.instanceId}
              tile={tile}
              tileDef={def}
              hasPlayer={playerPos === tile.index}
              isSelected={selectedTileIndex === tile.index}
              isTriggered={activeTriggeredTileIndex === tile.index}
              isMutated={mutatedTileIndex === tile.index}
              placementPreview={computePlacementPreview(tile.index)}
              onSelect={() => handleTileClick(tile.index)}
              onHover={() => setSelectedTileIndex(tile.index)}
            />
          );
        })}

        <CenterStage />
      </div>

      {/* Selected Tile Inspector Strip */}
      {inspectedDef && (
        <div className="board-inspector-strip" id="board-tile-inspector">
          <div className="board-inspector-left">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 800,
                  color: 'var(--brass-bright)',
                }}
              >
                #{inspectedTile.index.toString().padStart(2, '0')}
              </span>
              <strong style={{ fontSize: '0.92rem', color: 'var(--ink-ivory)' }}>
                {inspectedDef.name}
              </strong>
              <span className={`rarity-pill rarity-${inspectedDef.rarity}`}>
                {getRarityLabel(inspectedDef.rarity)}
              </span>
              <span className="tile-lv-badge upgraded">
                Lv.{inspectedTile.level}
              </span>
              {inspectedTile.permanentBonusCoins > 0 && (
                <span style={{ fontSize: '0.72rem', color: 'var(--amber-bright)' }}>
                  (成長 +{inspectedTile.permanentBonusCoins}🪙)
                </span>
              )}
              {inspectedDef.flavorText && (
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={() =>
                    setInspectedLore({
                      kind: 'tile',
                      name: inspectedDef.name,
                      rarity: getRarityLabel(inspectedDef.rarity),
                      description: inspectedDef.description,
                      flavorText: inspectedDef.flavorText,
                      chloeComment: inspectedDef.chloeComment,
                    })
                  }
                >
                  <BookOpen size={11} />
                  <span>エピソード</span>
                </button>
              )}
            </div>
            <p className="board-inspector-desc">{inspectedDef.description}</p>
            {inspectedTile.modifiers.length > 0 && (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '3px' }}>
                {inspectedTile.modifiers.map((m, idx) => {
                  const info = getTileModifierInfo(m.type);
                  return (
                    <span key={`${m.type}-${idx}`} className="synergy-tag-pill">
                      {info.icon} {info.label}
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {inspectedDef.flavorText && (
            <div
              style={{
                maxWidth: '340px',
                fontSize: '0.68rem',
                color: 'var(--ink-dim)',
                fontStyle: 'italic',
                textAlign: 'right',
                lineHeight: 1.35,
              }}
            >
              {inspectedDef.flavorText}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
