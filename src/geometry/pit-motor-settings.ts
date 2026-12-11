// All dimensions are in millimetres. Without a motor the crank has an eye
// for a pushrod worked from outside the piece. With a motor mount, a slider
// between the main slot and the pit slot works the crank (turnout-drive.ts).
export const PIT_MOTOR_DEFAULTS = Object.freeze({
  motorMount: false,
  motorLength: 15,
  motorWidth: 8,
  motorHeight: 5,
  motorStroke: 2,
  plungerProjection: 2,
  eyeDiameter: 1.6,
  rodDiameter: 1,
  // Without the motor: a point motor or a servo under the baseboard works the
  // crank from below, through a slot in the baseboard, instead of a pushrod.
  driveBelow: false,
  actuatorThrow: 6,
});

/** How far a point motor or servo under the baseboard may move its pin. */
export const ACTUATOR_THROW_LIMITS = Object.freeze([1, 30]);

export const PIT_MOTOR_LIMITS = Object.freeze({
  motorLength: [3, 150],
  motorWidth: [2, 100],
  motorHeight: [2, 100],
  motorStroke: [0.3, 50],
  plungerProjection: [0, 100],
  eyeDiameter: [0.7, 6],
  rodDiameter: [0.4, 4],
});

/** The motor mount settings, every one set. */
export interface PitMotorSettings {
  motorMount: boolean;
  motorLength: number;
  motorWidth: number;
  motorHeight: number;
  motorStroke: number;
  plungerProjection: number;
  eyeDiameter: number;
  rodDiameter: number;
  driveBelow: boolean;
  actuatorThrow: number;
}

// any: a piece's special settings, from saved data; validatePitMotorSettings checks them.
export function pitMotorSettings(special: any): PitMotorSettings {
  return Object.fromEntries(Object.entries(PIT_MOTOR_DEFAULTS).map(([key, value]) =>
    [key, special[key] === undefined ? value : special[key]])) as PitMotorSettings;
}

const labels: Record<keyof typeof PIT_MOTOR_LIMITS, string> = {
  motorLength: 'Motor length', motorWidth: 'Motor width', motorHeight: 'Motor height',
  motorStroke: 'Usable motor stroke', plungerProjection: 'Retracted plunger projection',
  eyeDiameter: 'Crank hole diameter', rodDiameter: 'Pushrod diameter',
};

// any: a piece's special settings, from saved data.
export function validatePitMotorSettings(special: any) {
  const s = pitMotorSettings(special);
  if (typeof s.motorMount !== 'boolean')
    throw Error('Choose whether to fit a push-pull motor mount.');
  if (typeof s.driveBelow !== 'boolean')
    throw Error('Choose whether a point motor or a servo works the flipper from under the baseboard.');
  if (!s.motorMount && s.driveBelow &&
      !(Number.isFinite(s.actuatorThrow) && s.actuatorThrow >= ACTUATOR_THROW_LIMITS[0] && s.actuatorThrow <= ACTUATOR_THROW_LIMITS[1]))
    throw Error(`Actuator throw must be between ${ACTUATOR_THROW_LIMITS[0]} and ${ACTUATOR_THROW_LIMITS[1]} mm.`);
  for (const [key, [min, max]] of Object.entries(PIT_MOTOR_LIMITS) as [keyof typeof PIT_MOTOR_LIMITS, number[]][]) {
    if (!s.motorMount && key !== 'eyeDiameter' && key !== 'rodDiameter') continue;
    if (!Number.isFinite(s[key]) || s[key] < min || s[key] > max)
      throw Error(`${labels[key]} must be between ${min} and ${max} mm.`);
  }
  // The pushrod and its eye belong to the crank without a motor.
  if (!s.motorMount && s.eyeDiameter - s.rodDiameter < 0.15 - 1e-9)
    throw Error('Set the crank hole diameter at least 0.15 mm larger than the pushrod diameter so the hooked pin can turn.');
}
