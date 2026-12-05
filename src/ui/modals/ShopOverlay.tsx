import React, { useState } from 'react';
import { ArrowRight, BookOpen, Eye, RefreshCw } from 'lucide-react';
import type { ShopOffer } from '../../types/game';
import { useGameStore } from '../../store/useGameStore';
import { DealerPortrait } from '../components/DealerPortrait';
import {
  formatNum,
  GameIcon,
  getDiceFaceBonusSummary,
  getRarityLabel,
} from '../utils/iconMapper';

export const ShopOverlay: React.FC = () => {
  const gameState = useGameStore((s) => s.gameState);
  const registry = useGameStore((s) => s.registry);
  const isShopMinimizedToBoard = useGameStore((s) => s.isShopMinimizedToBoard);
  const setShopMinimizedToBoard = useGameStore(
    (s) => s.setShopMinimizedToBoard,
  );
  const setTargetingMode = useGameStore((s) => s.setTargetingMode);
  const setInspectedLore = useGameStore((s) => s.setInspectedLore);
  const dispatchAction = useGameStore((s) => s.dispatchAction);

  const [pendingDiceSwapOfferId, setPendingDiceSwapOfferId] = useState<
    string | null
  >(null);
  const [pendingForgeOfferId, setPendingForgeOfferId] = useState<string | null>(
    null,
  );
  const [selectedForgeDieIdx, setSelectedForgeDieIdx] = useState(0);

  if (
    gameState.phase !== 'SHOP' ||
    !gameState.shop ||
    isShopMinimizedToBoard
  ) {
    return null;
  }

  const { shop, player } = gameState;
  const ticketOffers = shop.offers.filter((o) => o.currency === 'tickets');
  const coinOffers = shop.offers.filter((o) => o.currency === 'coins');

  const rerollCost =
    shop.freeRerollsRemaining > 0 ? 0 : shop.currentRerollCost;

  const renderOfferCard = (offer: ShopOffer): React.ReactNode => {
    const { item } = offer;
    let title = '';
    let desc = '';
    let rarity = 'common';
    let iconKey = 'sparkles';
    let flavorText: string | undefined;
    let chloeComment: string | undefined;

    if (item.itemKind === 'relic') {
      const def = registry.relics[item.defId];
      title = def?.name ?? item.defId;
      desc = def?.description ?? '';
      rarity = def?.rarity ?? 'common';
      iconKey = def?.iconKey ?? 'clover';
      flavorText = def?.flavorText;
      chloeComment = def?.chloeComment;
    } else if (item.itemKind === 'dice') {
      const def = registry.dice[item.defId];
      title = def?.name ?? item.defId;
      desc = def?.description ?? '';
      rarity = def?.rarity ?? 'rare';
      iconKey = def?.iconKey ?? 'dice';
    } else if (item.itemKind === 'tile_pack') {
      const def = registry.tiles[item.tileDefId];
      title = `マス：${def?.name ?? item.tileDefId}`;
      desc = def?.description ?? '';
      rarity = def?.rarity ?? 'common';
      iconKey = def?.iconKey ?? 'coins';
      flavorText = def?.flavorText;
      chloeComment = def?.chloeComment;
    } else if (item.itemKind === 'consumable') {
      const def = registry.consumables[item.defId];
      title = def?.name ?? item.defId;
      desc = def?.description ?? '';
      rarity = def?.rarity ?? 'common';
      iconKey = def?.iconKey ?? 'clover';
      flavorText = def?.flavorText;
      chloeComment = def?.chloeComment;
    } else if (item.itemKind === 'dice_upgrade') {
      title = item.title;
      desc = item.description;
      rarity = 'uncommon';
      iconKey = 'forge';
    }

    const canAfford =
      offer.currency === 'tickets'
        ? player.tickets >= offer.currentPrice
        : player.coins >= offer.currentPrice;

    const slotBlocked =
      (item.itemKind === 'relic' &&
        player.relics.length >= player.maxRelicSlots) ||
      (item.itemKind === 'consumable' &&
        player.consumables.length >= player.maxConsumableSlots);

    const handleBuy = (): void => {
      if (item.itemKind === 'tile_pack') {
        setTargetingMode({
          kind: 'shop_tile_pack',
          offerId: offer.offerId,
          tileDefId: item.tileDefId,
          price: offer.currentPrice,
        });
        setShopMinimizedToBoard(true);
        return;
      }

      if (
        item.itemKind === 'dice' &&
        player.equippedDice.length >= player.maxEquippedDice
      ) {
        setPendingDiceSwapOfferId(offer.offerId);
        return;
      }

      if (item.itemKind === 'dice_upgrade') {
        setSelectedForgeDieIdx(0);
        setPendingForgeOfferId(offer.offerId);
        return;
      }

      void dispatchAction({
        type: 'BUY_SHOP_OFFER',
        offerId: offer.offerId,
      });
    };

    return (
      <div
        key={offer.offerId}
        className={`shop-offer-card ${offer.isSoldOut ? 'sold-out' : ''}`}
      >
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '4px',
              marginBottom: '6px',
            }}
          >
            <span className={`rarity-pill rarity-${rarity}`}>
              {getRarityLabel(rarity as 'common')}
            </span>
            {(flavorText || chloeComment) && (
              <button
                type="button"
                className="mini-ctrl-btn"
                title="エピソードを読む"
                onClick={() =>
                  setInspectedLore({
                    kind:
                      item.itemKind === 'tile_pack'
                        ? 'tile'
                        : item.itemKind === 'dice_upgrade'
                          ? 'dice'
                          : item.itemKind,
                    name: title,
                    rarity: getRarityLabel(rarity as 'common'),
                    description: desc,
                    flavorText,
                    chloeComment,
                  })
                }
              >
                <BookOpen size={11} />
              </button>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              marginBottom: '5px',
            }}
          >
            <GameIcon iconKey={iconKey} size={18} />
            <strong style={{ fontSize: '0.84rem', color: 'var(--ink-ivory)' }}>
              {title}
            </strong>
          </div>

          <p
            style={{
              fontSize: '0.71rem',
              color: 'var(--ink-parchment)',
              lineHeight: 1.4,
              margin: '0 0 8px',
            }}
          >
            {desc}
          </p>
        </div>

        <button
          type="button"
          className={`buy-offer-btn ${offer.currency}`}
          disabled={offer.isSoldOut || !canAfford || slotBlocked}
          onClick={handleBuy}
        >
          {offer.isSoldOut
            ? 'SOLD OUT'
            : slotBlocked
              ? '枠満杯'
              : `${offer.currentPrice} ${
                  offer.currency === 'tickets' ? '🎟️ 交換' : '🪙 購入'
                }`}
        </button>
      </div>
    );
  };

  const activeForgeDie =
    player.equippedDice[selectedForgeDieIdx] ?? player.equippedDice[0];

  return (
    <div className="modal-backdrop" id="shop-overlay-modal">
      <div className="lounge-modal-card shop-modal-wide">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '12px',
          }}
        >
          <div>
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontSize: '1.2rem',
                color: 'var(--brass-gleam)',
              }}
            >
              閉店後の棚 — 交換＆盤面調整（次：ROUND{' '}
              {gameState.round.roundNumber + 1}）
            </h2>
            <span style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>
              所持: <strong>{formatNum(player.tickets)} 🎟️</strong> ／ 余剰資金:{' '}
              <strong>{formatNum(player.coins)} 🪙</strong>
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="brass-secondary-btn"
              onClick={() => setShopMinimizedToBoard(true)}
            >
              <Eye size={14} />
              <span>盤面・装備を見る</span>
            </button>

            <button
              type="button"
              id="shop-reroll-btn"
              className="brass-secondary-btn"
              disabled={player.coins < rerollCost}
              onClick={() => {
                void dispatchAction({ type: 'REROLL_SHOP' });
              }}
            >
              <RefreshCw size={14} />
              <span>
                棚を入れ替え ({rerollCost === 0 ? '無料' : `${rerollCost}🪙`})
              </span>
            </button>

            <button
              type="button"
              id="leave-shop-btn"
              className="brass-primary-btn"
              onClick={() => {
                void dispatchAction({ type: 'LEAVE_SHOP' });
              }}
            >
              <span>次のラウンドへ</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

        {/* Sub-picker for Dice Replacement when 3 dice full */}
        {pendingDiceSwapOfferId && (
          <div
            className="atm-receipt-box"
            style={{ marginBottom: '12px', borderColor: 'var(--amber-bright)' }}
          >
            <div style={{ marginBottom: '8px', fontSize: '0.82rem' }}>
              ダイス枠が3個満杯です。入れ替える手持ちダイスを選んでください：
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {player.equippedDice.map((d) => {
                const dDef = registry.dice[d.definitionId];
                return (
                  <button
                    key={d.instanceId}
                    type="button"
                    className="brass-primary-btn"
                    onClick={() => {
                      const oid = pendingDiceSwapOfferId;
                      setPendingDiceSwapOfferId(null);
                      void dispatchAction({
                        type: 'BUY_SHOP_OFFER',
                        offerId: oid,
                        replaceDiceInstanceId: d.instanceId,
                      });
                    }}
                  >
                    『{dDef?.name ?? d.definitionId}』と入れ替える
                  </button>
                );
              })}
              <button
                type="button"
                className="brass-secondary-btn"
                onClick={() => setPendingDiceSwapOfferId(null)}
              >
                やめる
              </button>
            </div>
          </div>
        )}

        {/* Sub-picker for Dice Face Forge */}
        {pendingForgeOfferId && activeForgeDie && (
          <div
            className="atm-receipt-box"
            style={{ marginBottom: '12px', borderColor: 'var(--clover-bright)' }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px',
              }}
            >
              <strong style={{ fontSize: '0.84rem' }}>
                書き換えるダイスと面（1〜6）をクリックしてください：
              </strong>
              <button
                type="button"
                className="brass-secondary-btn"
                onClick={() => setPendingForgeOfferId(null)}
              >
                キャンセル
              </button>
            </div>

            {player.equippedDice.length > 1 && (
              <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                {player.equippedDice.map((d, idx) => (
                  <button
                    key={d.instanceId}
                    type="button"
                    className={`speed-btn ${
                      selectedForgeDieIdx === idx ? 'active' : ''
                    }`}
                    onClick={() => setSelectedForgeDieIdx(idx)}
                  >
                    #{idx + 1} {registry.dice[d.definitionId]?.name ?? 'D6'}
                  </button>
                ))}
              </div>
            )}

            <div className="dice-faces-grid">
              {activeForgeDie.faces.map((face) => (
                <button
                  key={face.faceIndex}
                  type="button"
                  className={`die-face-cell type-${face.faceType}`}
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    const oid = pendingForgeOfferId;
                    setPendingForgeOfferId(null);
                    void dispatchAction({
                      type: 'BUY_SHOP_OFFER',
                      offerId: oid,
                      targetDiceInstanceId: activeForgeDie.instanceId,
                      targetFaceIndex: face.faceIndex,
                    });
                  }}
                >
                  <span className="die-face-step">{face.steps}</span>
                  <span className="die-face-sub">
                    {getDiceFaceBonusSummary(face)} → 強化
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="shop-top-grid">
          <DealerPortrait forcedExpression="shop" minHeight={340} />

          <div className="shop-sections-col">
            <div className="shop-counter-section ticket-section">
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  color: 'var(--clover-bright)',
                  marginBottom: '8px',
                }}
              >
                🎟️ クローバーチケット交換枠（レリック・特殊ダイス）
              </div>
              <div className="shop-offers-grid-4">
                {ticketOffers.map(renderOfferCard)}
              </div>
            </div>

            <div className="shop-counter-section coin-section">
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  color: 'var(--amber-bright)',
                  marginBottom: '8px',
                }}
              >
                🪙 余剰コイン購入枠（盤面タイル・お茶/夜食・ダイス面鍛冶）
              </div>
              <div className="shop-offers-grid-5">
                {coinOffers.map(renderOfferCard)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
