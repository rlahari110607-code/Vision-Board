import React from 'react';
import { Star, Heart, Sun, Compass, Award, Sparkles } from 'lucide-react';
import type { BoardBackground, BoardElement } from '../types.ts';

export function getBackgroundStyle(bg?: BoardBackground | null): React.CSSProperties {
  if (!bg) return { backgroundColor: '#FFF9F0' };
  if (bg.type === 'gradient') return { backgroundImage: bg.value };
  if (bg.type === 'pattern') {
    return {
      backgroundColor: '#FAF9F6',
      backgroundImage: bg.value,
      backgroundSize: '20px 20px',
    };
  }
  return { backgroundColor: bg.value || '#FFF9F0' };
}

export function StickerIcon({ name, color, className }: { name: string; color?: string; className?: string }) {
  const props = { className: className || 'w-full h-full', style: { color: color || '#A78BFA' } };
  switch (name) {
    case 'heart':
      return <Heart {...props} fill={color || '#F472B6'} />;
    case 'sun':
      return <Sun {...props} />;
    case 'compass':
      return <Compass {...props} />;
    case 'award':
      return <Award {...props} />;
    case 'sparkles':
      return <Sparkles {...props} />;
    case 'star':
    default:
      return <Star {...props} fill={color || '#A78BFA'} />;
  }
}

interface BoardCanvasPreviewProps {
  background: BoardBackground;
  elements: BoardElement[];
  className?: string;
}

export function BoardCanvasPreview({ background, elements, className = '' }: BoardCanvasPreviewProps) {
  const baseW = 1000;
  const baseH = 560;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-lg border border-stone-200 dark:border-stone-800 ${className}`}
      style={{ aspectRatio: '1000 / 560', ...getBackgroundStyle(background) }}
    >
      <div
        className="absolute inset-0 origin-top-left pointer-events-none"
        style={{ width: baseW, height: baseH, transform: 'scale(var(--board-scale, 0.35))' }}
      >
        {/* Lightweight percentage-positioned rendering so preview stays crisp at any size */}
      </div>
      <div className="relative w-full h-full">
        {elements.map((el) => {
          const left = `${(el.positionX / baseW) * 100}%`;
          const top = `${(el.positionY / baseH) * 100}%`;
          const width = `${(el.width / baseW) * 100}%`;
          const height = `${(el.height / baseH) * 100}%`;
          const s = el.styling || {};

          return (
            <div
              key={el.id}
              className="absolute overflow-hidden flex flex-col justify-center"
              style={{
                left,
                top,
                width,
                height,
                zIndex: el.zIndex,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                borderRadius: s.borderRadius ? `${Math.max(2, s.borderRadius * 0.45)}px` : undefined,
                backgroundColor: el.elementType === 'image' || el.elementType === 'sticker' ? 'transparent' : s.backgroundColor || 'transparent',
                border: s.borderWidth ? `${s.borderWidth}px solid ${s.borderColor || '#E7E5E4'}` : undefined,
                boxShadow: s.shadow ? '0 4px 12px rgba(41,37,36,0.08)' : undefined,
                opacity: s.opacity ?? 1,
                padding: el.elementType === 'image' || el.elementType === 'sticker' ? 0 : '2%',
              }}
            >
              {el.elementType === 'image' ? (
                <img
                  src={el.content}
                  alt={s.caption || 'Vision element'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : el.elementType === 'sticker' ? (
                <StickerIcon name={el.content} color={s.color} />
              ) : (
                <p
                  className="leading-tight line-clamp-3 break-words"
                  style={{
                    color: s.color || '#292524',
                    textAlign: s.textAlign || 'left',
                    fontSize: el.elementType === 'text' ? 'clamp(8px, 1.3vw, 15px)' : 'clamp(6px, 0.9vw, 11px)',
                    fontWeight: el.elementType === 'text' ? '600' : '400',
                    fontFamily: s.fontFamily === 'Cormorant Garamond' ? 'var(--font-serif)' : undefined,
                    fontStyle: el.elementType === 'quote' ? 'italic' : 'normal',
                  }}
                >
                  {el.content}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
