import React from 'react';
import { AlertTriangle, Play } from 'lucide-react';
import { GAME_RULES_CONSTANTS } from '../../types/game';
import { useGameStore } from '../../store/useGameStore';
import { formatNum } from '../utils/iconMapper';

export const TileChoiceModal: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const isPlayingEvents = useGameStore((s) => s.isPlayingEvents);
  const chloeSpeech = useGameStore((s) => s.chloeSpeech);
  const dispatchAction = useGameStore((s) => s.dispatchAction);

  if (gameState.phase === 'ROUND_START') {
    const { round } = gameState;
    const isBoss =
      Boolean(round.activeModifier) ||
      GAME_RULES_CONSTANTS.BOSS_ROUND_NUMBERS.includes(round.roundNumber);

    return (
      <div className="modal-backdrop" id="round-start-modal">
        <div
          className="lounge-modal-card"
          style={{ maxWidth: '520px', textAlign: 'center' }}
        >
          <div
            style={{
              fontSize: '0.75rem',
              letterSpacing: '0.16em',
              color: isBoss ? 'var(--crimson-neon)' : 'var(--brass-bright)',
              fontWeight: 800,
              marginBottom: '6px',
            }}
          >
            {isBoss ? 'WARNING // BOSS DEADLINE' : 'DEADLINE START'}
          </div>

          <h2
            style={{
              margin: '0 0 10px',
              fontFamily: 'var(--font-display)',
              fontSize: '1.65rem',
              color: 'var(--ink-ivory)',
            }}
          >
            ROUND {round.roundNumber}
          </h2>

          <div
            className="atm-receipt-box"
            style={{ marginBottom: '14px', textAlign: 'left' }}
          >
            <div className="atm-row">
              <span>目標ノルマ金額（終了時に徴収）</span>
              <strong style={{ color: 'var(--amber-bright)', fontSize: '1.05rem' }}>
                {formatNum(round.targetCoins)} 🪙
              </strong>
            </div>
            <div className="atm-row">
              <span>ダイスロール回数</span>
              <strong>{round.maxRolls} 回</strong>
            </div>
            {round.activeModifier && (
              <div
                style={{
                  marginTop: '8px',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  background: 'rgba(127, 29, 29, 0.32)',
                  border: '1px solid rgba(220, 38, 38, 0.5)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: '#fca5a5',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                  }}
                >
                  <AlertTriangle size={14} />
                  <span>特殊制約：{round.activeModifier.name}</span>
                </div>
                <div
                  style={{
                    fontSize: '0.74rem',
                    color: 'var(--ink-parchment)',
                    marginTop: '3px',
                  }}
                >
                  {round.activeModifier.description}
                </div>
              </div>
            )}
          </div>

          <p
            style={{
              fontSize: '0.82rem',
              color: 'var(--ink-parchment)',
              fontStyle: 'italic',
              margin: '0 0 16px',
              lineHeight: 1.5,
            }}
          >
            「{chloeSpeech}」
          </p>

          <button
            type="button"
            id="advance-round-start-btn"
            className="brass-primary-btn"
            style={{ width: '100%', justifyContent: 'center', padding: '12px' }}
            disabled={isPlayingEvents}
            onClick={() => {
              void dispatchAction({ type: 'ADVANCE_ROUND_START' });
            }}
          >
            <Play size={16} />
            <span>テーブルにつく</span>
          </button>
        </div>
      </div>
    );
  }

  if (gameState.phase === 'TILE_CHOICE' && gameState.pendingChoice) {
    const { title, description, options } = gameState.pendingChoice;

    return (
      <div className="modal-backdrop" id="tile-choice-modal">
        <div className="lounge-modal-card" style={{ maxWidth: '580px' }}>
          <h2
            style={{
              margin: '0 0 6px',
              fontFamily: 'var(--font-display)',
              fontSize: '1.25rem',
              color: 'var(--brass-gleam)',
            }}
          >
            {title}
          </h2>
          <p
            style={{
              fontSize: '0.82rem',
              color: 'var(--ink-parchment)',
              marginBottom: '14px',
            }}
          >
            {description}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
            {options.map((opt) => {
              const disabled =
                isPlayingEvents ||
                (typeof opt.minCoinsRequired === 'number' &&
                  gameState.player.coins < opt.minCoinsRequired);

              return (
                <button
                  key={opt.id}
                  type="button"
                  className="draft-tile-card"
                  style={{ textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer' }}
                  disabled={disabled}
                  onClick={() => {
                    void dispatchAction({
                      type: 'SELECT_TILE_CHOICE',
                      optionId: opt.id,
                    });
                  }}
                >
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: '0.9rem',
                      color: 'var(--brass-gleam)',
                      marginBottom: '3px',
                    }}
                  >
                    {opt.label}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-parchment)' }}>
                    {opt.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return null;
};
