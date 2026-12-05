import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GAME_RULES_CONSTANTS } from '../../types/game';
import { useGameStore, type PlaybackSpeed } from '../../store/useGameStore';
import { formatNum, GameIcon } from '../utils/iconMapper';

const SPEEDS: readonly PlaybackSpeed[] = ['1x', '2x', '4x', 'SKIP'];

export const QuotaBar: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const displayCoins = useGameStore((s) => s.displayCoins);
  const displayTickets = useGameStore((s) => s.displayTickets);
  const displayRollsRemaining = useGameStore((s) => s.displayRollsRemaining);
  const playbackSpeed = useGameStore((s) => s.playbackSpeed);
  const isMuted = useGameStore((s) => s.isMuted);
  const volume = useGameStore((s) => s.volume);
  const isPlayingEvents = useGameStore((s) => s.isPlayingEvents);

  const setPlaybackSpeed = useGameStore((s) => s.setPlaybackSpeed);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const changeVolume = useGameStore((s) => s.changeVolume);
  const setRulesOpen = useGameStore((s) => s.setRulesOpen);
  const startNewRun = useGameStore((s) => s.startNewRun);

  const { round, player, isEndlessMode } = gameState;
  const coins = displayCoins ?? player.coins;
  const tickets = displayTickets ?? player.tickets;
  const rolls = displayRollsRemaining ?? round.rollsRemaining;

  const targetCoins = Math.max(1, round.targetCoins);
  const progressPct = Math.min(100, (coins / targetCoins) * 100);
  const isQuotaCleared = coins >= round.targetCoins || Boolean(round.quotaWaived);
  const shortfall = Math.max(0, round.targetCoins - coins);

  // Predicted interest if settled at current coins (excess after quota deduction)
  const excessCoins = Math.max(0, coins - round.targetCoins);
  const predictedInterest = Math.min(
    player.interestCap,
    Math.floor(excessCoins * player.interestRate)
  );

  const isBossRound =
    Boolean(round.activeModifier) ||
    GAME_RULES_CONSTANTS.BOSS_ROUND_NUMBERS.includes(round.roundNumber);

  return (
    <header className="quota-bar" id="top-quota-bar">
      {/* Brand & Round Identifier */}
      <div className="brand-round-cluster">
        <div className="brand-emblem">
          <h1>CLOVER ROOM</h1>
          <span className="brand-subtitle">B1F // 閉店後の部屋</span>
        </div>

        <div className="round-plaque">
          <div className="round-badge">
            <span className="round-badge-label">
              {isEndlessMode ? 'ENDLESS' : 'DEADLINE'}
            </span>
            <span className="round-badge-num">
              R{round.roundNumber}
              {!isEndlessMode &&
                ` / ${GAME_RULES_CONSTANTS.STANDARD_FINAL_ROUND}`}
            </span>
          </div>

          {isBossRound && (
            <div
              className="boss-warning-pill"
              title={
                round.activeModifier
                  ? `【BOSS制約: ${round.activeModifier.name}】${round.activeModifier.description}`
                  : 'ボスデッドライン'
              }
            >
              <AlertTriangle size={14} />
              <div>
                <div style={{ lineHeight: 1.1 }}>
                  {round.activeModifier
                    ? round.activeModifier.name
                    : 'BOSS DEADLINE'}
                </div>
                {round.activeModifier && (
                  <div
                    style={{
                      fontSize: '0.6rem',
                      fontWeight: 500,
                      opacity: 0.9,
                      maxWidth: '185px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {round.activeModifier.description}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quota Progress Gauge */}
      <div className="quota-meter-wrap">
        <div className="quota-meter-header">
          <span className="quota-meter-title">
            <span>取り立てノルマ</span>
            {isQuotaCleared ? (
              <span className="quota-status-tag cleared">CLEARED</span>
            ) : (
              <span className="quota-status-tag short">
                あと {formatNum(shortfall)}🪙
              </span>
            )}
          </span>
          <span className="quota-meter-numbers">
            {formatNum(coins)} / {formatNum(round.targetCoins)} 🪙
          </span>
        </div>
        <div className="quota-track">
          <div
            className={`quota-fill ${isQuotaCleared ? 'is-cleared' : ''}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Currencies, Rolls & Interest */}
      <div className="currency-cluster">
        <div
          className="stat-chip coins"
          title={`ノルマ徴収後の余剰コイン (${formatNum(excessCoins)}🪙) に対し利子 ${(
            player.interestRate * 100
          ).toFixed(0)}% (上限+${player.interestCap}🪙)`}
        >
          <span className="stat-chip-icon">🪙</span>
          <div className="stat-chip-body">
            <span className="stat-chip-label">COINS / 利子予測</span>
            <span className="stat-chip-value">{formatNum(coins)}</span>
            <span className="interest-sub">
              利子 +{formatNum(predictedInterest)}🪙 (上限{player.interestCap})
            </span>
          </div>
        </div>

        <div
          className="stat-chip tickets"
          title="クローバーチケット：ショップでレリックや特殊ダイスと交換"
        >
          <span className="stat-chip-icon">🎟️</span>
          <div className="stat-chip-body">
            <span className="stat-chip-label">TICKETS</span>
            <span className="stat-chip-value">{formatNum(tickets)}</span>
          </div>
        </div>

        <div className="stat-chip rolls" title="このラウンドの残りダイスロール数">
          <span className="stat-chip-icon">
            <GameIcon iconKey="dice" size={17} />
          </span>
          <div className="stat-chip-body">
            <span className="stat-chip-label">ROLLS</span>
            <span className="stat-chip-value">
              {rolls} / {round.maxRolls}
            </span>
          </div>
        </div>
      </div>

      {/* Speed, Audio, Help & Reset */}
      <div className="header-controls">
        <div className="speed-segmented" role="group" aria-label="再生速度">
          {SPEEDS.map((spd) => (
            <button
              key={spd}
              type="button"
              id={`speed-btn-${spd}`}
              className={`speed-btn ${playbackSpeed === spd ? 'active' : ''}`}
              onClick={() => setPlaybackSpeed(spd)}
            >
              {spd}
            </button>
          ))}
        </div>

        <div className="audio-control-group">
          <button
            type="button"
            id="audio-mute-btn"
            onClick={toggleMute}
            title={isMuted ? 'サウンドON' : 'ミュート'}
            style={{
              display: 'flex',
              alignItems: 'center',
              color: isMuted ? 'var(--crimson-neon)' : 'var(--brass-bright)',
            }}
          >
            {isMuted || volume === 0 ? (
              <VolumeX size={15} />
            ) : (
              <Volume2 size={15} />
            )}
          </button>
          <input
            id="audio-volume-slider"
            className="volume-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            onChange={(e) => changeVolume(Number(e.target.value))}
            aria-label="音量"
          />
        </div>

        <button
          type="button"
          id="open-rules-btn"
          className="icon-action-btn"
          onClick={() => setRulesOpen(true)}
          title="ルール・シナジー早見表"
        >
          <BookOpen size={14} />
          <span>RULES</span>
        </button>

        <button
          type="button"
          id="restart-run-btn"
          className="icon-action-btn"
          disabled={isPlayingEvents}
          onClick={() => startNewRun()}
          title="新しいランを最初からやり直す"
        >
          <RotateCcw size={14} />
          <span>RESET</span>
        </button>
      </div>
    </header>
  );
};
