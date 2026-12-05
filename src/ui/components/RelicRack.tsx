import React from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Coins } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { GameIcon, getRarityLabel } from '../utils/iconMapper';

export const RelicRack: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const registry = useGameStore((s) => s.registry);
  const activeTriggeredRelicId = useGameStore((s) => s.activeTriggeredRelicId);
  const isPlayingEvents = useGameStore((s) => s.isPlayingEvents);
  const targetingMode = useGameStore((s) => s.targetingMode);
  const dispatchAction = useGameStore((s) => s.dispatchAction);
  const setInspectedLore = useGameStore((s) => s.setInspectedLore);

  const { relics, maxRelicSlots } = gameState.player;
  const canManage =
    (gameState.phase === 'PRE_ROLL' || gameState.phase === 'SHOP') &&
    !isPlayingEvents;

  const isTargetingRelic = targetingMode.kind === 'consumable_relic';

  const moveRelic = (index: number, delta: -1 | 1): void => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= relics.length) return;
    const ids = relics.map((r) => r.instanceId);
    const tmp = ids[index];
    ids[index] = ids[targetIdx];
    ids[targetIdx] = tmp;
    void dispatchAction({
      type: 'REORDER_RELICS',
      orderedRelicInstanceIds: ids,
    });
  };

  return (
    <section className="lounge-panel" id="relic-rack-panel">
      <div className="panel-header-row">
        <h2 className="panel-title">
          RELICS ({relics.length} / {maxRelicSlots})
        </h2>
        <span className="panel-hint">左(1)→右の順で発動（＋加算は左、×乗算は右）</span>
      </div>

      {relics.length === 0 ? (
        <div
          style={{
            padding: '12px',
            textAlign: 'center',
            fontSize: '0.76rem',
            color: 'var(--ink-muted)',
            border: '1px dashed rgba(194, 150, 72, 0.25)',
            borderRadius: '8px',
          }}
        >
          所持レリックなし（ラウンド後のショップで 🎟️ と交換）
        </div>
      ) : (
        <div className="relic-list">
          {relics.map((relic, idx) => {
            const def = registry.relics[relic.definitionId];
            if (!def) return null;
            const isTriggered = activeTriggeredRelicId === relic.instanceId;

            return (
              <div
                key={relic.instanceId}
                id={`relic-slot-${idx}`}
                className={[
                  'relic-card',
                  isTriggered ? 'is-triggered' : '',
                  relic.isDisabled ? 'is-disabled' : '',
                  isTargetingRelic ? 'is-targetable' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => {
                  if (isTargetingRelic) {
                    void dispatchAction({
                      type: 'USE_CONSUMABLE',
                      consumableInstanceId: targetingMode.consumableInstanceId,
                      targetRelicId: relic.instanceId,
                    });
                  }
                }}
              >
                <div className="relic-order-badge">
                  <span className="relic-slot-num">{idx + 1}</span>
                </div>

                <div className="relic-icon-frame">
                  <GameIcon iconKey={def.iconKey} size={18} />
                </div>

                <div className="relic-info">
                  <div className="relic-name-row">
                    <span className="relic-name">{def.name}</span>
                    <span className={`rarity-pill rarity-${def.rarity}`}>
                      {getRarityLabel(def.rarity)}
                    </span>
                    {typeof relic.usesRemaining === 'number' && (
                      <span
                        style={{
                          fontSize: '0.62rem',
                          color: 'var(--amber-bright)',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        残{relic.usesRemaining}回
                      </span>
                    )}
                  </div>
                  <p className="relic-desc">{def.description}</p>
                </div>

                <div
                  className="relic-controls"
                  onClick={(e) => e.stopPropagation()}
                >
                  {(def.flavorText || def.chloeComment) && (
                    <button
                      type="button"
                      className="mini-ctrl-btn"
                      title="アイテムのエピソードを見る"
                      onClick={() =>
                        setInspectedLore({
                          kind: 'relic',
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
                  <button
                    type="button"
                    className="mini-ctrl-btn"
                    disabled={!canManage || idx === 0}
                    onClick={() => moveRelic(idx, -1)}
                    title="発動順を左へ移動"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <button
                    type="button"
                    className="mini-ctrl-btn"
                    disabled={!canManage || idx === relics.length - 1}
                    onClick={() => moveRelic(idx, 1)}
                    title="発動順を右へ移動"
                  >
                    <ChevronRight size={12} />
                  </button>
                  <button
                    type="button"
                    className="mini-ctrl-btn sell"
                    disabled={!canManage}
                    onClick={() => {
                      void dispatchAction({
                        type: 'SELL_RELIC',
                        relicInstanceId: relic.instanceId,
                      });
                    }}
                    title={`売却して +${def.sellCoinValue}🪙 を得る`}
                  >
                    <Coins size={10} />
                    <span>+{def.sellCoinValue}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
