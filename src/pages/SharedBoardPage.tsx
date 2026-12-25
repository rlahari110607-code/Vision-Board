import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BoardCanvasPreview } from '../components/BoardPreview.tsx';
import type { VisionBoard } from '../types.ts';

export function SharedBoardPage() {
  const { token } = useParams<{ token: string }>();

  const { data, isLoading, isError } = useQuery<{ board: VisionBoard }>({
    queryKey: ['shared-board', token],
    queryFn: async () => {
      const res = await fetch(`/api/shared/${token}`);
      if (!res.ok) throw new Error('Private or unavailable');
      return res.json();
    },
  });

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#141215] text-[#292524] dark:text-[#F5F2EB] p-6">
      <div className="max-w-[1060px] mx-auto space-y-6">
        <header className="flex items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
          <Link to="/" className="font-display text-lg font-bold tracking-tight">DREAVIQUE</Link>
          <Link to="/auth?mode=register" className="px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-xs font-medium">
            Create Your Own Board
          </Link>
        </header>

        {isLoading ? (
          <div className="h-[460px] rounded-xl bg-stone-200/70 dark:bg-stone-800/70 animate-pulse" />
        ) : isError || !data?.board ? (
          <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-12 text-center">
            <h1 className="font-display text-xl font-semibold mb-2">Board unavailable</h1>
            <p className="text-sm text-stone-500 dark:text-stone-400">
              This vision board is private or the link has been turned off by its owner.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-semibold">{data.board.title}</h1>
              {data.board.description && (
                <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">{data.board.description}</p>
              )}
            </div>
            <BoardCanvasPreview background={data.board.background} elements={data.board.elements} />
          </div>
        )}
      </div>
    </div>
  );
}
