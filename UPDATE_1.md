# Update 1: everything the first version leaves out

The owner's plan (30 December): finish a first version inside this week's allowance, play it, and come back after the reset on Saturday 2 January, 08:00 UTC. Then: effort back to max, put back what was left out, fix what the owner found. Whoever resumes: read this file, then `KNOWN_ISSUES.md` and `DEVELOPMENT_LOG.md`.

The lead keeps this list true. Whatever is cut goes in here in the same commit.

## 1. What the owner found and wants (31 December, after reaching the fourth territory)

"Really fun to play." This is his main project now: every weekly allowance goes into it, effort at max with Ultra Code on. New findings are added here as he sends them.

### Fix
- [ ] **Animation is clunky: a complete overhaul.** Idle, draw, hits, falls, and the moves between screens. Judge it in motion (frame by frame at 60 fps), not from stills.
- [ ] **Clothes clip through each other.** Bandanas go through jackets and through the neck. Rework the layering of neck, collar, bandana, coat, strap and beard as one system, then look at every pair, in every pose, not only standing.
- [ ] **Things float in the backgrounds**: cups in the saloon, the bird. Likely the signal props (`glass`, `crow` in `src/world`): check where each rests before, during and after the signal, at every camera distance.
- [ ] The crow is a little loud. Good as a signal; bring it down slightly.
- [ ] **Duels feel like they are always at the same distance.** Known cause: the camera zooms until both fit (`frame()` in `src/duel/scene.ts`), which cancels the difference on screen, and early territories only span 14 to 20 paces. Widen the ranges, mix close and far inside one territory, let near look near and far look far.
- [ ] **Guns do not feel different.** A legendary feels like the first one. Known cause: the numbers were kept close on purpose. The owner wants a difference you can feel: handling, circle, kick, sound, flash, smoke, hit reaction, and a real passive on rare and better. Bosses and late outlaws need re-tuning afterwards.

### Combat
- [ ] **Hits you can see:** a reaction and a death of its own for each body part, and for how he was standing.
- [ ] **Bleeding out. Enemies only, never the player, and a low chance** (confirmed). Now and then an enemy with a wound that did not kill (stomach, leg) collapses in the next exchange, after the signal and before a shot. Counts as a win. Needs signs beforehand: swaying, blood on the ground, a hand slipping.
- [ ] **X-ray finishing shots** on some kills: skull, ribs, arm or leg bone, the bullet going in, the bone cracking, then back to him falling. In our ink style. Off with blood 'off', skippable, rare enough to stay special.

### Legends and the best outlaws
- [ ] **Legends and five-star outlaws show up LESS often than now** (confirmed by the owner). Meeting one should be an event. Look at the chance in `src/systems` and at how stars are given out in the later territories.
- [ ] **A sixth star** in a colour of its own (red), for legends and the very best.
- [ ] A legends section of its own on the board.
- [ ] Legends get outfits worth the trouble, with visible effects (embers, smoke, glint, frost, a moving shadow).
- [ ] **Sets:** wearing everything one legend leaves behind gives an effect or a bonus. That means a full set per legend; today each leaves one thing.
- [ ] **Hunting a legend again costs coins**, so nobody farms the same one.

### Looks
- [ ] **Variants for every piece of clothing**, bought with coins: metal (silver to gold), cloth and leather colours, stitching, fur (all black, for instance). His example is the fur-collared coat of the first boss, the Black Jackal (`coat.jackal-hide`).
- [ ] **Far more striking gun finishes** for any gun, bought with coins: the shot stays, the look changes completely.
- These two also answer "money has no use after training" in section 2.

### Test
- [ ] **An independent, in-depth test of everything**: every button, screen, move between screens, feature, outfit, gun, boss, legend, place and mode. Findings are fixed and smoothed out over the week.

### Proposed order
1. Independent test and the fixes above, so that nothing new is built on something broken. 2. Animation and layering overhaul. 3. Guns, distances, hits, bleeding out, X-ray, then balance. 4. Legends, sixth star, sets, re-hunting. 5. Variants and finishes. 6. The test again.
Three or four people at a time: the whole team at once burns about a fifth of a week in twenty minutes.

## 2. Left out for certain

- [x] All 23 paintings, every time of day of all nine places: done after all.
- [ ] An independent QA engineer (agent 10), and a speed measurement on a phone. First version: tested by the lead with the touch and WebKit tests.
- [ ] A full pass on a real iPhone and a real Android phone: sound, silent switch, notch, home-screen icon, saving, heat and battery over half an hour.
- [ ] Something to spend money on after training is bought out (around duel 250): finishes sold by the gunsmith.
- [ ] Survival tuned for a real thumb with carried wounds and bullets. The rules are tested, the difficulty is not.
- [ ] A survival or endless run continues after the app was closed. Now the run is lost, its records are kept.
- [ ] Figures: a serape or half-cape that drapes over a raised arm, hair pressed flat where a hat has just been shot off, the gun arm's shadow crossing the chest, more variety in women's calm faces.
- [ ] Blood setting 'less' shows fewer drops but the same stains; paint smaller ones.
- [ ] Places: faint bands on the pine trunks by day; the mine's wheel sits behind the exchange dots; the GENERAL STORE sign is hard to read; look at lightning in the pines and the shutter in the ghost town in motion.
- [ ] Sound after somebody has listened to it: levels, voices, animals; a stronger middle for the bass-heavy boss music on phone speakers.
- [ ] Combat: a check that no revolver is simply best, tests for passives and recoil, a survival player who walks in wounded, duels at 80 paces; good players win a little too often against the last people (77 % where 70 % was meant).
- [ ] Figures: both boots point the same way (the near one should be mirrored in `src/character/figure.ts`); a coin and a flask in the hand for two gestures; hats dip below the ground for a moment in some falls.

## 3. Was at risk for the first version

- [x] Finishing shots: ten, two of them for particular guns.
- [x] Ten gestures, eight ways to fall, two to yield.
- [x] Music: all seven pieces and the stings.
- [x] Shooting Gallery and Quick-Draw Drill: built.
- [ ] Deep balance: thousands of simulated duels per level, archetype, boss and revolver.
- [x] Collection screen: built.

## 4. Ideas for later

A weekly seeded gauntlet; new places (river ford, snowed-in pass, mission); gun engraving; a horse; photo mode for finishing shots.
