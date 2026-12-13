import { parseGuideBlocks } from '../utils/logic';

interface GuideBlocksProps {
  rawText: string;
  accentClass: string;
}

export function GuideBlocks({ rawText, accentClass }: GuideBlocksProps) {
  const blocks = parseGuideBlocks(rawText);
  return (
    <>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <div
              key={idx}
              className={`font-bold text-xs sm:text-sm pt-1.5 ${accentClass}`}
            >
              {block.text}
            </div>
          );
        }
        if (block.type === 'quote') {
          return (
            <div
              key={idx}
              className="pl-3 border-l border-dotted border-slate-400/60 text-[11px] text-slate-200 leading-relaxed"
            >
              {block.text}
            </div>
          );
        }
        return (
          <div key={idx} className="text-[11px] text-slate-200 leading-relaxed">
            {block.text}
          </div>
        );
      })}
    </>
  );
}
