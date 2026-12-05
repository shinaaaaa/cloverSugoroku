import React from 'react';
import { X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';

export const RulesAndLoreModal: React.FC = () => {
  const inspectedLore = useGameStore((s) => s.inspectedLore);
  const isRulesOpen = useGameStore((s) => s.isRulesOpen);
  const setInspectedLore = useGameStore((s) => s.setInspectedLore);
  const setRulesOpen = useGameStore((s) => s.setRulesOpen);

  if (inspectedLore) {
    return (
      <div
        className="modal-backdrop"
        id="lore-inspector-modal"
        onClick={() => setInspectedLore(null)}
      >
        <div
          className="lounge-modal-card"
          style={{ maxWidth: '500px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '10px',
            }}
          >
            <div>
              <span
                style={{
                  fontSize: '0.66rem',
                  color: 'var(--brass-bright)',
                  letterSpacing: '0.1em',
                }}
              >
                ITEM EPISODE // {inspectedLore.rarity}
              </span>
              <h3
                style={{
                  margin: '2px 0 0',
                  fontSize: '1.15rem',
                  color: 'var(--ink-ivory)',
                }}
              >
                {inspectedLore.name}
              </h3>
            </div>
            <button
              type="button"
              className="mini-ctrl-btn"
              onClick={() => setInspectedLore(null)}
            >
              <X size={14} />
            </button>
          </div>

          <div
            style={{
              padding: '9px 11px',
              borderRadius: '7px',
              background: 'rgba(10, 20, 15, 0.7)',
              border: '1px solid rgba(194, 150, 72, 0.28)',
              fontSize: '0.8rem',
              color: 'var(--ink-parchment)',
              marginBottom: '12px',
            }}
          >
            {inspectedLore.description}
          </div>

          {inspectedLore.chloeComment && (
            <div
              style={{
                padding: '9px 12px',
                borderLeft: '3px solid var(--clover-bright)',
                background: 'rgba(16, 40, 28, 0.45)',
                fontSize: '0.8rem',
                color: 'var(--ink-ivory)',
                marginBottom: '10px',
              }}
            >
              <strong style={{ color: 'var(--clover-bright)', fontSize: '0.7rem' }}>
                黒江の一言：
              </strong>
              <div style={{ marginTop: '2px' }}>
                「{inspectedLore.chloeComment}」
              </div>
            </div>
          )}

          {inspectedLore.flavorText && (
            <p
              style={{
                fontSize: '0.8rem',
                lineHeight: 1.65,
                color: 'var(--ink-parchment)',
                margin: 0,
              }}
            >
              {inspectedLore.flavorText}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (!isRulesOpen) return null;

  return (
    <div
      className="modal-backdrop"
      id="rules-guide-modal"
      onClick={() => setRulesOpen(false)}
    >
      <div
        className="lounge-modal-card"
        style={{ maxWidth: '640px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '10px',
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontSize: '1.2rem',
              color: 'var(--brass-gleam)',
            }}
          >
            閉店後の部屋 — 遊び方・シナジー手引き
          </h2>
          <button
            type="button"
            className="mini-ctrl-btn"
            onClick={() => setRulesOpen(false)}
          >
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            fontSize: '0.8rem',
            lineHeight: 1.55,
            color: 'var(--ink-parchment)',
          }}
        >
          <div>
            <strong style={{ color: 'var(--amber-bright)' }}>
              1. ノルマ徴収と余剰コインの利子（CloverPit式）
            </strong>
            <div>
              各ラウンド5回のロールで目標コインを揃えます。終了時にノルマ分が差し引かれ、残った「余剰コイン」には10%の利子がつきます。
            </div>
          </div>

          <div>
            <strong style={{ color: 'var(--clover-bright)' }}>
              2. 早上がり精算（EARLY CASH OUT）か強欲続行か
            </strong>
            <div>
              ロールを残してノルマに届いた場合、即精算すれば「残り1ロール＝+1🎟️」のチケットボーナス！欲張って振り続ければ余剰コインと周回ボーナスを稼げます。
            </div>
          </div>

          <div>
            <strong style={{ color: 'var(--brass-gleam)' }}>
              3. 2つの通貨（🎟️チケット と 🪙余剰コイン）
            </strong>
            <div>
              🎟️チケットで「レリック」や「追加ダイス（最大3個）」を交換し、🪙余剰コインで「盤面タイル」「お茶・夜食」「ダイス面鍛冶」を購入します。
            </div>
          </div>

          <div>
            <strong style={{ color: 'var(--teal-bright)' }}>
              4. 盤面上書き＆同種重ねレベルアップ・レリック配置順
            </strong>
            <div>
              同じ種類のマスを重ねて配置すると Lv+1 に強化されます。レリックは「左(1)→右」の順番で発動するため、「＋加算」を左、「×乗算」を右に置くと倍率が跳ね上がります。
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
