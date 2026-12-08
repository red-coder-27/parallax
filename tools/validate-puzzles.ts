import { PUZZLE_CATALOG } from '../src/shared/puzzles/catalog.ts';
import { validatePuzzleDefinition } from '../src/shared/puzzles/validation.ts';

let allValid = true;
console.log(`Validating ${PUZZLE_CATALOG.length} PARALLAX puzzles...\n`);

for (const puzzle of PUZZLE_CATALOG) {
  const report = validatePuzzleDefinition(puzzle);
  const status = report.valid ? 'PASS' : 'FAIL';
  console.log(
    `[${status}] #${puzzle.number} ${puzzle.title} (${puzzle.id}) | ` +
      `fragments=${puzzle.fragments.length} | ` +
      `canonicalRMS=${report.metrics.canonicalRms.toFixed(6)} | ` +
      `startRMS=${report.metrics.startRms.toFixed(3)} | ` +
      `depthSpan=${report.metrics.depthSpan.toFixed(2)} | ` +
      `falsePositives=${report.metrics.falsePositivesFound}`
  );
  if (!report.valid) {
    allValid = false;
    for (const err of report.errors) {
      console.error(`  -> ${err}`);
    }
  }
}

if (!allValid) {
  process.exit(1);
}
console.log('\nAll puzzles passed mathematical and playability validation.');
