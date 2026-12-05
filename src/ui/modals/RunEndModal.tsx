import React from 'react';
import { Flame, RotateCcw, Shirt } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { DealerPortrait } from '../components/DealerPortrait';
import { formatNum } from '../utils/iconMapper';

export const RunEndModal: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const chloeOutfit = useGameStore((s) => s.chloeOutfit);
  const startNewRun = useGameStore((s) => s.startNewRun);
  const toggleChloeOutfit = useGameStore((s) => s.toggleChloeOutfit);
  const dispatchAction = useGameStore((s) => s.dispatchAction);

  if (gameState.phase !== 'RUN_VICTORY' && gameState.phase !== 'GAME_OVER') {
    return null;
  }

  const isVictory = gameState.phase === 'RUN_VICTORY';
  const { stats, round } = gameState;

  return (
    <div className="modal-backdrop" id="run-end-modal">
      <div
        className="lounge-modal-card"
        style={{ maxWidth: '680px', width: '94%' }}
      >
        <h2
          style={{
            margin: '0 0 12px',
            fontFamily: 'var(--font-display)',
            fontSize: '1.5rem',
            color: isVictory ? 'var(--amber-bright)' : 'var(--crimson-neon)',
          }}
        >
          {isVictory
            ? 'ALL 8 DEADLINES CLEARED — 完済'
            : `ROUND ${round.roundNumber} — ノルマ未達`}
        </h2>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '220px 1fr',
            gap: '14px',
            alignItems: 'stretch',
          }}
        >
          <DealerPortrait
            forcedExpression={isVictory ? 'idle' : 'smug'}
            interactive={false}
            minHeight={270}
          />

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            <div className="atm-receipt-box">
              <div className="atm-row">
                <span>到達ラウンド</span>
                <strong>ROUND {round.roundNumber}</strong>
              </div>
              <div className="atm-row">
                <span>累計獲得コイン</span>
                <strong>{formatNum(stats.totalCoinsEarned)} 🪙</strong>
              </div>
              <div className="atm-row">
                <span>最大1ターン獲得</span>
                <strong>{formatNum(stats.highestSingleTurnCoins)} 🪙</strong>
              </div>
              <div className="atm-row">
                <span>最大ターン倍率</span>
                <strong>×{stats.highestTurnMultiplier.toFixed(2)}</strong>
              </div>
              <div className="atm-row">
                <span>総ロール回数 / 周回数</span>
                <strong>
                  {stats.totalRollsExecuted}回 / {stats.totalLapsCompleted}周
                </strong>
              </div>
            </div>

            {isVictory && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  background: 'rgba(46, 196, 146, 0.14)',
                  border: '1px solid rgba(46, 196, 146, 0.45)',
                  fontSize: '0.76rem',
                  color: 'var(--ink-ivory)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <span>🎁 クリア特典：クロエの『深夜くつろぎ着』解放済み！</span>
                <button
                  type="button"
                  className="mini-ctrl-btn"
                  onClick={toggleChloeOutfit}
                >
                  <Shirt size={12} />
                  <span>
                    {chloeOutfit === 'bonus' ? '通常着へ' : '着替える'}
                  </span>
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {isVictory && (
                <button
                  type="button"
                  id="enter-endless-btn"
                  className="brass-primary-btn"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => {
                    void dispatchAction({ type: 'ENTER_ENDLESS_MODE' });
                  }}
                >
                  <Flame size={15} />
                  <span>エンドレスモードへ突入</span>
                </button>
              )}

              <button
                type="button"
                id="play-again-btn"
                className={
                  isVictory ? 'brass-secondary-btn' : 'brass-primary-btn'
                }
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => startNewRun()}
              >
                <RotateCcw size={15} />
                <span>最初から遊ぶ</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
