const INTERVENTION_MAP: Record<string, { title: string; activity: string }> = {
  "Confuses LCM/HCF": {
    title: "5-Minute Two-Rope Jump & Venn Factor Sort",
    activity:
      "Draw two overlapping prime-factor circles on the board for 12 (2, 2, 3) and 18 (2, 3, 3). Have students clap on the intersection (HCF = 6, divides both) vs. sweep the entire union (LCM = 36, first shared bell-ring multiple).",
  },
  "Multiplies raw numbers": {
    title: "5-Minute Rhythm Clap Multiples Race",
    activity:
      "Split the room: left side claps every 6th beat, right side every 9th beat. Freeze on the first simultaneous clap (18) to show why 6 × 9 = 54 overshoots when numbers share a common factor.",
  },
  "Drops prime power": {
    title: "5-Minute Prime Tower Showdown",
    activity:
      "Write prime factorizations in exponent form (12 = 2² × 3¹, 16 = 2⁴). Ask pairs to circle the 'tallest tower' of each prime so 16's 2⁴ isn't shrunk to 2².",
  },
  "Adds bottoms": {
    title: "5-Minute Paper-Strip & Roti-Slice Fold",
    activity:
      "Give pairs two equal paper strips—fold one into halves (shade 1/2) and one into thirds (shade 1/3). Hold them side-by-side against 2/5 to prove 1/2 alone is already larger than 2/5, then refold both into sixths.",
  },
  "Skips numerator scale": {
    title: "5-Minute Equivalent Fraction Mirror Check",
    activity:
      "Draw a giant '×2 / ×2' identity box on 3/4 → 6/8. Have students check visually that changing only the bottom shrinks the fraction instead of keeping it equal.",
  },
  "Flips first fraction": {
    title: "5-Minute 'How Many Quarters Fit?' Measurement Demo",
    activity:
      "Ask 'How many ₹1/4 coins fit inside ₹2/3?' Count before computing so students anchor the first number as the total being measured and invert only the divisor.",
  },
  "Sign flip on transpose": {
    title: "5-Minute Balance-Scale Both-Sides Erase",
    activity:
      "Replace 'move across =' with a two-pan balance: for 2x + 7 = 15, write '−7' in chalk under BOTH pans first so students see why +7 becomes 15 − 7.",
  },
  "Drops 2ab term": {
    title: "5-Minute Area-Square Four-Box Sketch",
    activity:
      "Draw an (x + 3) by (x + 3) square partitioned into four regions: x², 3x, 3x, and 9. Have students shade the two twin 3x rectangles in yellow to see why (a + b)² always carries +2ab.",
  },
  "Negative square sign": {
    title: "5-Minute Bracketed Sign-Pair Drill",
    activity:
      "Have students write (−4)² explicitly as (−4) × (−4) = +16 on mini-slates before combining terms in (x − 4)².",
  },
  "Distributes trig linearly": {
    title: "5-Minute Standard-Angle Table Substitution Check",
    activity:
      "Put sin(30°) = 1/2 and sin(60°) = √3/2 ≈ 0.87 on the board: 0.5 + 0.87 = 1.37 > 1, whereas sin(θ) can NEVER exceed 1 in a right triangle! Emphasize that 'sin' is a side-ratio function, not a multiplier.",
  },
  "Swaps sin & cos": {
    title: "5-Minute Rising Sun Finger-Angle Mnemonic",
    activity:
      "Sweep an arm from 0° (flat, opposite height = 0) up to 90° (vertical, opposite = hypotenuse = 1) so students feel sin(θ) growing from 0 → 1/2 → √3/2 → 1.",
  },
  "Factor-to-root sign": {
    title: "5-Minute Zero-Product Plug-Back Test",
    activity:
      "After writing (x − 2)(x − 3) = 0, ask students to plug their candidate x = −2 back into (x − 2): (−2 − 2) = −4 ≠ 0, cementing the habit of solving x − 2 = 0.",
  },
  "Drops negative root": {
    title: "5-Minute Twin-Square Number Line Check",
    activity:
      "Plot +3 and −3 symmetrically on a number line and square both to +9 so students pair every even-power root extraction with ±.",
  },
};

export function getClassroomIntervention(label: string, topic: string): {
  title: string;
  activity: string;
} {
  const mapped = INTERVENTION_MAP[label];
  if (mapped) return mapped;

  return {
    title: `5-Minute Error-Analysis Warmup (${topic})`,
    activity: `Write one anonymous worked example showing "${label}" on the board. Give student pairs 3 minutes to spot the exact line where equivalence broke, test with simple numbers, and explain the fix aloud before scheduling a 3-day quick recheck.`,
  };
}
