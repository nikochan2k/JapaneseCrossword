import type { CSSProperties } from "react";
import { cellOf } from "./csv";
import type { Dir, Entry, Puzzle } from "./types";

type Props = {
	puzzle: Puzzle;
	/** 入力済みの文字（空は ""） */
	letters: string[][];
	sel: { row: number; col: number };
	dir: Dir;
	/** 正解で確定した単語 */
	done: Set<Entry>;
	/** 答えを見た単語 */
	revealed: Set<Entry>;
	onTap: (row: number, col: number) => void;
};

/**
 * 指で押せる大きさを確保する。
 * マスは最小 40px・最大 52px。盤面が画面幅を超える場合は横スクロール。
 */
const CELL = "clamp(40px, calc((100vw - 24px) / var(--cols)), 52px)";

/** 正解済みマスの背景。自力で解いた=緑、答えを見た=灰色 */
const DONE_BG = {
	solved: "bg-[#c9f5de]",
	revealed: "bg-[#e2e0ea] text-muted",
} as const;

export function Board({
	puzzle,
	letters,
	sel,
	dir,
	done,
	revealed,
	onTap,
}: Props) {
	const number = new Map<string, number>();
	for (const e of puzzle.entries) number.set(`${e.row}:${e.col}`, e.no);

	const active = puzzle.entries.find(
		(e) =>
			Array.from({ length: e.word.length }, (_, i) => cellOf(e, i)).some(
				(p) => p.row === sel.row && p.col === sel.col,
			) && e.dir === dir,
	);
	const inActive = (r: number, c: number) =>
		active
			? Array.from({ length: active.word.length }, (_, i) =>
					cellOf(active, i),
				).some((p) => p.row === r && p.col === c)
			: false;
	/**
	 * 正解済みマスの見た目。交差マスは、自力で解いた単語が 1 つでもあれば緑
	 * （自力で解いた単語は最後まで緑のまま見せたい）
	 */
	const doneStyle = (r: number, c: number) => {
		let best: keyof typeof DONE_BG | undefined;
		for (const e of done) {
			const hit = Array.from({ length: e.word.length }, (_, i) =>
				cellOf(e, i),
			).some((p) => p.row === r && p.col === c);
			if (!hit) continue;
			if (!revealed.has(e)) return DONE_BG.solved;
			best = "revealed";
		}
		return best && DONE_BG[best];
	};

	return (
		<div className="overflow-x-auto pb-1">
			<div
				className="mx-auto grid w-max gap-0.5"
				style={
					{
						"--cols": puzzle.cols,
						gridTemplateColumns: `repeat(${puzzle.cols}, ${CELL})`,
						gridAutoRows: CELL,
					} as CSSProperties
				}
			>
				{puzzle.solution.flatMap((line, r) =>
					line.map((ans, c) => {
						const key = `${r}:${c}`;
						if (ans === null) return <div key={key} aria-hidden="true" />;
						const isSel = sel.row === r && sel.col === c;
						const bg = isSel
							? "bg-accent text-white"
							: (doneStyle(r, c) ??
								(inActive(r, c) ? "bg-[#ffe3f0]" : "bg-panel"));
						return (
							<button
								key={key}
								type="button"
								aria-label={`${r + 1}行${c + 1}列`}
								onClick={() => onTap(r, c)}
								className={`relative flex items-center justify-center rounded-md border-2 border-line font-mono text-2xl font-semibold touch-manipulation ${bg}`}
							>
								{number.has(key) && (
									<span className="absolute left-0.5 top-0 text-[10px] font-bold leading-none text-muted">
										{number.get(key)}
									</span>
								)}
								{letters[r]?.[c]}
							</button>
						);
					}),
				)}
			</div>
		</div>
	);
}
