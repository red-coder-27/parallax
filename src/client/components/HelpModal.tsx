type Props = {
  readonly onClose: () => void;
};

export const HelpModal = ({ onClose }: Props) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="parallax-help-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/70 bg-[#0f1420] p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <h2
            id="parallax-help-title"
            className="text-base font-semibold tracking-wide text-slate-100"
          >
            How PARALLAX Works
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-300">
          <div className="rounded-lg border border-slate-800 bg-[#080b12] p-3">
            <div className="font-semibold text-slate-100 mb-1">
              1. Discover the Hidden Perspective
            </div>
            <p className="text-slate-400">
              Floating 3D fragments conceal one coherent object. Drag anywhere on
              the canvas (or use Arrow / WASD keys, hold Shift for fine trim) to{' '}
              <strong className="text-slate-200">Orbit</strong> horizontally and{' '}
              <strong className="text-slate-200">Tilt</strong> vertically.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#080b12] p-3">
            <div className="font-semibold text-slate-100 mb-1">
              2. Read Alignment Resonance & Ghost View
            </div>
            <p className="text-slate-400">
              As you approach the true viewpoint, fragment edges brighten, guide
              filaments appear, and the faint Ghost View silhouette sharpens. Hold
              aligned to lock the object.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#080b12] p-3">
            <div className="font-semibold text-slate-100 mb-1">
              3. Scoring, Hints & The Daily Canvas
            </div>
            <p className="text-slate-400">
              Score up to <strong className="text-slate-200">1000</strong>{' '}
              (700 base + 150 accuracy + 150 efficiency). Optional hints deduct
              75, 100, or 150 points. Every verified daily solve unlocks one facet
              in today’s community Daily Canvas.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
