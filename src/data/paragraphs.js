// Sentences are assembled from interchangeable parts, then cut to an exact word count.
const BANK = {
  Easy: [
    ['the red car', 'a fast driver', 'our small team', 'the young racer', 'my best friend'],
    ['moves down the road', 'takes the next turn', 'keeps a steady pace', 'looks far ahead', 'joins the big race'],
    ['and the crowd starts to cheer', 'while the sun goes down', 'with a calm and happy mind', 'before the last lap begins', 'as the lights turn green']
  ],
  Medium: [
    ['The determined challenger', 'Every experienced mechanic', 'A patient navigator', 'The defending champion', 'Our enthusiastic crew'],
    ['studies the winding circuit', 'adjusts the engine carefully', 'anticipates each difficult corner', 'accelerates along the straight', 'protects a narrow advantage'],
    ['because consistency usually beats reckless speed.', 'while thousands of spectators watch closely.', 'although the weather keeps changing.', 'until the checkered flag finally appears.', 'and nobody expects an easy victory.']
  ],
  Hard: [
    ['"Precision first," insisted Dr. Quinn;', 'At 9:45 p.m., the engineer (still skeptical)', 'Zephyr\'s turbocharged prototype', 'By lap #37, the rookie', 'Meanwhile, our strategist'],
    ['recalibrated the aerodynamic package,', 'scrutinized 1,024 telemetry readings,', 'juxtaposed risk against reward,', 'negotiated a hazardous chicane,', 'quizzically examined the gearbox,'],
    ['yet the margin was only 0.318 seconds!', 'so who could possibly object?', 'which surprised 98% of the analysts.', 'but the rivals weren\'t finished; far from it.', 'proving that nerve & rhythm matter.']
  ]
};
const pick = a => a[Math.floor(Math.random() * a.length)];
module.exports = function generate(count, difficulty) {
  const parts = BANK[difficulty] || BANK.Medium, words = [];
  while (words.length < count) {
    let s = parts.map(pick).join(' ');
    s = s[0].toUpperCase() + s.slice(1);
    if (!/[.!?]$/.test(s)) s += '.';
    words.push(...s.split(' '));
  }
  return words.slice(0, count).join(' ').replace(/[,;.!?]*$/, '.');
};
