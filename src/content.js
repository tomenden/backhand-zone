// Teaching content. Wording is written for a right-hander; the UI swaps
// left/right when the lefty toggle is on.

export const FUNDAMENTALS = [
  {
    id: 'grip',
    title: 'Eastern backhand grip',
    cue: 'Knuckle on top.',
    why: 'Puts the racket face square and the wrist behind the handle at contact, so you can drive through the ball instead of pushing it. Keeping a continental grip for drives is the classic cause of late, floating backhands.',
    how: [
      'Index knuckle and heel pad on the top bevel (bevel 1).',
      'Make the switch with your left hand on the throat: it turns the racket while your right hand stays loose.',
      'Use continental (bevel 2) for slices only.',
    ],
    phase: 'turn',
  },
  {
    id: 'turn',
    title: 'Early unit turn',
    cue: 'Turn early. Chin to shoulder.',
    why: 'A one-hander needs more time than a two-hander. Turning the shoulders first, as soon as you read the backhand, does most of the preparation before your feet even move.',
    how: [
      'Turn as soon as the ball leaves their racket, not when it bounces.',
      'Left hand on the throat takes the racket back. Turn the shoulders past the hips (orange line further round than the blue).',
      'You should see the ball over your right shoulder.',
    ],
    phase: 'turn',
  },
  {
    id: 'step',
    title: 'Step in, give it room',
    cue: 'Step to the ball. Leave space.',
    why: 'You hit with a straight arm, out to the side and in front, so the ball has to be further from your body than on the forehand. Getting jammed is the most common fault.',
    how: [
      'Load on the back (left) foot, then step in with the right foot at about 45°.',
      'Neutral or slightly closed stance. Move your weight forward through the shot.',
      'Small adjusting steps before you step in, so the step lands at the right distance.',
    ],
    phase: 'load',
  },
  {
    id: 'drop',
    title: 'Drop, then swing low to high',
    cue: 'Drop and lift.',
    why: 'Topspin comes from the racket head travelling up through the ball. If the racket never gets below the ball, the shot goes flat into the net, or you open the face and it sails.',
    how: [
      'From the high take-back, let the racket head drop below the ball.',
      'Swing from the shoulder with the arm long. It is not a wrist flick.',
      'The yellow trail shows the path: under the ball, up through it, then up and out.',
    ],
    phase: 'load',
  },
  {
    id: 'contact',
    title: 'Contact out front, stay sideways',
    cue: 'Out front. Stay sideways.',
    why: 'A one-hander makes contact further in front than any other groundstroke. With a straight arm the shoulder is the hinge, so opening the chest early throws the swing off line.',
    how: [
      'Contact in front of the right foot, arm straight, wrist firm, face square.',
      'The left arm goes back as the right goes forward, and the shoulder blades squeeze together.',
      'Head still. Keep watching the contact point after the ball has gone.',
    ],
    phase: 'contact',
  },
  {
    id: 'finish',
    title: 'Extend and hold the finish',
    cue: 'Hold the airplane.',
    why: 'A long extension toward the target, then up, gives depth and spin. Holding the finish for a beat stops you rushing and pulling off the ball.',
    how: [
      'Hit through toward the target first, then up.',
      'Finish with the arms spread wide like airplane wings and the chest still mostly sideways.',
      'Hold it for a beat, then recover.',
    ],
    phase: 'finish',
  },
];

export const FIXES = [
  {
    symptom: 'Balls going into the net',
    cause: 'Late contact, or the racket never gets below the ball, so the swing goes flat or downward.',
    fix: 'Drop and lift.',
    drill: 'Do 5 slow shadow swings. Exaggerate the drop and finish with the racket pointing at the sky.',
  },
  {
    symptom: 'Balls sailing long',
    cause: 'The shoulders open too early, or late contact with the body leaning back opens the face.',
    fix: 'Stay sideways. Finish high.',
    drill: 'Hit 10 rally balls at 60% pace with only one goal: your chest still faces the side fence at the finish.',
  },
  {
    symptom: 'Late or jammed',
    cause: 'The turn starts too late or you are too close to the ball. A one-hander has to be early.',
    fix: 'Turn when it leaves their racket.',
    drill: 'Say "turn" out loud the moment the opponent hits. Your shoulders should be turned before the bounce.',
  },
  {
    symptom: 'Framing or mishits',
    cause: 'The head moves before contact and your eyes leave the ball too soon.',
    fix: 'Watch the contact point.',
    drill: 'Keep your head still at contact until the ball crosses the net. Federer-style.',
  },
  {
    symptom: 'No power, just pushing',
    cause: 'You are swinging with the arm only: bent elbow at contact and no weight transfer.',
    fix: 'Step in. Throw the left arm back.',
    drill: 'Do shadow swings where the left hand goes back as fast as the racket goes forward.',
  },
  {
    symptom: 'High balls eat me up',
    cause: 'You are meeting the ball at shoulder height in a neutral position. That is the weakest zone for a one-hander.',
    fix: 'Take it early or let it drop.',
    drill: 'Step in and take it on the rise, or step back and hit it at waist height. When in doubt, slice it.',
  },
  {
    symptom: 'Tight, overthinking everything',
    cause: 'Focusing on your body (internal focus) disrupts automatic movement. This is well documented in motor-learning research.',
    fix: 'One cue, then think only about the ball.',
    drill: 'Bounce, hit: say "bounce" when the ball lands and "hit" when it meets the strings. Nothing else.',
  },
  {
    symptom: 'Elbow or wrist discomfort',
    cause: 'A bent arm at contact, late contact, or gripping too tight. These are the classic one-hander tennis-elbow patterns.',
    fix: 'Loose grip. Contact out front.',
    drill: 'Hold the grip at 3/10 pressure between shots. If it hurts, stop and get it looked at.',
  },
];

export const ROUTINE_CUES = [
  'Turn early.',
  'Drop and lift.',
  'Out front. Stay sideways.',
  'Hold the airplane.',
  'Step in. Leave space.',
  'Watch the contact point.',
];

export const SHADOW_WORDS = ['Turn', 'Drop', 'Hit', 'Hold'];

export const GRIP_INFO = {
  eastern: {
    tag: 'Use this',
    title: 'Eastern backhand: knuckle on top',
    bevel: 1,
    points: [
      'Index knuckle and heel pad both on the <b>top bevel (1)</b>.',
      'From continental, slide your hand <b>one bevel over the top</b> of the handle.',
      'At contact the wrist sits on top of and behind the handle, so the arm supports the racket instead of the wrist.',
    ],
    tip: 'Let your left hand on the throat turn the racket during the unit turn. Keep the right hand loose.',
  },
  continental: {
    tag: 'Slice only',
    title: 'Continental: the hammer grip',
    bevel: 2,
    points: [
      'Index knuckle on <b>bevel 2</b>, the same grip as for a serve or volley.',
      'Great for slice, volleys and defensive blocks.',
      'For a topspin drive it leaves the face open and the wrist weak. That is a common hidden cause of late, floating backhands.',
    ],
    tip: 'If your backhands float, check you actually switched from continental.',
  },
  semiwestern: {
    tag: 'Optional',
    title: 'Semi-western backhand',
    bevel: 8,
    points: [
      'Index knuckle on <b>bevel 8</b>, one more bevel past eastern.',
      'More topspin, and easier to handle high balls.',
      'Harder on low balls and slower to switch to slice.',
    ],
    tip: 'Only if it feels natural. Eastern is the default.',
  },
};
