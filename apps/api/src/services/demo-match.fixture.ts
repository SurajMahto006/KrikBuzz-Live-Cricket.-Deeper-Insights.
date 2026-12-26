import type { DeliveryInput } from './scoring.js';

export const DEMO_MATCH_ID = 'demo';

export const DEMO_MATCH_CONFIG = {
  id: DEMO_MATCH_ID,
  title: 'IND vs AUS — Krikbuzz Live Demo (5 Overs)',
  teamA: 'India',
  teamB: 'Australia',
  venue: 'M. Chinnaswamy Stadium, Bengaluru',
  format: 'T20' as const,
  totalOvers: 5,
};

/**
 * Deterministic 5-over-per-side scripted exhibition featuring dots, singles, doubles,
 * threes, fours, sixes, wides, no-balls, byes, leg-byes, wickets, innings break, and finish.
 */
const d = (
  runsOffBat: number,
  extras: number,
  extraType: DeliveryInput['extraType'],
  isWicket: boolean,
  commentary: string,
): DeliveryInput => ({ runsOffBat, extras, extraType, isWicket, commentary });

export const DEMO_DELIVERIES: readonly DeliveryInput[] = [
  // Innings 1 — Over 1 (India batting)
  d(0, 0, null, false, 'Tight line outside off, defended cleanly back to the bowler.'),
  d(1, 0, null, false, 'Soft hands into the cover gap for a quick single.'),
  d(4, 0, null, false, 'FOUR! Cracked through extra cover with crisp timing.'),
  d(0, 1, 'WIDE', false, 'Wide down leg side, keeper gathers neatly.'),
  d(2, 0, null, false, 'Driven past mid-off, they race back for two.'),
  d(6, 0, null, false, 'SIX! Picked up effortlessly over deep square leg!'),
  d(0, 0, null, false, 'Good comeback yorker, dug out on the crease.'),

  // Over 2
  d(1, 0, null, false, 'Tucked behind square for one.'),
  d(0, 1, 'LEG_BYE', false, 'Strikes the pad and rolls into the off side for a leg-bye.'),
  d(4, 1, 'NO_BALL', false, 'NO BALL and FOUR! Overstepped and punished past point.'),
  d(0, 0, null, false, 'Free hit missed outside off, sharp bounce to the keeper.'),
  d(0, 0, null, true, 'WICKET! Edged behind off a heavy length delivery.'),
  d(1, 0, null, false, 'New batter off the mark immediately with a nudge to mid-on.'),
  d(2, 0, null, false, 'Clipped through mid-wicket for a comfortable pair.'),

  // Over 3
  d(6, 0, null, false, 'SIX! Straight back over the bowler’s head into the sightscreen.'),
  d(0, 1, 'WIDE', false, 'Too wide outside off stump, called wide.'),
  d(1, 0, null, false, 'Worked calmly into the deep for one.'),
  d(3, 0, null, false, 'Pierces deep cover-point; superb chase saves the boundary, three taken.'),
  d(0, 0, null, false, 'Play and a miss on the slower cutter.'),
  d(4, 0, null, false, 'FOUR! Pulled with authority behind square.'),
  d(1, 0, null, false, 'Pushed to long-on to retain strike.'),

  // Over 4
  d(0, 0, null, true, 'WICKET! Lofted high to long-off, taken safely near the rope.'),
  d(0, 1, 'BYE', false, 'Beaten outside off and slips through for a bye.'),
  d(2, 0, null, false, 'Guided late down to third man for two.'),
  d(4, 0, null, false, 'FOUR! Classic lofted drive inside out over extra cover.'),
  d(1, 0, null, false, 'Rotate strike down to long-off.'),
  d(0, 0, null, false, 'Full toss drilled straight to mid-wicket, no run.'),

  // Over 5 (final over of Innings 1)
  d(6, 0, null, false, 'SIX! Launched deep into the stands over long-on.'),
  d(1, 0, null, false, 'Slog-swept out to deep square for a single.'),
  d(0, 2, 'WIDE', false, 'Wayward bouncer slips past the keeper — two wides.'),
  d(4, 0, null, false, 'FOUR! Carved cleanly over backward point.'),
  d(0, 0, null, true, 'WICKET! Full and straight, crashes into middle stump.'),
  d(2, 0, null, false, 'Squeezed out to deep cover for two.'),
  d(1, 0, null, false, 'Ends the first innings with a sharp single to mid-off.'),

  // Innings 2 — Over 1 (Australia chasing)
  d(4, 0, null, false, 'FOUR! Starts the chase in style with a flowing cover drive.'),
  d(0, 0, null, false, 'Good length seam movement beats the outside edge.'),
  d(1, 0, null, false, 'Angled down to fine leg for one.'),
  d(0, 1, 'WIDE', false, 'Drifts down the leg side, extra run gifted.'),
  d(2, 0, null, false, 'Whipped through square leg, well run two.'),
  d(0, 0, null, false, 'Solid forward defense on off stump.'),
  d(4, 0, null, false, 'FOUR! Short and pulled cleanly to the mid-wicket fence.'),

  // Over 2
  d(0, 0, null, true, 'WICKET! Big swing across the line, stumps shattered.'),
  d(1, 0, null, false, 'Steered delicately behind point for one.'),
  d(6, 0, null, false, 'SIX! High and handsome over wide long-on.'),
  d(0, 1, 'NO_BALL', false, 'NO BALL! Height warning and a free hit coming up.'),
  d(4, 0, null, false, 'FOUR! Free hit smashed straight down the ground.'),
  d(0, 0, null, false, 'Slower ball deceives the batter, dot ball.'),
  d(1, 0, null, false, 'Dabbed to cover for a single.'),

  // Over 3
  d(2, 0, null, false, 'Flicked away into deep mid-wicket for two.'),
  d(0, 1, 'LEG_BYE', false, 'Deflects off the thigh pad to square leg for a leg-bye.'),
  d(4, 0, null, false, 'FOUR! Cuts fiercely past backward point.'),
  d(0, 0, null, true, 'WICKET! Sharp catch at short fine leg off the top edge.'),
  d(1, 0, null, false, 'Quietly tucked away to rotate strike.'),
  d(6, 0, null, false, 'SIX! Huge strike over extra cover keeps the chase surging.'),

  // Over 4
  d(0, 0, null, false, 'Nailed yorker right in the blockhole, dot ball.'),
  d(0, 1, 'WIDE', false, 'Wide outside the tramline, umpire signals wide.'),
  d(2, 0, null, false, 'Driven down to long-off for a brisk two.'),
  d(4, 0, null, false, 'FOUR! Finds the gap between mid-on and mid-wicket.'),
  d(1, 0, null, false, 'Smart single off the back foot to third man.'),
  d(0, 0, null, true, 'WICKET! Slower bumper induces a miscue to deep mid-wicket.'),
  d(2, 0, null, false, 'Clever scoop over short fine leg for two.'),

  // Over 5 (finish)
  d(1, 0, null, false, 'Tucked firmly to deep square leg for one.'),
  d(4, 0, null, false, 'FOUR! Driven crisply straight past the non-striker.'),
  d(6, 0, null, false, 'SIX! Momentum completely shifts with a towering strike.'),
  d(0, 0, null, true, 'WICKET! Castled attempting the big finish.'),
  d(2, 0, null, false, 'Pushed into the deep, scrambling back for two.'),
  d(4, 0, null, false, 'FOUR! Crashed over mid-off to seal the thriller.'),
];
