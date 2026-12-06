import React from 'react';
import { BookOpen, Eye, SkipForward } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import {
  formatNum,
  GameIcon,
  getRarityLabel,
} from '../utils/iconMapper';

export const RewardDraftOverlay: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const registry = useGameStore((s) => s.registry);
  const isDraftMinimizedToBoard = useGameStore(
    (s) => s.isDraftMinimizedToBoard,
  );
  const setTargetingMode = useGameStore((s) => s.setTargetingMode);
  const setDraftMinimizedToBoard = useGameStore(
    (s) => s.setDraftMinimizedToBoard,
  );
  const setInspectedLore = useGameStore((s) => s.setInspectedLore);
  const dispatchAction = useGameStore((s) => s.dispatchAction);

  if (
    gameState.phase !== 'REWARD_DRAFT' ||
    !gameState.rewardDraft ||
    isDraftMinimizedToBoard
  ) {
    return null;
  }

  const { settlement, tileDraftOptions } = gameState.rewardDraft;

  return (
    <div className="modal-backdrop" id="reward-draft-modal">
      <div
        className="lounge-modal-card"
        style={{ maxWidth: '820px', width: '94%' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <div>
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontSize: '1.25rem',
                color: 'var(--brass-gleam)',
              }}
            >
              ROUND {gameState.round.roundNumber} 精算完了 ＆ 報酬タイル選択
            </h2>
            <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
              ノルマ徴収後の余剰コインに利子が加算されました。盤面に1枚タイルを追加できます。
            </span>
          </div>
          <button
            type="button"
            className="brass-secondary-btn"
            onClick={() => setDraftMinimizedToBoard(true)}
          >
            <Eye size={14} />
            <span>盤面を確認</span>
          </button>
        </div>

        {/* ATM Quota Deduction Receipt */}
        <div className="atm-receipt-box">
          <div className="atm-row">
            <span>精算前コイン</span>
            <strong>{formatNum(settlement.coinsBeforeDeduction)} 🪙</strong>
          </div>
          <div className="atm-row">
            <span>
              ノルマ徴収額
              {settlement.waivedByRelic ? '（身代わり免除！）' : ''}
            </span>
            <strong style={{ color: 'var(--crimson-neon)' }}>
              -{formatNum(settlement.coinsDeducted)} 🪙
            </strong>
          </div>
          <div className="atm-row">
            <span>余剰コイン利子ボーナス</span>
            <strong style={{ color: 'var(--clover-bright)' }}>
              +{formatNum(settlement.interestEarned)} 🪙
            </strong>
          </div>
          <div className="atm-row">
            <span>獲得クローバーチケット（早上がり＋突破報酬）</span>
            <strong style={{ color: 'var(--amber-bright)' }}>
              +
              {settlement.earlyCashoutTickets +
                settlement.roundClearRewardTickets}{' '}
              🎟️
            </strong>
          </div>
          <div className="atm-row total">
            <span>ショップ持ち込み資金</span>
            <strong>
              {formatNum(gameState.player.coins)} 🪙 /{' '}
              {formatNum(gameState.player.tickets)} 🎟️
            </strong>
          </div>
        </div>

        {/* 3 Tile Draft Cards */}
        <div style={{ marginTop: '14px', marginBottom: '14px' }}>
          <div
            style={{
              fontSize: '0.8rem',
              fontWeight: 700,
              color: 'var(--ink-parchment)',
              marginBottom: '8px',
            }}
          >
            盤面に追加するマスを1つ選択（既に同じマスがある場所に置くと Lv+1 強化！）
          </div>

          <div className="draft-cards-grid">
            {tileDraftOptions.map((tileId) => {
              const def = registry.tiles[tileId];
              if (!def) return null;
              const existingCount = gameState.board.tiles.filter(
                (t) => t.definitionId === tileId,
              ).length;

              return (
                <div
                  key={tileId}
                  className="draft-tile-card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '6px',
                      }}
                    >
                      <span className={`rarity-pill rarity-${def.rarity}`}>
                        {getRarityLabel(def.rarity)}
                      </span>
                      {existingCount > 0 && (
                        <span
                          style={{
                            fontSize: '0.66rem',
                            color: 'var(--clover-bright)',
                            fontWeight: 700,
                          }}
                        >
                          盤面に{existingCount}個あり (重ねてLvUP可)
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        marginBottom: '6px',
                      }}
                    >
                      <GameIcon
                        iconKey={def.iconKey}
                        fallbackCategory={def.category}
                        size={20}
                      />
                      <strong
                        style={{ fontSize: '0.95rem', color: 'var(--ink-ivory)' }}
                      >
                        {def.name}
                      </strong>
                    </div>

                    <p
                      style={{
                        fontSize: '0.78rem',
                        color: 'var(--ink-ivory)',
                        lineHeight: 1.45,
                        margin: '0 0 6px',
                      }}
                    >
                      {def.description}
                    </p>

                    {def.flavorText && (
                      <p
                        style={{
                          fontSize: '0.68rem',
                          color: 'var(--ink-dim)',
                          fontStyle: 'italic',
                          lineHeight: 1.4,
                          margin: 0,
                        }}
                      >
                        {def.flavorText}
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                    <button
                      type="button"
                      className="brass-primary-btn"
                      style={{ flex: 1, padding: '8px 10px', fontSize: '0.8rem' }}
                      onClick={() => {
                        setTargetingMode({
                          kind: 'reward_tile',
                          tileDefId: tileId,
                        });
                        setDraftMinimizedToBoard(true);
                      }}
                    >
                      これを選んで配置
                    </button>

                    {def.flavorText && (
                      <button
                        type="button"
                        className="brass-secondary-btn"
                        style={{ padding: '8px' }}
                        title="エピソードを読む"
                        onClick={() =>
                          setInspectedLore({
                            kind: 'tile',
                            name: def.name,
                            rarity: getRarityLabel(def.rarity),
                            description: def.description,
                            flavorText: def.flavorText,
                            chloeComment: def.chloeComment,
                          })
                        }
                      >
                        <BookOpen size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            id="skip-reward-draft-btn"
            className="brass-secondary-btn"
            onClick={() => {
              void dispatchAction({ type: 'SKIP_REWARD_TILE' });
            }}
          >
            <SkipForward size={14} />
            <span>配置せずショップへ進む</span>
          </button>
        </div>
      </div>
    </div>
  );
};
