// The wrist finishes presenting the card before the late arrival gives
// itself away with a pool of light from beyond the right edge of the frame.
export const duration = 4.52;

const clamp = x => Math.min(1, Math.max(0, x));
function ramp(t, from, to) {
  const u = clamp((t - from) / (to - from));
  return u * u * (3 - 2 * u);
}
const beat = (t, a, b) => Math.sin(Math.PI * clamp((t - a) / (b - a))) ** 2;
const mix = (a, b, u) => a + (b - a) * u;

// Move the shoulder out of the way of the card as J1 swivels. Counter-rotate
// the elbow and wrist so the rigid grasp never tips the photo upside down.
function present(t, rest) {
  const swing = -1.83 * (1 - ramp(t, 0, 1.54)) + .028 * beat(t, 1.41, 1.86);
  const shoulder = .4 * swing + .11 * Math.sin(Math.PI * swing / 1.83);
  const lag = beat(t, .23, 1.59);
  const offsets = [
    swing, shoulder, .042 * lag, -.60 * shoulder, -.035 * lag,
    -.40 * shoulder - .034 * lag, .16 * swing - .07 * lag
  ];
  return rest.map((angle, i) => angle + offsets[i]);
}

// Each flight ends in a planted loading beat. Shorten the stride as the
// lamp discovers that it is about to run past its mark.
const flights = [
  // lift, touchdown, fraction of route, height
  [1.78, 2.15, .41, .184],
  [2.24, 2.56, .78, .138],
  [2.65, 2.90, 1, .084],
];

export function opening(t, {rest, home, start}) {
  if (t >= duration) return null;
  let progress = 0, hopHeight = 0, compression = .22 * beat(t, 1.57, 1.82);
  let roll = 0;
  for (const [from, to, end, height] of flights) {
    const u = clamp((t - from) / (to - from));
    const arc = 4 * u * (1 - u);
    progress = mix(progress, end, u);
    hopHeight += height * arc;
    roll += .36 * arc * (1 - 2 * u);
    compression += .20 * beat(t, to - .018, to + .116) - .084 * arc;
  }
  const x = mix(start[0], home[0], progress);
  // A dogleg in front of the pedestal, with no sliding between jumps.
  const z = mix(start[2], home[2], progress) + .28 * Math.sin(Math.PI * progress);
  const brake = beat(t, 2.81, 3.20);
  const recover = beat(t, 3.08, 3.45);
  const check = ramp(t, 3.22, 3.48) * (1 - ramp(t, 3.69, 3.91));
  const straighten = beat(t, 3.76, 4.23);
  const run = ramp(t, 1.47, 1.82) * (1 - ramp(t, 2.75, 2.98));
  const sweep = ramp(t, 1.34, 1.80);
  const lift = ramp(t, 2.25, 2.84);
  const aim = [
    mix(x - .52 - .81 * sweep, -.04, lift) + .26 * check,
    .02 + lift * .69 - brake * .31 + .39 * recover - .13 * check + .42 * straighten,
    mix(z + .18, .07, lift) + .64 * check
  ];
  return {
    joints: present(t, rest),
    lamp: {
      x, z, aim, hopHeight,
      yaw: Math.PI + .29 * run + .14 * check - .10 * straighten,
      compression: compression + .18 * brake - .13 * recover + .11 * check - .10 * straighten,
      lean: .135 * run + .205 * brake - .132 * recover - .063 * check,
      roll: roll + .22 * brake - .094 * recover,
      power: .15 + .90 * sweep * (1 - lift),
      beam: 1.47 + .64 * sweep * (1 - lift)
    }
  };
}
