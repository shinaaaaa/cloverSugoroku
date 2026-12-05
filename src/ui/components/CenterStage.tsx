import React from 'react';
import { Dices, Sparkles, Ticket } from 'lucide-react';
import { GAME_RULES_CONSTANTS } from '../../types/game';
import { useGameStore } from '../../store/useGameStore';
import {
  formatNum,
  getComboLabel,
  getDiceFaceBonusSummary,
} from '../utils/iconMapper';
import { DealerPortrait } from './DealerPortrait';

export const CenterStage: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const isPlayingEvents = useGameStore((s) => s.isPlayingEvents);
  const isDiceSpinning = useGameStore((s) => s.isDiceSpinning);
  const displayCoins = useGameStore((s) => s.displayCoins);
  const displayTurnMult = useGameStore((s) => s.displayTurnMult);
  const displayRoundMult = useGameStore((s) => s.displayRoundMult);
  const displayRollsRemaining = useGameStore((s) => s.displayRollsRemaining);
  const displayRoll = useGameStore((s) => s.displayRoll);
  const lastRollCoinsDelta = useGameStore((s) => s.lastRollCoinsDelta);
  const targetingMode = useGameStore((s) => s.targetingMode);
  const dispatchAction = useGameStore((s) => s.dispatchAction);

  const { round, player, phase } = gameState;
  const currentCoins = displayCoins ?? player.coins;
  const turnMult = displayTurnMult ?? round.turnMultiplier;
  const roundMult = displayRoundMult ?? round.roundMultiplier;
  const rollsRemaining = displayRollsRemaining ?? round.rollsRemaining;
  const shownRoll = displayRoll ?? gameState.lastRoll;

  const effectiveLuck =
    player.baseLuck + player.roundLuckBonus + player.turnLuckBonus;

  const canRoll =
    phase === 'PRE_ROLL' &&
    rollsRemaining > 0 &&
    !isPlayingEvents &&
    targetingMode.kind === 'none';

  const canEarlyCashout =
    phase === 'PRE_ROLL' &&
    rollsRemaining > 0 &&
    (currentCoins >= round.targetCoins || Boolean(round.quotaWaived)) &&
    !isPlayingEvents &&
    targetingMode.kind === 'none';

  const earlyCashoutTickets =
    rollsRemaining * GAME_RULES_CONSTANTS.EARLY_CASHOUT_TICKETS_PER_ROLL;

  return (
    <div className="center-stage" id="board-center-stage">
      {/* Left: Chloé Live Portrait & Dialogue */}
      <DealerPortrait />

      {/* Right: Multiplier Readout, Dice Tray & Roll / Cashout Controls */}
      <div className="action-stage-col">
        <div className="mult-neon-panel">
          <div className="mult-main-block">
            <span className="mult-label">TURN MULTIPLIER</span>
            <span
              className={`mult-value ${turnMult >= 2.0 ? 'high-heat' : ''}`}
            >
              ×{turnMult.toFixed(2)}
            </span>
          </div>

          <div className="mult-sub-stats">
            <div>
              基礎倍率: <strong>×{roundMult.toFixed(2)}</strong>
            </div>
            <div>
              幸運値 (LUCK): <strong>{effectiveLuck.toFixed(1)}</strong>
            </div>
            <div>
              周回数: <strong>{gameState.board.totalLapsCompleted}周</strong>
            </div>
            {lastRollCoinsDelta !== null && (
              <div>
                直近1振り:{' '}
                <strong
                  style={{
                    color:
                      lastRollCoinsDelta >= 0
                        ? 'var(--amber-bright)'
                        : 'var(--crimson-neon)',
                  }}
                >
                  {lastRollCoinsDelta >= 0
                    ? `+${formatNum(lastRollCoinsDelta)}🪙`
                    : `${formatNum(lastRollCoinsDelta)}🪙`}
                </strong>
              </div>
            )}
          </div>
        </div>

        {/* Dice Tray */}
        <div className="dice-tray-box" id="center-dice-tray">
          <div className="dice-row">
            {isDiceSpinning
              ? player.equippedDice.map((die, idx) => (
                  <div
                    key={die.instanceId}
                    className="tray-die-cube is-spinning"
                  >
                    <span className="tray-die-steps">
                      {((idx * 2 + 3) % 6) + 1}
                    </span>
                    <span className="tray-die-type-tag">ROLL</span>
                  </div>
                ))
              : shownRoll
                ? shownRoll.individualRolls.map((r, idx) => (
                    <div
                      key={`${r.diceInstanceId}-${idx}`}
                      className={`tray-die-cube face-${r.face.faceType}`}
                      title={`出目: ${r.effectiveSteps}歩 (${getDiceFaceBonusSummary(
                        r.face,
                      )})`}
                    >
                      <span className="tray-die-steps">{r.effectiveSteps}</span>
                      <span className="tray-die-type-tag">
                        {getDiceFaceBonusSummary(r.face)}
                      </span>
                    </div>
                  ))
                : player.equippedDice.map((die) => (
                    <div key={die.instanceId} className="tray-die-cube">
                      <span className="tray-die-steps">?</span>
                      <span className="tray-die-type-tag">READY</span>
                    </div>
                  ))}
          </div>

          <div className="roll-summary-strip">
            {shownRoll ? (
              <>
                <span className="steps-total-pill">
                  移動 {shownRoll.direction === -1 ? '逆走 ' : ''}
                  {shownRoll.finalTotalSteps} マス
                </span>
                {shownRoll.combos.map((combo) => (
                  <span key={combo} className="combo-badge-pill">
                    <Sparkles size={11} />
                    {getComboLabel(combo)}
                  </span>
                ))}
              </>
            ) : (
              <span style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                ダイスを振って部屋を進む（残り {rollsRemaining} 回）
              </span>
            )}
          </div>
        </div>

        {/* Main Roll & Early Cash-Out CTAs */}
        <div className="stage-cta-stack">
          <button
            type="button"
            id="roll-dice-main-btn"
            className="roll-dice-cta"
            disabled={!canRoll}
            onClick={() => {
              void dispatchAction({ type: 'ROLL_DICE' });
            }}
          >
            <span className="roll-cta-main">
              <Dices size={20} />
              <span>{isPlayingEvents ? '連鎖集計中…' : 'ROLL DICE'}</span>
            </span>
            <span className="roll-cta-count">残り {rollsRemaining} 回</span>
          </button>

          {canEarlyCashout && (
            <button
              type="button"
              id="early-cashout-btn"
              className="early-cashout-cta"
              onClick={() => {
                void dispatchAction({ type: 'CASH_OUT_EARLY' });
              }}
              title="残りロールを放棄して今すぐノルマを精算し、未使用ロール分のクローバーチケットを受け取る"
            >
              <Ticket size={16} />
              <span>
                早上がり精算（+{earlyCashoutTickets}🎟️ ボーナス獲得）
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
