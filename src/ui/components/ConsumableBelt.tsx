import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { GameIcon, getRarityLabel } from '../utils/iconMapper';

export const ConsumableBelt: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const registry = useGameStore((s) => s.registry);
  const isPlayingEvents = useGameStore((s) => s.isPlayingEvents);
  const targetingMode = useGameStore((s) => s.targetingMode);
  const setTargetingMode = useGameStore((s) => s.setTargetingMode);
  const cancelTargetingMode = useGameStore((s) => s.cancelTargetingMode);
  const setInspectedLore = useGameStore((s) => s.setInspectedLore);
  const dispatchAction = useGameStore((s) => s.dispatchAction);

  const { consumables, maxConsumableSlots } = gameState.player;
  const slots = Array.from({ length: maxConsumableSlots }, (_, idx) => {
    return consumables[idx] ?? null;
  });

  return (
    <section className="lounge-panel" id="consumable-belt-panel">
      <div className="panel-header-row">
        <h2 className="panel-title">
          ITEMS ({consumables.length} / {maxConsumableSlots})
        </h2>
        <span className="panel-hint">お茶・夜食・イカサマ道具</span>
      </div>

      <div className="consumable-grid">
        {slots.map((cons, idx) => {
          if (!cons) {
            return (
              <div key={`empty-cons-${idx}`} className="consumable-card empty">
                <span style={{ fontSize: '0.7rem', color: 'var(--ink-dim)' }}>
                  空きポケット #{idx + 1}
                </span>
              </div>
            );
          }

          const def = registry.consumables[cons.definitionId];
          if (!def) return null;

          const isBeingTargeted =
            (targetingMode.kind === 'consumable_tile' ||
              targetingMode.kind === 'consumable_dice' ||
              targetingMode.kind === 'consumable_relic') &&
            targetingMode.consumableInstanceId === cons.instanceId;

          const phaseAllowed =
            (gameState.phase === 'PRE_ROLL' &&
              def.usablePhases.includes('PRE_ROLL')) ||
            (gameState.phase === 'SHOP' && def.usablePhases.includes('SHOP'));

          const hasValidTargetPool =
            def.targetType !== 'relic' || gameState.player.relics.length > 0;

          const canUse =
            phaseAllowed && !isPlayingEvents && hasValidTargetPool;

          const canSell =
            (gameState.phase === 'PRE_ROLL' || gameState.phase === 'SHOP') &&
            !isPlayingEvents;

          const handleUseClick = (): void => {
            if (isBeingTargeted) {
              cancelTargetingMode();
              return;
            }
            if (def.targetType === 'none') {
              void dispatchAction({
                type: 'USE_CONSUMABLE',
                consumableInstanceId: cons.instanceId,
              });
              return;
            }
            if (def.targetType === 'tile') {
              setTargetingMode({
                kind: 'consumable_tile',
                consumableInstanceId: cons.instanceId,
                consumableDefId: def.id,
              });
            } else if (def.targetType === 'dice') {
              setTargetingMode({
                kind: 'consumable_dice',
                consumableInstanceId: cons.instanceId,
                consumableDefId: def.id,
              });
            } else if (def.targetType === 'relic') {
              setTargetingMode({
                kind: 'consumable_relic',
                consumableInstanceId: cons.instanceId,
                consumableDefId: def.id,
              });
            }
          };

          return (
            <div
              key={cons.instanceId}
              id={`consumable-slot-${idx}`}
              className={`consumable-card ${
                isBeingTargeted ? 'active-targeting' : ''
              }`}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <GameIcon iconKey={def.iconKey} size={15} />
                  <strong style={{ fontSize: '0.78rem', color: 'var(--ink-ivory)' }}>
                    {def.name}
                  </strong>
                </div>

                {(def.flavorText || def.chloeComment) && (
                  <button
                    type="button"
                    className="mini-ctrl-btn"
                    title="アイテムのエピソードを見る"
                    onClick={() =>
                      setInspectedLore({
                        kind: 'consumable',
                        name: def.name,
                        rarity: getRarityLabel(def.rarity),
                        description: def.description,
                        flavorText: def.flavorText,
                        chloeComment: def.chloeComment,
                      })
                    }
                  >
                    <BookOpen size={11} />
                  </button>
                )}
              </div>

              <p
                style={{
                  fontSize: '0.68rem',
                  color: 'var(--ink-parchment)',
                  margin: '4px 0 6px',
                  lineHeight: 1.35,
                }}
              >
                {def.description}
              </p>

              <div className="consumable-btn-row">
                <button
                  type="button"
                  className="use-item-btn"
                  disabled={!canUse && !isBeingTargeted}
                  onClick={handleUseClick}
                >
                  {isBeingTargeted ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                      <X size={11} />
                      取消
                    </span>
                  ) : (
                    '使う'
                  )}
                </button>

                <button
                  type="button"
                  className="mini-ctrl-btn sell"
                  disabled={!canSell}
                  onClick={() => {
                    void dispatchAction({
                      type: 'SELL_CONSUMABLE',
                      consumableInstanceId: cons.instanceId,
                    });
                  }}
                  title={`売却して +${def.sellCoinValue}🪙`}
                >
                  売 +{def.sellCoinValue}🪙
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
