// 50音表の並び。列=行（ア行〜ワ行）、上から ア段〜オ段。空文字は空きマス
const COLUMNS = [
	"アイウエオ",
	"カキクケコ",
	"サシスセソ",
	"タチツテト",
	"ナニヌネノ",
	"ハヒフヘホ",
	"マミムメモ",
	"ヤ ユ ヨ",
	"ラリルレロ",
	"ワ   ヲ",
];

type Props = {
	onKey: (ch: string) => void;
	onMark: (mark: "daku" | "handaku") => void;
	onBackspace: () => void;
};

const key =
	"h-10 min-w-0 flex-1 rounded-lg border-2 border-line bg-btn font-mono text-lg font-semibold text-fg shadow-pop-sm touch-manipulation active:translate-y-0.5 active:bg-accent active:text-white active:shadow-none";
const blank = "h-10 min-w-0 flex-1";

/** 端末のキーボードは盤面を隠すため、画面下に自前の 50 音キーボードを出す */
export function Keyboard({ onKey, onMark, onBackspace }: Props) {
	// 右端の列: ン・ー・濁点・半濁点・削除
	const extra = [
		{ label: "ン", run: () => onKey("ン") },
		{ label: "ー", run: () => onKey("ー") },
		{ label: "゛", aria: "濁点", run: () => onMark("daku") },
		{ label: "゜", aria: "半濁点", run: () => onMark("handaku") },
		{ label: "⌫", aria: "1文字消す", run: onBackspace },
	];
	return (
		<div className="flex flex-col gap-1 select-none">
			{[0, 1, 2, 3, 4].map((dan) => (
				<div key={dan} className="flex justify-center gap-0.5">
					{COLUMNS.map((col) => {
						const ch = col[dan] ?? " ";
						return ch === " " ? (
							<span key={col} className={blank} />
						) : (
							<button
								key={col}
								type="button"
								className={key}
								onClick={() => onKey(ch)}
							>
								{ch}
							</button>
						);
					})}
					{extra[dan] && (
						<button
							type="button"
							aria-label={extra[dan].aria}
							className={`${key} ml-1 bg-[#ffe3f0]`}
							onClick={extra[dan].run}
						>
							{extra[dan].label}
						</button>
					)}
				</div>
			))}
		</div>
	);
}
