import React from 'react';
import { useGameStore } from '../../store/useGameStore';
import { GameIcon, getDiceFaceBonusSummary } from '../utils/iconMapper';

export const DiceLoadoutPanel: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const registry = useGameStore((s) => s.registry);
  const inspectedDiceIndex = useGameStore((s) => s.inspectedDiceIndex);
  const targetingMode = useGameStore((s) => s.targetingMode);
  const setInspectedDiceIndex = useGameStore((s) => s.setInspectedDiceIndex);
  const dispatchAction = useGameStore((s) => s.dispatchAction);

  const { equippedDice, maxEquippedDice } = gameState.player;
  const activeIdx = Math.min(
    inspectedDiceIndex,
    Math.max(0, equippedDice.length - 1),
  );
  const activeDie = equippedDice[activeIdx];
  const activeDef = activeDie
    ? registry.dice[activeDie.definitionId]
    : undefined;

  const isTargetingDice = targetingMode.kind === 'consumable_dice';

  const slots = Array.from({ length: maxEquippedDice }, (_, idx) => {
    return equippedDice[idx] ?? null;
  });

  return (
    <section className="lounge-panel" id="dice-loadout-panel">
      <div className="panel-header-row">
        <h2 className="panel-title">
          DICE ({equippedDice.length} / {maxEquippedDice})
        </h2>
        <span className="panel-hint">
          {isTargetingDice
            ? '強化するダイスをクリック！'
            : '複数装備でゾロ目・7の役が成立'}
        </span>
      </div>

      <div className="dice-tabs-row">
        {slots.map((die, idx) => {
          if (!die) {
            return (
              <div key={`empty-die-${idx}`} className="dice-slot-card empty">
                <span style={{ fontSize: '0.7rem', color: 'var(--ink-dim)' }}>
                  空き枠 #{idx + 1}
                </span>
              </div>
            );
          }
          const def = registry.dice[die.definitionId];
          return (
            <button
              key={die.instanceId}
              type="button"
              id={`equipped-die-tab-${idx}`}
              className={[
                'dice-slot-card',
                activeIdx === idx ? 'active' : '',
                isTargetingDice ? 'is-targetable' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => {
                setInspectedDiceIndex(idx);
                if (isTargetingDice) {
                  void dispatchAction({
                    type: 'USE_CONSUMABLE',
                    consumableInstanceId: targetingMode.consumableInstanceId,
                    targetDiceId: die.instanceId,
                  });
                }
              }}
            >
              <GameIcon iconKey={def?.iconKey ?? 'dice'} size={15} />
              <span style={{ fontSize: '0.74rem', fontWeight: 700 }}>
                {def?.name ?? 'ダイス'}
              </span>
            </button>
          );
        })}
      </div>

      {activeDie && (
        <div>
          {activeDef && (
            <div
              style={{
                fontSize: '0.7rem',
                color: 'var(--ink-muted)',
                marginBottom: '6px',
              }}
            >
              {activeDef.description}
            </div>
          )}
          <div className="dice-faces-grid">
            {activeDie.faces.map((face) => (
              <div
                key={face.faceIndex}
                className={`die-face-cell type-${face.faceType}`}
                title={`面#${face.faceIndex + 1}: ${face.steps}歩 (${getDiceFaceBonusSummary(
                  face,
                )})`}
              >
                <span className="die-face-step">{face.steps}</span>
                <span className="die-face-sub">
                  {getDiceFaceBonusSummary(face)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
