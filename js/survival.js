// When the stores run low: people walk out instead of starving, and sometimes an armed few try to take what is left.
// Invented for this game, for DB's review.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const pr = (p, a, b, c) => (p.he === 'he' ? a : p.he === 'she' ? b : c);
  const He = p => pr(p, 'He', 'She', 'They'), him = p => pr(p, 'him', 'her', 'them'), his = p => pr(p, 'his', 'her', 'their');
  const at = S => E.home(S).filter(o => o.alive && !o.sealed && !o.damned && !o.away);
  const psy = p => (E.psy ? E.psy(p) : { a: 5, c: 5, n: 5, e: 5, o: 5 });

  // someone leaves alive: no body, no grave, but the Wall remembers
  E.depart = (S, p, why) => {
    p.alive = false; p.left = true; p.room = null; p.away = false; p.sealed = false; p.why = why; p.diedDay = S.day;
    S.memorial.push({ name: `${p.name} ${p.last}`, sprite: p.sprite, cls: '', day: S.day, why, left: true, level: p.level, ep: '' });
    const mate = E.partnerOf && E.partnerOf(S, p); if (mate) E.addStress(S, mate, 4);
    E.log(S, `${p.name} is gone. ${why}`, 'bad');
  };

  const day = S => {
    const h = at(S), need = E.needs(S), L = E.leader && E.leader(S);
    const crowd = E.humans(S).length - 16; if (crowd > 0) { S.order = Math.max(0, (S.order ?? 55) - crowd * .1); h.forEach(o => { if (Math.random() < crowd * .006) E.addStress(S, o, 1); }); }
    // walking out: stores under two days, people hungry, enough of you left to notice
    if (h.length >= 4 && S.res.food < need.food * 2 && h.some(o => o.hunger >= 2) && S.day - (S.exoDay || -99) >= 9 && Math.random() < .35 && !S.queue.some(q => q.k === 'exodus')) {
      const c = h.filter(o => o !== L && S.day - (o.stayDay ?? -99) >= 25).sort((a, b) => (psy(a).a + psy(a).c - a.hunger) - (psy(b).a + psy(b).c - b.hunger))[0];
      if (c) { S.exoDay = S.day; const fr = h.length >= 14 && E.rel ? h.filter(o => o !== c && o !== L && E.rel(S, c, o) >= 25).slice(0, Math.min(3, Math.floor(h.length / 8))).map(o => o.id) : []; S.queue.push({ k: 'exodus', p: { id: c.id, with: fr } }); }
    }
    // an armed faction: rare, late, and only when things are already bad
    if (S.day >= 50 && h.length >= 6 && (S.res.food < need.food * 4 || (S.order ?? 55) < 30) && S.day - (S.facDay || -999) >= 70 && Math.random() < .025 + Math.max(0, h.length - 18) * .002 && !S.queue.some(q => q.k === 'faction')) {
      const pool = h.filter(o => o !== L).sort((a, b) => psy(a).a - psy(b).a), ring = pool[0];
      if (ring) {
        const n = Math.min(5, Math.max(2, Math.floor(h.length / 5)));
        const crew = [ring, ...pool.slice(1).sort((a, b) => (E.rel ? E.rel(S, ring, b) - E.rel(S, ring, a) : 0)).slice(0, n - 1)];
        S.facDay = S.day; S.queue.push({ k: 'faction', p: { ids: crew.map(o => o.id) } });
      }
    }
  };
  const t0 = E.truthDay; E.truthDay = S => { t0(S); day(S); };

  EV.refugees = {
    chance: 2, when: S => S.day >= 20 && E.roomFor(S) && !(E.lawOn && E.lawOn(S, 'sealed')),
    make: S => { const n = 2 + Math.floor(Math.random() * (E.humans(S).length >= 12 ? 4 : 2)); return { n: Math.max(1, Math.min(n, E.MAXADULT - E.humans(S).length)) }; },
    view: (S, p) => {
      const kinds = [`${p.n} people at the hatch: a family, by the look of them, or what is left of one. The youngest is carrying the oldest's shoes.`, `${p.n} survivors from a shelter that flooded. They have their own blankets and nothing else. One of them keeps counting the rest of them, over and over.`, `A knock in a pattern, then ${p.n} people climbing down out of the rain without being asked. "We heard you had beds. Please. We can work."`, `${p.n} people from a church group that walked here from the river. They are polite and very hungry, and they pray before they ask for anything.`];
      return { title: 'A group at the hatch', text: kinds[Math.floor(Math.random() * kinds.length)] + `\n\nBeds: ${E.bedsOf(S)} for ${E.humans(S).length} people. Every one of them eats.`, art: {}, choices: [`Let all ${p.n} in`, 'Take two, turn the rest away', 'Turn them all away'] };
    },
    pick: (S, p, i) => {
      if (i === 2) { at(S).forEach(o => { if (psy(o).a >= 7) E.addStress(S, o, 1); }); E.say(S, 'Turned away', 'They stood in the rain a long time after the hatch closed. In the morning there were handprints on it.'); return; }
      const n = Math.min(i === 0 ? p.n : 2, E.MAXADULT - E.humans(S).length), got = [];
      for (let k = 0; k < n; k++) { const x = E.addSurvivor(S); if (x) got.push(x); }
      if (i === 1 && p.n > 2) at(S).forEach(o => { if (psy(o).a >= 6) E.addStress(S, o, 1); });
      if (got.length) E.say(S, got.length > 1 ? 'New faces' : 'New face', got.map(x => `${x.name} ${x.last}, ${E.classNameOf(x)}.`).join('\n') + (i === 1 && p.n > 2 ? `\n\nThe ${p.n - 2} you turned away did not argue. That was the worst part.` : ''), { p: got[0].sprite });
    },
  };

  EV.exodus = {
    view: S => {
      const p = S.queue[0] && S.queue[0].p, x = S.people.find(o => o.id === (p && p.id) && o.alive);
      if (!x) return { title: 'An empty bunk', text: 'Somebody was going to leave. It does not matter now.', art: {}, choices: ['Go on'] };
      const lines = [
        `${x.name} is packing a bag by the hatch. "There's nothing here. I'd rather starve walking than starve waiting." ${He(x)} won't look at anyone.`,
        `${x.name} has ${his(x)} boots on at three in the morning. "One less mouth. That's the best thing I can do for you now." ${He(x)} sounds like ${pr(x, "he's", "she's", "they've")} practiced saying it.`,
        `${x.name} says it at dinner, over an empty plate. "I'm going. Somewhere south. Maybe it's better." Nobody believes that, including ${him(x)}.`,
        `${x.name} is at the door with a blanket and a knife. "Don't make this a thing. You'd do it too if you had the guts."`,
      ];
      const fr = (p.with || []).map(id => S.people.find(o => o.id === id && o.alive)).filter(Boolean);
      return { title: fr.length ? `${x.name} and ${fr.length} more want to leave` : `${x.name} wants to leave`, text: lines[Math.floor(Math.random() * lines.length)] + (fr.length ? ` ${fr.map(o => o.name).join(', ')} ${fr.length > 1 ? 'are' : 'is'} going too.` : '') + `\n\nThe stores are nearly empty.`, art: { p: x.sprite }, choices: ['Give them a share and say goodbye', 'Let them go with nothing', (() => { const L = E.leader && E.leader(S), h = at(S).filter(o => o !== x && !fr.includes(o)), t = L && L !== x ? L : h.slice().sort((a, b) => E.pool(b, 'politics') - E.pool(a, 'politics'))[0]; return t ? `Talk them into staying (${t.name}, Politics ${Math.max(1, E.pool(t, 'politics'))} dice vs DR 6)` : 'Talk them into staying'; })()] };
    },
    pick: (S, p, i) => {
      const x = S.people.find(o => o.id === p.id && o.alive); if (!x) return;
      const fr = (p.with || []).map(id => S.people.find(o => o.id === id && o.alive)).filter(Boolean), go = why => fr.forEach(o => E.depart(S, o, why));
      const L = E.leader && E.leader(S), h = at(S).filter(o => o !== x && !fr.includes(o));
      if (i === 0) { const f = Math.min(3 * (1 + fr.length), S.res.food), w = Math.min(3 * (1 + fr.length), S.res.water); S.res.food -= f; S.res.water -= w; E.depart(S, x, 'Walked out into the rain with a share of the food.'); go('Walked out into the rain with a share of the food.'); h.forEach(o => E.addStress(S, o, 1)); E.say(S, 'Goodbye', `Everybody hugged ${x.name} at the hatch, even the ones who didn't like ${him(x)}. The bag was heavier than it should have been. Somebody keeps saying ${x.name} will be fine.`, { p: x.sprite }); return; }
      if (i === 1) { S.order = Math.max(0, (S.order ?? 55) - 4); E.depart(S, x, 'Walked out into the rain with nothing.'); go('Walked out into the rain with nothing.'); h.forEach(o => { if (psy(o).a >= 6) E.addStress(S, o, 2); }); E.say(S, 'Nothing to give', `${x.name} left with the clothes ${pr(x, 'he', 'she', 'they')} had on. The hatch closed and nobody went to the periscope to watch which way ${pr(x, 'he', 'she', 'they')} went.`, { p: x.sprite }); return; }
      const talker = L && L !== x ? L : h.slice().sort((a, b) => E.pool(b, 'politics') - E.pool(a, 'politics'))[0];
      const r = talker ? E.rollSkill(talker, 'politics', 6) : { succ: 0 };
      const dl = talker && r.dice ? `(${talker.name}, Politics: ${r.dice.length} dice vs DR 6, rolled ${r.dice.join(' ')}. ${r.succ} success${r.succ === 1 ? '' : 'es'}.)

` : '';
      if (r.succ >= 1 || r.crit) { x.stress = Math.max(0, x.stress - 2); x.stayDay = S.day; fr.forEach(o => o.stayDay = S.day); E.say(S, 'Stay', `${dl}${talker.name} sat with ${x.name} by the hatch until the bag was unpacked again. "We starve together or we don't starve at all." It is not much of a promise. It was enough, for now.`, { p: x.sprite }); return; }
      const f = Math.min(6 * (1 + fr.length), S.res.food); S.res.food -= f;
      E.depart(S, x, 'Left in the night and took food.'); go('Left in the night and took food.');
      h.forEach(o => E.addStress(S, o, 2)); S.order = Math.max(0, (S.order ?? 55) - 6);
      E.say(S, 'Gone by morning', `${dl}${x.name} nodded and said ${pr(x, "he'd", "she'd", "they'd")} stay. In the morning ${his(x)} bunk was empty${f ? ` and ${f} days of food were gone with ${him(x)}` : ''}. Somebody left the hatch unbolted.`, { p: x.sprite });
    },
  };

  // a fight between residents, settled with dice (TOFU skill rolls, numbers invented)
  const brawl = (S, us, them) => {
    const side = g => g.reduce((t, o) => { const sk = E.pool(o, 'ranged') >= E.pool(o, 'melee') ? 'ranged' : 'melee', r = E.rollSkill(o, sk, 6); return t + r.succ + (r.crit ? 2 : 0) + (o.weapon ? 1 : 0); }, 0);
    const a = side(us) + (S.rooms.some(r => r.type === 'armory') ? 2 : 0), b = side(them) + 1;
    const win = a >= b, lost = win ? them : us, won = win ? us : them, dead = [];
    lost.forEach(o => { if (E.d10() <= 4) { E.kill(S, o, win ? 'Shot taking the stores.' : 'Killed defending the stores.'); dead.push(o.name); } else { o.hp = Math.max(1, Math.floor(o.hp / 3)); E.addStress(S, o, 3); } });
    const w = won[Math.floor(Math.random() * won.length)]; if (w && E.d10() <= 2) { E.kill(S, w, win ? 'Killed retaking the stores.' : 'Killed holding the stores.'); dead.push(w.name); }
    won.forEach(o => { if (o.alive) { o.hp = Math.max(1, o.hp - 3); E.addStress(S, o, 2); } });
    return { win, dead };
  };

  EV.faction = {
    view: S => {
      const ids = (S.queue[0] && S.queue[0].p.ids) || [], crew = ids.map(id => S.people.find(o => o.id === id && o.alive)).filter(Boolean);
      if (crew.length < 2) return { title: 'Whispers', text: 'There was talk of taking the stores. It came to nothing.', art: {}, choices: ['Go on'] };
      const r = crew[0], names = crew.map(o => o.name).join(' and ').replace(/ and (?=.* and )/g, ', ');
      return { title: 'They took the stores', text: `${names} barricaded the storeroom in the night. They have the guns from the rack. ${r.name} did the talking through the door: "From now on we decide who eats. You can be on this side of the door or that side. Pick."\n\nEveryone else is looking at the leader.`, art: { p: r.sprite }, choices: ['Take the stores back by force', 'Cut a deal: they eat first', 'Exile them'] };
    },
    pick: (S, p, i) => {
      const crew = (p.ids || []).map(id => S.people.find(o => o.id === id && o.alive)).filter(Boolean); if (crew.length < 2) return;
      const L = E.leader && E.leader(S), us = at(S).filter(o => !crew.includes(o));
      const fightIt = why => {
        const { win, dead } = brawl(S, us, crew), d = dead.length ? ` ${dead.join(', ')} ${dead.length > 1 ? 'are' : 'is'} dead.` : ' Somehow nobody died.';
        if (win) { S.order = Math.min(100, (S.order ?? 55) + 8); crew.filter(o => o.alive).forEach(o => E.addStress(S, o, 3)); E.say(S, 'The storeroom', `${why}It was over in under a minute, and it was the worst minute anyone has had down here.${d} The ones still alive from their side are sitting against the wall with their hands on their heads. They will have to be fed, like everyone else.`, { p: crew[0].sprite }); }
        else { const f = Math.floor(S.res.food / 2), w = Math.floor(S.res.water / 2); S.res.food -= f; S.res.water -= w; crew.filter(o => o.alive).forEach(o => E.depart(S, o, 'Took the stores and left.')); S.order = Math.max(0, (S.order ?? 55) - 12); if (L && L.alive) E.addStress(S, L, 4); E.say(S, 'The storeroom', `${why}It went wrong fast.${d} By dawn they were gone through the hatch with half of everything you had. Nobody went after them.`, { p: crew[0].sprite }); }
      };
      if (i === 0) return fightIt('You went through the door. ');
      if (i === 1) { S.order = Math.max(0, (S.order ?? 55) - 10); crew.forEach(o => { o.stress = Math.max(0, o.stress - 3); o.hunger = 0; }); us.forEach(o => E.addStress(S, o, 2)); if (L) E.addStress(S, L, 3); S.facDeal = S.day; S.facDay = S.day - 40; E.say(S, 'The deal', `${crew[0].name} gets the key to the storeroom, and ${crew.length > 2 ? 'the others eat' : crew[1].name + ' eats'} first. Everyone else gets what's left. Nobody calls it what it is out loud. The kids are told it's a new rule.`, { p: crew[0].sprite }); return; }
      const talker = L && !crew.includes(L) ? L : us.slice().sort((a, b) => E.pool(b, 'intimidation') - E.pool(a, 'intimidation'))[0];
      const r = talker ? E.rollSkill(talker, 'intimidation', 5 + crew.length - Math.min(3, Math.floor(us.length / 3))) : { succ: 0 };
      if (r.succ >= 1 || r.crit) { const f = Math.floor(S.res.food / 5); S.res.food -= f; crew.forEach(o => E.depart(S, o, 'Exiled for taking the stores.')); us.forEach(o => E.addStress(S, o, 1)); E.say(S, 'Exile', `${talker.name} stood at the barricade and said it plainly: leave with a fifth of the food, or don't leave at all. They believed it. They went up the ladder one at a time, and nobody said goodbye.`, { p: crew[0].sprite }); return; }
      fightIt(`${talker ? talker.name : 'The leader'} told them to get out. ${crew[0].name} laughed. `);
    },
  };
})();

// ---------- Critic pass (2026-11-12): a full larder draws the dark, one-off moments stay one-off, every name means one person,
// every newcomer gets a line and a callback, and run reports read like what happened. All invented for this game, for DB's review.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const pr = (p, a, b) => (p.he === 'he' ? a : b);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const list = a => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + (a.length > 2 ? ',' : '') + ' and ' + a[a.length - 1]);
  const low = t => (t && !/^[A-Z]{2}|^Q\.U|^I\b/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  const dot = t => (/[.!?"]$/.test(t) ? t : t + '.');

  // ===== 1. Names: one name, one person, for the whole run (the dead keep theirs)
  const FIRST = {
    he: ['Arlo', 'Benny', 'Curtis', 'Dmitri', 'Eddie', 'Felix', 'Glenn', 'Hector', 'Ian', 'Jamal', 'Kurt', 'Lionel', 'Marcus', 'Nate', 'Oscar', 'Pete', 'Quinn', 'Ray', 'Stan', 'Teddy', 'Ulysses', 'Victor', 'Walt', 'Xavier', 'Yusuf', 'Zeke', 'Bram', 'Desmond', 'Frank', 'Hollis', 'Joaquin', 'Lyle', 'Mateo', 'Otis', 'Russ', 'Sergei', 'Tariq', 'Vince', 'Wade', 'Elliot'],
    she: ['Alma', 'Bonnie', 'Carmen', 'Dora', 'Edie', 'Fran', 'Greta', 'Hattie', 'Inez', 'Jolene', 'Kat', 'Lorna', 'Marisol', 'Nadia', 'Opal', 'Paula', 'Queenie', 'Rhoda', 'Shay', 'Tess', 'Uma', 'Vera', 'Winnie', 'Yara', 'Zoe', 'Bridget', 'Delia', 'Fern', 'Gloria', 'Helga', 'Imani', 'Lucia', 'Mabel', 'Noreen', 'Petra', 'Rosalind', 'Sunny', 'Trudy', 'Viv', 'Hazel'],
  };
  const takenNames = (S, self) => {
    const t = new Set();
    S.people.forEach(o => { if (o !== self) t.add(o.name); });
    (S.memorial || []).forEach(m => t.add(String(m.name).split(' ')[0]));
    if (E.kids) E.kids(S).forEach(k => t.add(k.name));
    return t;
  };
  E.uniqueName = (S, p) => {
    if (p.viewer) return;
    const t = takenNames(S, p);
    if (t.has(p.name)) { const opts = FIRST[p.he === 'he' ? 'he' : 'she'].filter(n => !t.has(n)); if (opts.length) p.name = pick(opts); else { let k = 2; while (t.has(`${p.name} ${k}`)) k++; p.name = `${p.name} ${k}`; } }
    const D = globalThis.SHELTER_DATA, fulls = new Set(S.people.filter(o => o !== p).map(o => `${o.name} ${o.last}`));
    for (let g = 0; g < 30 && (p.last === p.name || fulls.has(`${p.name} ${p.last}`)); g++) p.last = pick(D.SURNAMES);
  };

  // ===== 2. Newcomers: one personal line when they arrive, one callback a few days later, and their own epitaph
  const BIOS = [
    { i: x => 'Drove a school bus before. Counts heads without meaning to.', c: x => `${x.name} counted heads at dinner again, got the number right, then said it twice to be sure. People have started waiting for it.`, e: 'Counted us every night. Somebody has to now.' },
    { i: x => 'Carries a wedding ring on a bootlace. Does not say whose.', c: x => `${x.name} finally said whose ring it is. ${pr(x, 'His', 'Her')} sister's. ${pr(x, 'He', 'She')} was supposed to give it back at the wedding.`, e: 'Still had the ring. We buried it with them.' },
    { i: x => "Was a dental hygienist. Checks everyone's gums for black.", c: x => `${x.name} made everyone open wide in the corridor, one by one, with a torch. Nobody had black gums. ${pr(x, 'He', 'She')} cried a little, from relief.`, e: 'Checked our teeth. Nobody checked theirs.' },
    { i: x => 'Asks if you have a piano. Laughs when you say no.', c: x => `${x.name} drew a keyboard on a plank in charcoal and plays it after lights out. You can almost hear it. Two of the kids sit and listen to nothing.`, e: 'Played the plank piano. We can still almost hear it.' },
    { i: x => 'Brought a bag of seeds from a garden center and nothing else.', c: x => `${x.name}'s seeds came up. Peppers, the label says. Tiny and green and stubborn, like ${pr(x, 'him', 'her')}.`, e: 'Their peppers still come up.' },
    { i: x => `Talks to ${pr(x, 'his', 'her')} dead dog as if it is still walking beside ${pr(x, 'him', 'her')}.`, c: x => `${x.name} stopped talking to the dog that is not there. ${pr(x, 'He', 'She')} says it finally lay down. Everyone is a little sad about a dog none of you ever saw.`, e: 'Gone to find the dog.' },
    { i: x => 'Was a night-shift nurse. Has not slept properly in a decade and says it shows.', c: x => `${x.name} sat up with the sick all night again, humming the same three notes. In the morning nobody had died. ${pr(x, 'He', 'She')} took the credit, deadpan.`, e: 'Sat up with us. Somebody sat up with them.' },
    { i: x => `Keeps a list of every person ${pr(x, 'he', 'she')} has seen die. It is a long list.`, c: x => `${x.name} let you read the list. The last page is blank except for a heading: "People who made it." ${pr(x, 'He', 'She')} wants to start it here.`, e: 'Kept the list. We added their name to it, on the wrong page.' },
    { i: x => 'Used to sell insurance. Finds this very funny.', c: x => `${x.name} wrote everyone an insurance policy on a scrap of map, covering "acts of God, acts of rain, acts of whatever is in the vent." Premiums payable in socks.`, e: 'The policy did not pay out. It never does.' },
    { i: x => 'Arrived with a radio that only picks up one station: a man reading numbers.', c: x => `${x.name}'s numbers station skipped a number last night. ${pr(x, 'He', 'She')} has not slept since, waiting to hear if it comes back.`, e: 'Still listening for the missing number.' },
    { i: x => 'Has a laugh like a car alarm and apologizes for it every time.', c: x => `Someone told a terrible joke and ${x.name} laughed the car-alarm laugh, and the whole shelter laughed at the laugh. Nobody apologized. It was the best night in a week.`, e: 'Laughed too loud. We would give anything to hear it.' },
    { i: x => `Was a youth pastor. Not sure anymore what ${pr(x, 'he', 'she')} believes.`, c: x => `${x.name} said grace over the rice tonight, then stopped halfway and just said "thank you" to the people at the table instead. It counted.`, e: 'Said grace to us instead. We say it back.' },
    { i: x => `Wears three watches, each set to a city where ${pr(x, 'he', 'she')} had family.`, c: x => `One of ${x.name}'s watches stopped. ${pr(x, 'He', 'She')} has not wound it. ${pr(x, 'He', 'She')} says ${pr(x, 'he', 'she')} knows what it means.`, e: 'All three watches stopped the same night.' },
    { i: x => 'Was a butcher. Says it like a warning.', c: x => `${x.name} took one look at how you were cutting the rations and quietly took the knife. Nothing goes to waste now. Nobody asks what ${pr(x, 'he', 'she')} practised on.`, e: 'Knew how to make it last.' },
    { i: x => 'Sings to the rain. Says it is the only thing out there that listens.', c: x => `${x.name} stood under the drip in the corridor and sang to it again. The drip stopped. It started again when ${pr(x, 'he', 'she')} walked away.`, e: 'Sang to the rain. The rain sings back now.' },
    { i: x => `Bit a man who tried to rob ${pr(x, 'him', 'her')}. Brings it up a lot.`, c: x => `${x.name} told the robbery story again, and this time admitted the man was ninety. Nobody knows which version is true. Neither does ${x.name}.`, e: 'Bit back. Every time.' },
    { i: x => 'Was a librarian. Brought four books and has read each one eleven times.', c: x => `${x.name} started reading one of the four books out loud after dinner, doing all the voices. Even the people who said they hated reading stay for it.`, e: 'Did all the voices. Nobody can finish the book now.' },
    { i: x => `Paints a tally on ${pr(x, 'his', 'her')} forearm for every day ${pr(x, 'he', 'she')} has stayed dry.`, c: x => `${x.name} ran out of forearm for tallies and started on the other one. ${pr(x, 'He', 'She')} lets the kids add the new marks.`, e: 'Ran out of arm for tallies. We kept counting.' },
    { i: x => 'Was a trucker. Knows every road in three states, and which ones are bad now.', c: x => `${x.name} drew a map of the county from memory on the wall, every road, with crosses where people went missing. It is more crosses than roads.`, e: 'Knew every road. Took the last one alone.' },
    { i: x => `Refuses to say ${pr(x, 'his', 'her')} real name. You have been given this one.`, c: x => `${x.name} told you ${pr(x, 'his', 'her')} real name in a whisper, then asked you never to use it. ${pr(x, 'He', 'She')} says the rain knows the old one.`, e: 'We used the name they gave us. The other one stays secret.' },
    { i: x => 'Was a cook on an oil rig. Can make rice taste like six things.', c: x => `${x.name} made something from rice, a can of soup and a pinch of nothing, and for one meal the shelter smelled like a kitchen. Two people asked for the recipe. There isn't one.`, e: 'Made rice taste like home.' },
    { i: x => `Lost ${pr(x, 'his', 'her')} glasses in the first week. Sees you as a friendly blur.`, c: x => `A run brought back a pair of reading glasses for ${x.name}. ${pr(x, 'He', 'She')} put them on, looked around the shelter for a long time, and said "Oh." Then, kindly: "You all look terrible."`, e: 'Finally saw us clearly, and stayed anyway.' },
    { i: x => `Tells everyone ${pr(x, 'he', 'she')} was a stuntman. Probably was an accountant.`, c: x => `${x.name} did a real backflip off the bunks to win a bet. ${pr(x, 'He', 'She')} was, it turns out, a stuntman. Also an accountant.`, e: 'Stuntman. Accountant. Ours.' },
    { i: x => `Has a photo of ${pr(x, 'his', 'her')} kids and will not look at it.`, c: x => `${x.name} showed the photo around tonight, finally. Two girls on a swing set, before. ${pr(x, 'He', 'She')} said their names out loud and then went to bed early.`, e: 'Looked at the photo, at the end.' },
    { i: x => `Came with ${pr(x, 'his', 'her')} own hammer and calls it a friend.`, c: x => `${x.name} fixed every squeaky bunk in the shelter in one night, talking to the hammer the whole time. Nobody slept, but now nothing squeaks.`, e: 'Fixed everything but the one thing.' },
    { i: x => 'Was a weather presenter on local TV. Still gives the forecast every morning.', c: x => `${x.name} gave the morning forecast in full TV voice: "Black rain, chance of more black rain, and a front of dread moving in from the east." It got applause.`, e: 'Forecast: black rain. Clearing, someday.' },
    { i: x => 'Hums when frightened. Hums a lot.', c: x => `${x.name} was humming on watch last night, and something outside hummed back, a little off-key. ${pr(x, 'He', 'She')} does not hum anymore.`, e: 'Stopped humming. We hum for them.' },
    { i: x => `Arrived with a knitting bag full of half-finished scarves for people ${pr(x, 'he', 'she')} lost.`, c: x => `${x.name} finished one of the scarves and gave it to someone here instead. ${pr(x, 'He', 'She')} said the person it was for would have liked that.`, e: 'Left a scarf on every bunk.' },
  ];
  const bioOf = p => (p && p.bio != null ? BIOS[p.bio] : null);
  E.intro = p => { const b = bioOf(p); return b ? ` ${b.i(p)}` : ''; };
  const a0 = E.addSurvivor;
  E.addSurvivor = (S, o) => {
    const p = a0(S, o); if (!p) return p;
    E.uniqueName(S, p);
    if (S.day > 1) {
      S.bioUsed = S.bioUsed || [];
      let free = BIOS.map((b, i) => i).filter(i => !S.bioUsed.includes(i));
      if (free.length && !(E.life && E.life(p).age < 18)) { p.bio = pick(free); S.bioUsed.push(p.bio); p.cbDay = S.day + 3 + Math.floor(Math.random() * 6); }
    }
    return p;
  };
  const ep0 = E.epitaph; E.epitaph = (S, p) => { const b = bioOf(p); return b && p.introDone && (p.cbDone || Math.random() < .6) ? b.e : ep0 ? ep0(S, p) : ''; };
  // the plain "joins you" cards get the person's line
  const say0 = E.say; E.say = (S, title, text, art) => {
    if (/ joins you$|^New faces?$/.test(title)) {
      const ppl = S.people.filter(o => o.alive && o.bio != null && o.joined === S.day && !o.introDone);
      if (ppl.length) { text = String(text).split('\n').map(line => { const x = ppl.find(o => line.startsWith(`${o.name} ${o.last},`) || title.startsWith(`${o.name} ${o.last}`)); if (x && !x.introDone) { x.introDone = 1; return `${line}${E.intro(x)}`; } return line; }).join('\n'); }
    }
    return say0(S, title, text, art);
  };

  // ===== 3. Repetition: one-off moments happen once, the door gets knocked on less, and the same card never comes back within days
  const ONCE = ['bitten', 'letters', 'sprout', 'mercenary', 'hum', 'polaroid', 'knocks', 'headcount', 'wallname', 'sleepwalk'];
  const DOOR = ['gatecomer', 'signal', 'refugees', 'bitten', 'mercenary', 'found_survivors'];
  const GAP = { goodnight: 9, birthday: 10, theft: 14, rainstop: 999, questmsg: 20, streak: 25, drone: 12, caravan: 8, toll: 10, cult: 18, hoarder: 16, scent: 6 };
  const GN = ['Somebody made a real stew, somebody found a guitar, and for an hour nobody counted anything.', 'Someone found a deck of cards. The arguments were about cards.', 'Someone put on a cassette of a ball game from twenty years ago. People cheered for a team that no longer exists.', 'Somebody started telling ghost stories, and they were so bad, so unlike anything outside, that everybody laughed until they cried.', 'Two people danced in the corridor to nobody singing. Then four. Then everyone, badly.', 'Somebody taught the shelter a clapping game from their school. You played it until the candles went out.'];
  E.evOk = (S, k) => {
    const m = S.evLast || {}, n = S.evN || {};
    if (ONCE.includes(k) && n[k]) return false;
    if (DOOR.includes(k) && S.day - (S.doorLast ?? -99) < 9) return false;
    if (S.day - (m[k] ?? -99) < (GAP[k] ?? 8)) return false;
    if (k === 'birthday' && !E.home(S).some(o => !o.sealed && !o.damned && !(S.bday || {})[o.id])) return false;
    if (k === 'goodnight' && (S.gnUsed || []).length >= GN.length) return false;
    return true;
  };
  E.evMark = (S, k) => { S.evLast = S.evLast || {}; S.evN = S.evN || {}; S.evLast[k] = S.day; S.evN[k] = (S.evN[k] || 0) + 1; if (DOOR.includes(k)) S.doorLast = S.day; };

  // the knock and the radio call, written differently each time
  const KNOCK = [
    'A stranger is knocking, shivering, hands up.',
    'Three slow knocks, then nothing, then three more. A man in a soaked parka, hood down so you can see his face.',
    'Someone is scratching at the hatch with a coin, the way you would if your knuckles were too broken to knock. A woman, barefoot.',
    'A teenager at the hatch with a hockey stick and a backpack full of somebody else\'s photographs. "I can work. I can work, I swear."',
    'An old man sitting on the hatch as if waiting for a bus. He says he heard there was a place down here. He does not say who told him.',
    'A woman calls your shelter by a name nobody here has ever used. She says she has been walking toward it for a month.',
    'Someone has been knocking since before dawn, very politely, every ten minutes exactly.',
    'A man in a hospital gown and a raincoat, with a wristband nobody can read. He keeps saying "thank you" before you have said anything.',
    'A woman with a dog leash and no dog. She asks if you have seen him. Then she asks if she can come in.',
    'A soldier, or someone wearing a soldier\'s jacket, with the name tag torn off. Unarmed, or pretending to be.',
  ];
  const RADIO = [
    'Someone is out there, low on batteries, asking if anyone is left. They can make it to you by morning.',
    'A girl\'s voice on the radio, reading out her address very carefully, as if someone taught her to. She has been alone four days.',
    'A man on the radio, out of breath, running. "I can see your vent smoke. Please. Please don\'t move."',
    'Static, then a woman laughing with relief that anyone answered at all. She is two streets away and the water is rising.',
    'A voice you think is a recording, until it says your street name and asks if it can come in.',
    'A trucker on channel 19, stuck on the overpass with a broken axle. He has a box of tinned fish and nobody to share it with.',
  ];
  const gv = EV.gatecomer.view; EV.gatecomer.view = (S, p, E2) => { const v = gv(S, p, E2); if (p.v == null) { S.kv = ((S.kv ?? Math.floor(Math.random() * KNOCK.length)) + 1) % KNOCK.length; p.v = S.kv; } v.text = v.text.replace('A stranger is knocking, shivering, hands up.', KNOCK[p.v]); return v; };
  const sv = EV.signal.view; EV.signal.view = (S, p, E2) => { const v = sv(S, p, E2); if (p.v == null) { S.rv = ((S.rv ?? Math.floor(Math.random() * RADIO.length)) + 1) % RADIO.length; p.v = S.rv; } v.text = RADIO[p.v]; return v; };

  // birthdays: one each, and no two the same
  const GIFTS = [
    x => 'a pair of socks with no holes in them',
    x => 'a candle stub, and a promise to light it on the day the rain stops',
    x => 'a drawing of the sky the way it used to look, coloured in with crayon and some guesswork',
    x => `a whole tin of peaches, which everybody pretends ${x.name} does not have to share`,
    x => `a harmonica with two working notes, which ${x.name} plays all night`,
    x => `a paperback with the last chapter torn out, so ${x.name} can decide how it ends`,
    x => 'a hand-sewn badge that just says "STILL HERE"',
    x => 'ten minutes alone in the only room with a lock, which is the best present anyone has had in years',
    x => `a jar with a real living moth in it, which ${x.name} lets go up the vent at midnight`,
    x => `a calendar drawn on cardboard with ${x.name}'s next birthday circled, which is the kindest kind of lie`,
  ];
  EV.birthday.view = (S, p) => {
    S.bday = S.bday || {};
    const h = E.home(S).filter(o => !o.sealed && !o.damned), fresh = h.filter(o => !S.bday[o.id]), x = (p.id && h.find(o => o.id === p.id)) || pick(fresh.length ? fresh : h);
    if (!x) return { title: 'Quiet', text: 'A quiet night.', art: {}, choices: ['Good'] };
    p.id = x.id; S.bday[x.id] = 1;
    if (p.g == null) { S.giftUsed = S.giftUsed || []; const f = GIFTS.map((g, i) => i).filter(i => !S.giftUsed.includes(i)); p.g = f.length ? pick(f) : Math.floor(Math.random() * GIFTS.length); S.giftUsed.push(p.g); }
    return { title: `${x.name}'s birthday`, text: `Somebody remembered. Nobody knows how. There is a candle stuck in a cold biscuit, a song sung too slowly, and a present wrapped in a map page: ${GIFTS[p.g](x)}. ${x.name} pretends not to cry, badly.`, art: { p: x.sprite }, choices: ['Happy birthday'] };
  };
  EV.goodnight.view = (S, p) => { S.gnUsed = S.gnUsed || []; if (p.i == null) { const f = GN.map((g, i) => i).filter(i => !S.gnUsed.includes(i)); p.i = f.length ? pick(f) : 0; S.gnUsed.push(p.i); } return { title: 'A good night', text: GN[p.i], art: {}, choices: ['Good'] }; };

  // the thief: a different face each time, and calling someone out has a cost
  EV.theft.make = S => {
    S.blamed = S.blamed || [];
    const h = E.humans(S).filter(o => !o.away && !o.sealed), again = S.thief && h.find(o => o.id === S.thief);
    const nb = h.filter(o => !S.blamed.includes(o.id)), tense = nb.filter(o => o.stress >= 3);
    const x = again || pick(tense.length ? tense : nb.length ? nb : h);
    return { id: x.id, guilty: again ? true : Math.random() < .5, again: !!again };
  };
  EV.theft.view = (S, p) => { const x = S.people.find(o => o.id === p.id); if (!x || !x.alive) return { title: 'Missing food', text: 'Six cans are gone. Nobody will look at anybody.', art: {}, choices: ['Say nothing'] }; return { title: p.again ? 'Missing food, again' : 'Missing food', text: p.again ? `More cans are gone. You let it go last time. People are looking at ${x.name} again, and this time they are looking at you too.` : `Six cans are gone, and ${x.name} has been sleeping better than anyone. People are looking at ${pr(x, 'him', 'her')}.`, art: { p: x.sprite }, choices: ['Say nothing', `Call ${pr(x, 'him', 'her')} out`] }; };
  EV.theft.pick = (S, p, i) => {
    const x = S.people.find(o => o.id === p.id); S.res.food = Math.max(0, S.res.food - 6); if (!x || !x.alive) return;
    S.blamed = S.blamed || []; S.blamed.push(x.id);
    if (i === 0) { E.home(S).forEach(o => E.addStress(S, o, 1)); S.order = Math.max(0, (S.order ?? 55) - (p.again ? 6 : 2)); S.thief = p.guilty && !p.again ? x.id : null; return; }
    S.thief = null;
    if (p.guilty) {
      S.res.food += 3; E.addStress(S, x, 3); E.home(S).forEach(o => { if (o.id !== x.id) o.stress = Math.max(0, o.stress - 1); });
      if (E.d10() <= 3) { E.depart(S, x, 'Caught stealing food. Could not stand being looked at.'); return E.say(S, 'Caught', `${x.name} had the cans in ${pr(x, 'his', 'her')} pillowcase. Half were already empty. ${pr(x, 'He', 'She')} said nothing at all, and in the morning ${pr(x, 'his', 'her')} bunk was stripped and the hatch was unbolted.`, { p: x.sprite }); }
      return E.say(S, 'Caught', `${x.name} had the cans in ${pr(x, 'his', 'her')} pillowcase. Three were still full. "I was hungry," ${pr(x, 'he', 'she')} said, which is true of everyone.`, { p: x.sprite });
    }
    E.addStress(S, x, 4); S.order = Math.max(0, (S.order ?? 55) - 4);
    E.say(S, 'It was not them', E.d10() <= 5 ? `Two days later the cans turned up in a rat nest behind the boiler, chewed open. ${x.name} heard everyone's apology and said "sure." ${pr(x, 'He', 'She')} eats alone now.` : `It was not ${x.name}. Nobody found out who it was. ${x.name} has stopped speaking to the people who looked hardest.`, { p: x.sprite });
  };

  // ===== 4. A full larder draws the dark
  E.lure = S => { const c = E.storeCaps(S), f = S.res.food / c.food, w = S.res.water / c.water, r = S.res.rounds / c.rounds; return globalThis.NOLURE ? 0 : Math.max(0, Math.min(1, ((f + w + r * .5) / 2.5 - .55) / .4)); }; // how full the stores look from outside
  const larder = S => {
    const c = E.storeCaps(S), cold = S.rooms.some(r => r.type === 'cold' && !r.broken);
    const keep = c.food * (cold ? .8 : .65), over = S.res.food - keep; // the back of a full storeroom rots, slower with a Cold Store
    if (over > 4) { const lost = Math.max(1, Math.round(over * (cold ? .05 : .1))); S.res.food -= lost; S.rotWeek = (S.rotWeek || 0) + lost; S.rotKeep = Math.round(keep); } // reported once a week (critic fix round 4)
    const wo = S.res.water - c.water * .8; if (wo > 6) S.res.water -= Math.max(1, Math.round(wo * .03));
    if (E.lure(S) > .45 && !S.lureWarned && S.day > 25) { S.lureWarned = S.day; S.queue.push({ k: 'note', p: { title: 'On the radio: Q.U.E.S.T.', text: '"You have done well. You have more than anyone within forty miles, and I am not the only one who can count. Things out there have noses. People out there have children. Both can smell a full storeroom through a steel hatch."', art: { q: 1 } } }); }
  };
  EV.scent = {
    chance: 4, when: S => S.day > 20 && E.lure(S) > .3,
    make: S => ({ v: Math.floor(Math.random() * 4), n: 4 + Math.round(E.lure(S) * 8) }),
    view: (S, p) => ({ title: 'They can smell it', text: [
      'Something circled the hatch all night, sniffing at the vent where the kitchen air goes out. In the morning there were long, thin handprints all the way round.',
      'Every rat for a mile has found the storeroom wall. You can hear them in the concrete, working, patient.',
      'A crowd stood in the rain across the road at dawn, not doing anything. Just looking at your vent. Some of them were children.',
      'A note pushed under the hatch seal in a careful hand: "We know you have plenty. We have a baby. We will not ask twice."',
    ][p.v], art: {}, choices: [`Bury the scraps and burn the waste (-${p.n} food)`, 'Let them smell it'] }),
    pick: (S, p, i) => { if (i === 0) { S.res.food = Math.max(0, S.res.food - p.n); S.noise = Math.max(0, (S.noise || 0) - .2); } else S.noise = (S.noise || 0) + .25 + E.lure(S) * .3; },
  };
  const tm = EV.toll.make; EV.toll.make = (S, E2) => { const r = tm(S, E2); r.ask = Math.round(r.ask * (1 + E.lure(S) * 1.5)); return r; };

  // ===== 5. Callbacks, so the people who join are people
  function bioDay(S) {
    E.humans(S).forEach(p => {
      if (p.bio == null || !p.introDone || p.cbDone || !p.cbDay || S.day < p.cbDay || p.away || p.sealed || S.queue.length > 3) return;
      p.cbDone = 1; S.queue.push({ k: 'note', p: { title: p.name, text: BIOS[p.bio].c(p), art: { p: p.sprite } } });
      E.home(S).forEach(o => { if (o !== p && !o.damned) o.stress = Math.max(0, o.stress - (Math.random() < .3 ? 1 : 0)); });
    });
  }

  // ===== 6. Perks: one screen a week, with each person's own pick already made
  E.perkLater = (S, p) => { S.perkQ = S.perkQ || []; if (!S.perkQ.includes(p.id)) S.perkQ.push(p.id); };
  function perkWeek(S) {
    if (!S.perkQ || !S.perkQ.length || S.day % 7) return;
    const ids = S.perkQ.filter(id => { const x = S.people.find(o => o.id === id); return x && x.alive; }); S.perkQ = [];
    const picks = ids.map(id => { const x = S.people.find(o => o.id === id), o = E.perkOptions(S, x); return { id, opts: o, k: o[0] }; }).filter(r => r.k);
    if (picks.length) S.queue.push({ k: 'lessons', p: { picks } });
  }
  EV.lessons = {
    view: (S, p) => ({ title: 'What they learned this week', text: p.picks.map(r => { const x = S.people.find(o => o.id === r.id); return `${x ? x.name : 'Someone'} (Level ${x ? x.level : '?'}): ${r.k}. ${E.perkDesc(r.k)}`; }).join('\n'), art: {}, choices: ['Good', 'Let me choose for each of them'] }),
    pick: (S, p, i) => {
      if (i === 0) { p.picks.forEach(r => { const x = S.people.find(o => o.id === r.id); if (x && x.alive && r.k && !x.perks.includes(r.k)) x.perks.push(r.k); }); return; }
      p.picks.slice().reverse().forEach(r => S.queue.unshift({ k: 'perk', p: { id: r.id, opts: r.opts } }));
    },
  };

  const t1 = E.truthDay; E.truthDay = S => { t1(S); larder(S); bioDay(S); perkWeek(S); };

  // ===== 7. Run reports and quest finds, written as what happened
  const PLACE = /\b(unit|room|stockroom|storage|office|garage|kitchen|tent|shed|closet|basement|aisle|counter|desk|cabinet|locker|truck|car|van|attic|bay|pantry|cellar|lot|yard|loft|booth|bathroom|lobby|lab|ward|cooler|freezer|station|apartment|house|backroom)\b/i;
  const JUNK = /rotten|nothing|empty|spoiled|full of the dead|picked clean|stripped|already taken|gone\b|burned out|firebombed|collapsed|flooded/i;
  E.tidyFind = t => {
    t = String(t).replace(/<\/?b>/g, '').trim().replace(/\.$/, '');
    const m = t.match(/^([^:]{3,40}):\s*(.+)$/);
    if (m) { const [, l, r] = m; if (/^[\d\s.,]+(gal|lbs?|oz|days?|rounds?|cans?)?$/i.test(r)) t = l; else if (PLACE.test(l)) t = `${r.replace(/\.$/, '')} from the ${l.replace(/'s\b/, "'s").toLowerCase()}`; else t = `${l}, ${r}`; }
    return t.replace(/\b1 (\w+?)s\b/g, 'a $1').replace(/\s{2,}/g, ' ');
  };
  E.junkFind = t => JUNK.test(String(t));
  E.runProse = (S, r) => {
    const out = [`${list(r.team)} went to ${r.place} on ${r.street}. It was ${String(r.status).toLowerCase()}.`];
    const good = r.finds.filter(f => !f.none && !f.danger && !(E.junkFind(f.t) && !f.gear)).map(f => low(E.tidyFind(f.t))).filter((t, i, a) => t && a.indexOf(t) === i);
    const empty = r.finds.filter(f => (f.none || (E.junkFind(f.t) && !f.gear)) && !f.danger).map(f => String(f.t)), bad = r.finds.filter(f => f.danger).map(f => low(String(f.t).replace(/\.$/, '')));
    (r.notes || []).forEach(n => out.push(n));
    if (empty.length && !good.length) out.push(`${dot(empty[0])} They searched until the light went and found nothing worth the walk.`);
    else if (empty.length) out.push(`Most of it was gone. ${dot(empty[0])}`);
    if (bad.length) out.push(`They found ${bad[0]}, and did not stay to find out more.`);
    if (good.length) out.push(`They came home with ${list(good.slice(0, 5))}${good.length > 5 ? `, and ${good.length - 5 > 1 ? `${good.length - 5} smaller things` : 'one more thing'}` : ''}.`);
    if (r.dead && r.dead.length) out.push(`${list(r.dead)} did not come back.`);
    if (r.left && r.left.length) out.push(`They had to leave ${r.left.length > 1 ? `${r.left.length} loads` : 'one load'} behind.`);
    return out.join(' ');
  };
  const rv = EV.runreport.view; EV.runreport.view = (S, r) => { const v = rv(S, r); v.text = r.story || E.runProse(S, r); return v; };
})();

// Research: points earned every day, spent on six trees of upgrades (Buddy 2026-11-16, "like Infection Free Zone").
// Simple on purpose: each tree is a line of 4 or 5 upgrades, bought in order. The last upgrade of three trees opens a new ending.
// Invented for this game, for DB's review.
(function () {
  const E = globalThis.ShelterEngine, D = globalThis.SHELTER_DATA, EV = globalThis.SHELTER_EVENTS;
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // the Lab: where research gets done faster
  D.ROOMS.lab = { name: 'Lab', art: 'radio', skill: 'analysis', power: 1, cap: 2, build: 30, unique: true, desc: 'Benches, notebooks and a microscope from the high school. Each worker here adds Research Points every day (Analysis).' };

  E.TREES = [
    { k: 'arms', n: 'Arms', d: 'Guns, ammo, and the hands to keep them working.' },
    { k: 'food', n: 'Food & Water', d: 'Eat tomorrow as well as today.' },
    { k: 'med', n: 'Medicine & Science', d: 'Keep people alive. Learn what the rain does to them.' },
    { k: 'def', n: 'Defense', d: 'See them coming. Make them pay for every step.' },
    { k: 'trans', n: 'Salvage & Transport', d: 'Go further, carry more, hear further.' },
    { k: 'com', n: 'Community', d: 'What holds people together down here, for better or worse.' },
  ];
  E.TECH = {
    a1: { t: 'arms', c: 10, n: 'Reloading Drills', d: 'The Reloading Bench makes half again as many rounds.' },
    a2: { t: 'arms', c: 24, n: 'Ammo Discipline', d: 'Burst and full-auto guns use one round less per attack.' },
    a3: { t: 'arms', c: 40, n: 'Gun Care', d: 'Repair Shoddy weapons to Standard in the Inventory, for 6 scrap.' },
    a4: { t: 'arms', c: 60, n: 'Pipe Guns', d: 'The Workshop can make a Pipe Pistol (9mm) and a Slam-Fire Shotgun (12-gauge).' },
    a5: { t: 'arms', c: 78, n: 'Gunsmith', d: 'Make a Bolt Rifle (.308) and a Rebuilt AR (5.56mm). Every gun fires with +1 die. Repair Standard weapons to High-Quality for 16 scrap.' },
    f1: { t: 'food', c: 10, n: 'Hydroponics', d: 'Grow Beds and the Mushroom Cellar make 25% more food.' },
    f2: { t: 'food', c: 24, n: 'Canning', d: 'Store 40 more food.' },
    f3: { t: 'food', c: 40, n: 'Black-Rain Filters', d: 'Rain Filters make 25% more water, and heavy black rain never gets into the water.' },
    f4: { t: 'food', c: 60, n: 'Breeding Stock', d: 'Animal Pens make half again as much food.' },
    m1: { t: 'med', c: 10, n: 'Antibiotic Cultures', d: 'With a Clinic built, you grow one dose of antibiotics every 6 days.' },
    m2: { t: 'med', c: 24, n: 'Sterile Practice', d: 'Sick people roll +1 die to get better every day.' },
    m3: { t: 'med', c: 40, n: 'Damned Studies', d: 'Everyone sealed in Quarantine adds 1 Research Point a day. The Checkpoint always spots hidden infection.' },
    m4: { t: 'med', c: 60, n: 'Neural Mapping', d: 'There is no cure. But the Damned show how the rain rewrites a mind, and how Q.U.E.S.T. could copy one. At the 11th Hour you can go with her into the simulations even if she does not fully trust you, and the crossing is safer.', end: 1 },
    d1: { t: 'def', c: 10, n: 'Watch Rotation', d: 'Anyone fighting at the Gate rolls +1 die.' },
    d2: { t: 'def', c: 24, n: 'Patrols', d: 'People in the Guard Room patrol at dawn. They spot what is coming tonight, and sometimes bring back scrap or food. Patrols can get hurt.' },
    d3: { t: 'def', c: 40, n: 'Kill Zones', d: 'Spike pits and tripwires hit for 5 instead of 3.' },
    d4: { t: 'def', c: 60, n: 'Turret Gunners', d: 'Scrap turrets fire at three enemies and use 2 rounds a fight instead of 4.' },
    t1: { t: 'trans', c: 10, n: 'Bicycles', d: 'Runs to far places come back in one day instead of two.' },
    t2: { t: 'trans', c: 24, n: 'Hand Carts', d: 'Every runner carries 30 lb more.' },
    t3: { t: 'trans', c: 40, n: 'Scout Maps', d: 'The Radio Room finds new places half again as fast.' },
    t4: { t: 'trans', c: 60, n: 'Radio Relay', d: 'A trade caravan comes every 7 days. At the 11th Hour you can always answer the other signal in the sky.', end: 1 },
    c1: { t: 'com', c: 10, n: 'Lessons', d: 'Everyone gains 1 extra experience a day.' },
    c2: { t: 'com', c: 24, n: 'Rituals', d: 'A staffed Chapel or Common Room takes 1 more Stress off everyone each day.' },
    c3: { t: 'com', c: 40, n: 'Shared Table', d: 'Everyone eats 10% less.' },
    c4: { t: 'com', c: 60, n: 'The Council', d: 'Elected heads of each room. The Trade Post earns double and Order rises every day. Opens an ending. Locks out The Congregation.', end: 1, lock: 'c5' },
    c5: { t: 'com', c: 60, n: 'The Congregation', d: 'One faith, one voice. Order and calm every day, and Stress melts away. Every 12 days, someone goes up into the rain at the end of the sermon. Opens an ending. Locks out The Council.', end: 1, lock: 'c4' },
  };
  const order = t => Object.keys(E.TECH).filter(k => E.TECH[k].t === t);
  const tech = S => S.tech || (S.tech = { rp: 0, got: [], earned: 0 });
  E.techOn = (S, k) => !!(S && S.tech && S.tech.got.includes(k));
  E.techRP = S => tech(S).rp;
  E.techState = (S, k) => { // 'got' | 'open' | 'locked' | 'later'
    const d = E.TECH[k], T = tech(S); if (T.got.includes(k)) return 'got';
    if (d.lock && T.got.includes(d.lock)) return 'locked';
    const line = order(d.t).filter(x => !E.TECH[x].lock || x === k), i = line.indexOf(k), prev = k === 'c5' ? 'c3' : line[i - 1];
    return !prev || T.got.includes(prev) ? 'open' : 'later';
  };
  E.buyTech = (S, k) => { const d = E.TECH[k], T = tech(S); if (!d || E.techState(S, k) !== 'open' || T.rp < d.c) return false; T.rp -= d.c; T.got.push(k); E.log(S, `Research done: ${d.n}.`, 'good'); return true; };
  E.techIncome = S => { // Research Points a day
    const lab = S.rooms.find(r => r.type === 'lab'), ws = lab && !lab.broken ? E.workers(S, lab) : [];
    let n = 1 + ws.reduce((a, p) => a + .5 + p.skills.analysis / 4, 0) + (ws.length ? lab.tier * .5 : 0);
    if (E.techOn(S, 'm3')) n += E.sealed(S).length;
    return Math.round(n * 10) / 10;
  };

  // ---- hooks into the rest of the game
  const oOut = E.outputOf; E.outputOf = (S, r, bo) => { let v = oOut(S, r, bo); if (!v) return v;
    if ((r.type === 'grow' || r.type === 'cellar') && E.techOn(S, 'f1')) v *= 1.25;
    if (r.type === 'filter' && E.techOn(S, 'f3')) v *= 1.25;
    if (r.type === 'pens' && E.techOn(S, 'f4')) v *= 1.5;
    return Math.round(v * 10) / 10; };
  const oCaps = E.storeCaps; E.storeCaps = S => { const c = oCaps(S); if (E.techOn(S, 'f2') && c.food != null) c.food += 40; return c; };
  const oKit = E.kitchenMult; E.kitchenMult = S => oKit(S) * (E.techOn(S, 'c3') ? .9 : 1);
  const oCarry = E.teamCarry; E.teamCarry = (S, team, truck) => oCarry(S, team, truck) + (E.techOn(S, 't2') ? team.length * 30 : 0);
  const oRun = E.startRun; E.startRun = (S, ...a) => { const ok = oRun(S, ...a); if (ok && E.techOn(S, 't1')) { const r = S.runs[S.runs.length - 1]; if (r) r.left = 1; } return ok; };
  E.gearRepairCost = (S, g) => (!g || g.kind === 'armor') ? null : g.cond === 'Shoddy' && E.techOn(S, 'a3') ? 6 : g.cond === 'Standard' && E.techOn(S, 'a5') ? 16 : null;
  E.repairGear = (S, g) => { const c = E.gearRepairCost(S, g); if (c == null || S.res.scrap < c) return false; S.res.scrap -= c; g.cond = g.cond === 'Shoddy' ? 'Standard' : 'High-Quality'; E.log(S, `Repaired the ${g.n}. It is ${g.cond} now.`, 'good'); return true; };

  // every morning
  const oEnd = E.endDay; E.endDay = S => {
    const d0 = S.day, before = { radio: S.radio }; const ok = oEnd(S); if (S.day === d0 || S.over) return ok;
    const T = tech(S), gain = E.techIncome(S); T.rp += gain; T.earned += gain;
    const home = E.home(S).filter(p => !p.sealed && !p.away), staffed = t => S.rooms.filter(r => r.type === t && !r.broken).some(r => E.workers(S, r).length);
    if (E.techOn(S, 'a1')) { const b = S.rooms.find(r => r.type === 'bench'), w = b && E.workers(S, b)[0]; if (w && !b.broken) { const add = Math.round((2 + b.tier + Math.floor(Math.max(0, E.pool(w, 'engineering')) / 2)) * 3 * .5); S.res.rounds += add; } }
    if (E.techOn(S, 'm1') && S.rooms.some(r => r.type === 'clinic') && S.day % 6 === 0) { E.addItem(S, 'antibiotics', 1); E.log(S, 'A new dose of antibiotics is ready.', 'good'); }
    if (E.techOn(S, 't3') && staffed('radio') && before.radio != null && S.radio > before.radio) S.radio += Math.round((S.radio - before.radio) * .5);
    if (E.techOn(S, 't4') && S.day % 7 === 0 && !S.queue.some(q => q.k === 'caravan')) S.queue.push({ k: 'caravan', p: {} });
    if (E.techOn(S, 'c1')) home.forEach(p => { p.xp += 1; });
    if (E.techOn(S, 'c2') && (staffed('chapel') || staffed('common'))) home.forEach(p => { p.stress = Math.max(0, p.stress - 1); });
    if (E.techOn(S, 'c4')) { if (staffed('trade')) { const w = E.workers(S, S.rooms.find(r => r.type === 'trade'))[0]; S.res.rounds += 2 + Math.floor(w.skills.negotiation / 2); } S.order = Math.min(100, (S.order || 50) + 1); }
    if (E.techOn(S, 'c5')) {
      S.order = Math.min(100, (S.order || 50) + 2); home.forEach(p => { p.stress = Math.max(0, p.stress - 1); });
      if (S.day % 12 === 0) { const h = E.humans(S).filter(p => !p.away && !p.sealed && !p.damned); if (h.length > 4) { const v = h.slice().sort((a, b) => (a.level - b.level) || (b.stress - a.stress))[0]; E.kill(S, v, 'Walked up into the rain at the end of the sermon. Everyone sang.'); E.say(S, 'The offering', `${v.name} raised a hand when the question was asked. Nobody stopped ${v.he === 'he' ? 'him' : 'her'}. The hatch was opened, and closed, and the singing went on a long time after.`); } }
    }
    if (E.techOn(S, 'd2') && S.threat) { // dawn patrol from the Guard Room
      const gr = S.rooms.find(r => r.type === 'guardroom'), ps = gr ? E.workers(S, gr).filter(p => p.hp > 0) : [];
      if (ps.length) {
        const best = ps.map(p => E.rollSkill(p, 'survival', 6)).reduce((a, r) => Math.max(a, r.succ), 0);
        if (best >= 1 && !S.threat.known) { S.threat.known = true; E.log(S, `The patrol saw signs of what is coming tonight: ${E.threatText ? E.threatText(S.threat) : 'trouble'}.`, 'good'); }
        if (best >= 2 && Math.random() < .5) { const s = 1 + Math.floor(Math.random() * 4); S.res.scrap += s; E.log(S, `The patrol brought back ${s} scrap.`, 'good'); }
        if (Math.random() < .1) { const p = pick(ps); p.hp = Math.max(1, p.hp - 2 - Math.floor(Math.random() * 3)); E.log(S, `${p.name} came back from patrol bleeding.`, 'bad'); }
        ps.forEach(p => { p.xp += 1; });
      }
    }
    return ok;
  };
  // finished quests teach something too
  const oQend = E.Q && E.Q.back; if (oQend) E.Q.back = S => { const n0 = (S.stat && S.stat.quests) || 0; const r = oQend(S); if (((S.stat && S.stat.quests) || 0) > n0) { tech(S).rp += 4; tech(S).earned += 4; } return r; };

  // ---- the endings research opens
  Object.assign(E.END, {
    council: { t: 'The Council', s: 'good', x: S => `The Council voted to open the hatch after the sky stopped falling, and you built a town on top of the shelter: walls, gardens, a school, a gallows. It is still running. Every spring the Council votes on who eats, and every spring the vote is very close.` },
    cult: { t: 'The Congregation', s: 'worst', x: S => `When the sky came down the whole shelter was singing. Nobody was afraid. Nobody had been afraid for months. The hatch stood open all night, and one by one, smiling, holding hands, ${E.humans(S).length ? 'they' : 'you'} walked up into the fire to meet it.` },
  });
  if (EV && EV.q_end) {
    const oV = EV.q_end.view, oP = EV.q_end.pick;
    EV.q_end.view = (S, p) => { const v = oV(S, p), extra = [];
      if (E.techOn(S, 'm4') && !(S.qend || []).includes('sim')) extra.push(['Go with her into the simulations', 'sim']);
      if (E.techOn(S, 'c4')) extra.push(['Let the Council decide: open the hatch and rebuild', 'council']);
      if (E.techOn(S, 'c5')) extra.push(['Gather the Congregation and open the hatch', 'cult']);
      if (E.techOn(S, 't4') && !(S.qend || []).includes('ships')) extra.push(['Answer the other signal in the sky', 'ships']);
      extra.forEach(([l, k]) => { const at = Math.max(0, v.choices.length - 1); v.choices.splice(at, 0, l); S.qend.splice(at, 0, k); });
      return v; };
    EV.q_end.pick = (S, p, i) => { const c = (S.qend || [])[i];
      if (c === 'sim' && E.techOn(S, 'm4')) { const a = S.qarc || { trust: 0 }; if (a.trust <= -3) return oP(S, p, i); E.home(S).forEach(o => E.addStress(S, o, 2)); const r = E.d10() + Math.min(3, Math.max(0, a.trust)) + 2; return E.finish(S, r >= 10 ? 'aos' : r >= 6 ? 'scatter' : r >= 3 ? 'loop' : 'hallway'); } // Neural Mapping: a safer crossing
      if (c === 'council') return E.finish(S, 'council');
      if (c === 'cult') return E.finish(S, 'cult');
      return oP(S, p, i); };
  }
  if (E.END_HINT) Object.assign(E.END_HINT, { council: 'Form The Council.', cult: 'Join The Congregation.' });
})();

// ===== Critic fixes 2026-11-16: cards know who is alive and who just died
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, pick = a => a[Math.floor(Math.random() * a.length)];
  E.deadSince = (S, d) => (S.memorial || []).filter(m => !m.dog && !m.left && m.day >= S.day - d);
  E.headN = S => E.humans(S).filter(o => !o.away).length;
  const ok0 = E.evOk; E.evOk = (S, k) => {
    const h = E.headN(S), grief = E.deadSince(S, 4).length;
    if (['goodnight', 'birthday', 'streak'].includes(k) && grief) return false;
    if (k === 'goodnight' && h < 5) return false;
    if (k === 'birthday' && h < 3) return false;
    if (['theft', 'hoarder', 'cult', 'strike'].includes(k) && h < 4) return false;
    return ok0 ? ok0(S, k) : true;
  };
  // a good night queued before a death turns into a wake
  const gn0 = EV.goodnight.view; EV.goodnight.view = (S, p, x) => {
    const dead = E.deadSince(S, 2), h = E.headN(S);
    if (dead.length) return { title: 'A wake', text: `Nobody played anything tonight. Someone set out ${dead.length > 1 ? `${dead.length} cups` : 'a cup'} at the table for ${dead.map(m => m.name.split(' ')[0]).join(' and ')}, and nobody touched ${dead.length > 1 ? 'them' : 'it'}.`, art: {}, choices: ['Sit with them'] };
    if (h < 5) return { title: 'A quiet night', text: h <= 1 ? 'You talk to the generator for a while. It is the only thing that answers.' : `The ${h === 2 ? 'two' : h === 3 ? 'three' : 'four'} of you eat together at one end of a table built for twenty. Somebody laughs at something small, and it carries.`, art: {}, choices: ['Good'] };
    return gn0(S, p, x);
  };
  // the weekly table: no "nobody died" in a week with graves, and a nearly empty shelter reads like one
  const wk0 = EV.weekly.view; EV.weekly.view = (S, p, x) => {
    const v = wk0(S, p, x), dead = E.deadSince(S, 7), h = E.headN(S);
    if (dead.length && p.r >= 4) { v.title = dead.length > 2 ? 'A week of graves' : 'A hard week'; v.text = `${dead.map(m => m.name.split(' ')[0]).join(', ').replace(/, ([^,]*)$/, ' and $1')} ${dead.length > 1 ? 'are' : 'is'} gone. The chores still got done, because somebody has to do them. ${p.r >= 9 && S.res.food > 10 && S.res.water > 10 ? 'The stores came out ahead. Nobody felt like saying so.' : 'Nobody counted the days this week.'}`; }
    else if (h <= 2 && p.r >= 4) { v.title = 'A long week'; v.text = h <= 1 ? 'Seven days alone. You started saying good morning to the empty bunks.' : 'Seven days, two people, a lot of rooms with the lights off.'; }
    return v;
  };
  // a guaranteed Q.U.E.S.T. scene when the shelter collapses, with something useful in it
  const cEnd = E.endDay; E.endDay = S => {
    const r = cEnd(S), h = E.humans(S).length;
    S.peakN = Math.max(S.peakN || 0, h);
    if (!S.qCollapse && S.peakN >= 6 && h <= Math.floor(S.peakN * .6) && h > 0 && !S.over && !['eve', 'siege', 'after', 'done'].includes(S.demo) && S.day - (S.qBeat ?? -99) >= 3) {
      S.qCollapse = S.day;
      const need = E.needs(S), why = E.powerReason && E.powerReason(S);
      const tip = S.res.water < need.water * 2 ? 'Water first. A person lasts three days without it, and you do not have three days. Put your best engineer on the Rain Filter and keep the power on it.' : S.res.food < need.food * 2 ? 'Food first. Send a run to the nearest grocery or farm, even with tired people. Hungry hands drop things.' : why ? `The lights. ${why.t}` : 'Close the Gate tonight and let nobody in. Grieve tomorrow. Tonight you only have to still be here in the morning.';
      S.queue.push({ k: 'note', p: { title: 'On the radio: Q.U.E.S.T.', text: `"I have been counting too. You were ${S.peakN}. You are ${h}." A long pause, and for once the voice sounds tired. "I am not going to tell you it will be all right. I am going to tell you what to do first. ${tip}"\n\n"I will still be here. I am always still here."`, art: { q: 1 } } });
    }
    return r;
  };
})();

// ===== The girl in the yellow raincoat, from the opening (Buddy 2026-11-17): a rare, very dangerous random knock.
// Let her in and 3 times in 4 she leaves before dawn with one of you, to feed on. Keep the hatch shut and she waits.
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  E.GIRL_ON = true;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  EV.raincoat = {
    // Buddy 2026-11-17: no hatch knock any more (nobody would let her in); she only attacks people out on runs and trips
    view: (S, p) => {
      S.girlLast = S.day;
      const gate = S.rooms.find(r => r.type === 'gate'), g = gate && E.workers(S, gate).slice().sort((a, b) => E.pool(b, 'analysis') - E.pool(a, 'analysis'))[0];
      if (p.seen == null) p.seen = g ? E.rollSkill(g, 'analysis', 7).succ >= 1 : false;
      const back = (S.girlN || 0) > 0;
      return { title: 'A girl in a yellow raincoat', text: `${back ? 'Small, polite knocking again, just after dark. The yellow raincoat. She is back.' : 'Knocking, small and polite, just after dark. Through the porthole: a girl, maybe ten, in a yellow raincoat, hood up.'}\n\n"Please let me in. I'm so cold. I won't take up any room. You don't even have to feed me."${p.seen ? `\n\n${g.name}: "Look at her coat. It's been raining black for weeks, and it's clean. It's dry."` : ''}`, art: {}, choices: ['Open the hatch', 'Keep it shut'] };
    },
    pick: (S, p, i) => {
      S.girlN = (S.girlN || 0) + 1;
      const home = E.humans(S).filter(o => !o.away && !o.sealed), gate = S.rooms.find(r => r.type === 'gate'), guards = gate ? E.workers(S, gate) : [];
      const opened = i === 0 || !guards.length; // nobody on the Gate: she finds her own way in
      if (!opened) { home.forEach(o => E.addStress(S, o, 1)); return E.say(S, 'Through the porthole', `She stood there until morning, not shivering anymore. Before she left she put her face right up to the glass.\n\n"You'll get hungry," she said. "You always do."\n\nThere were small bare footprints all the way round the hatch, and none leading away.`); }
      const pool = home.slice().sort((a, b) => a.hp - b.hp), v = pool[0];
      home.forEach(o => E.addStress(S, o, 2));
      const how = i === 0 ? 'Somebody gave her a blanket and a place by the generator.' : 'Nobody was on the Gate. In the morning the hatch was open a hand\'s width, and nobody had opened it.';
      if (v && Math.random() < .75) {
        E.kill(S, v, 'Taken in the night by the girl in the yellow raincoat');
        return E.say(S, 'The yellow raincoat', `${how} In the night somebody heard ${v.name} say "it's okay, it's only her", very calmly, the way you talk to a child.\n\nIn the morning ${v.name}'s bunk was empty and the hatch was open. There were two sets of tracks in the mud outside. Only the small ones came back to the hatch, once, and stood there a while.\n\nThe raincoat was found on the ladder, folded neatly, dry.`);
      }
      if (v) { v.hp = Math.max(1, v.hp - 6); E.expose && E.expose(S, v, 1, 6, 'the girl'); }
      E.say(S, 'The yellow raincoat', `${how} In the night ${v ? v.name : 'someone'} woke up screaming, with her teeth in ${v ? (v.he === 'he' ? 'his' : 'her') : 'their'} arm, and her mouth was so much bigger than a little girl's mouth. Everyone was awake in seconds, and she was gone before the lights came on.\n\n${v ? v.name : 'They'} will live. The bite is black at the edges.`);
    },
  };
})();

// ===== Someone at the hatch: the arrival interview (Buddy 2026-11-16, "robust and fun because it will be done often").
// Step 1 at the porthole: ask up to two of four questions. Step 2 at the checkpoint: the medic's look and their bag. Then you decide.
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const GP = () => (globalThis.GEN && globalThis.GEN.people) || {};
  const CLS_SAY = {
    survivor: ['I kept myself alive this long. That has to count for something.', 'A bit of everything. Fixing, carrying, keeping quiet.'],
    medic: ['I was a nurse. Night shifts, mostly. I can stitch, set a bone, and keep my hands steady.', 'Paramedic. Eleven years. I have seen worse than anything you have down there.'],
    bruiser: ['I lift things and I hit things. Mostly in that order.', 'I was a bouncer. I can hold a door shut longer than anybody you know.'],
    sharpshooter: ['I hunted, before. Deer, mostly. I don\'t miss much.', 'Army. Two tours. Give me a rifle and a high place.'],
    scavenger: ['I find things. Locked places, back rooms. I know where people hid stuff.', 'Eight months on the road alone. I know every gas station for forty miles.'],
    shepherd: ['I kept animals. Goats, chickens. They kept me sane.', 'Farmer\'s kid. I can grow things in a bucket of mud if I have to.'],
  };
  const FROM = ['A shelter under the high school. The pumps failed and the water came in.', 'The highway. We had a car until we didn\'t.', 'An apartment on the ninth floor. I watched the street for a month before I came down.', 'A church basement. There were twelve of us. Now there\'s me.', 'The hospital, before it went bad. I left the night the lights went out.', 'Nowhere. I keep walking. I heard the hum of your generator from the road.', 'A school bus. Eleven of us lived in it for a month. The engine still worked, until the fuel didn\'t.', 'The water treatment plant. We thought clean water would save us. It drew everything to us instead.', 'A grain silo outside town. You learn to sleep standing up.', 'The zoo. Don\'t ask. Please don\'t ask.', 'A cruise terminal down by the docks. The ships never came back for us.', 'My sister\'s house. I buried her in the garden on Tuesday. I think it was Tuesday.', 'The radio station on the hill. We kept broadcasting until the battery died. Did you hear us?', 'A prison. I was a guard. Mostly I was a guard.', 'A car park under the mall. Level minus four. It never stopped dripping.', 'The airport. Planes on the runway, doors open, nobody in them.'];
  const OUT = [['raid', 'Raiders on the north road, two days behind me. They saw me come this way. I\'m sorry.'], ['site', 'There\'s a pharmacy nobody\'s touched. The shutter\'s welded, but the back wall is soft.'], ['none', 'Nobody. I haven\'t seen a living face in nineteen days. You\'re the first.'], ['none', 'A dog\'s been following me for a week. Skinny thing. Gone now, I think.'], ['none', 'Folks at a place called Hollow Creek. They turned me away. Said they were full.'], ["raid", "A truck with no lights, going slow, checking hatches. They had a list. I think your road was on it."], ["raid", "Men in hunting orange at the gas station. They asked me if I knew where people were hiding. I said no. I think they followed me anyway."], ["site", "The school on the hill. Gym is full of cots and canned food. Everyone who was in it left in a hurry."], ["site", "A delivery van on its side in the creek. Still sealed. I couldn't carry anything else."], ["site", "The vet clinic on Ash Street. Nobody thinks to loot a vet. Antibiotics are antibiotics."], ["none", "My brother. Somewhere. He went for water on the second day."], ["none", "A woman singing in the church tower every night at nine. I never went to find out who."], ["none", "Nobody. Then a kid in a yellow coat, far away. I didn't wait to see more."], ["none", "A man on a bicycle with a radio strapped to the handlebars, playing music, smiling. Going the other way."], ["none", "There were six of us when we started. Ask me about the other five tomorrow."], ["none", "Somebody is painting arrows on the walls in town. They all point here. I thought you knew."], ["none", "Soldiers, two weeks ago. Then gunfire. Then nothing."], ["none", "A family in a camper by the reservoir. They have a dog and a shotgun and they share neither."]];
  const BAG = [['food', 'a sack with', 'cans of food'], ['water', 'a jug with', 'water'], ['meds', 'a first aid tin with', 'Med supplies'], ['rounds', 'a box of', 'rounds'], ['scrap', 'a tool roll worth', 'scrap']];
  const she = x => GP()[x.sprite] === 'she';
  const he = x => (she(x) ? 'she' : 'he'), He = x => (she(x) ? 'She' : 'He'), his = x => (she(x) ? 'her' : 'his'), him = x => (she(x) ? 'her' : 'him');

  const setup = (S, p) => {
    if (p.who) return p.who;
    const used = new Set(S.people.filter(o => o.alive).map(o => o.sprite)), all = Object.keys(GP()), free = all.filter(n => !used.has(n));
    const sprite = pick(free.length ? free : all), cls = pick(['survivor', 'survivor', 'medic', 'bruiser', 'sharpshooter', 'scavenger', 'shepherd']);
    const lie = Math.random() < .2 ? pick(['medic', 'sharpshooter', 'bruiser'].filter(c => c !== cls)) : null;
    const bag = []; const n = 1 + (Math.random() < .45 ? 1 : 0);
    while (bag.length < n) { const b = pick(BAG); if (!bag.some(y => y[0] === b[0])) bag.push(b); }
    p.who = { sprite, name: (() => { const n0 = sprite[0].toUpperCase() + sprite.slice(1), t = E.takenNames ? E.takenNames(S) : new Set(); if (!t.has(n0)) return n0; const tmp = { name: n0, he: (globalThis.GEN.people[sprite] || 'she'), last: '' }; if (E.uniqueName) E.uniqueName(S, tmp); return tmp.name; })(), cls, lie, from: pick(FROM), out: pick(OUT), bag: bag.map(b => [b[0], b[1], b[2], b[0] === 'rounds' ? 10 + E.d10() * 3 : b[0] === 'scrap' ? 4 + E.d10() : 2 + Math.ceil(E.d10() / 2)]), gun: Math.random() < .25, photo: Math.random() < .5 };
    p.asked = []; p.ans = {}; p.step = 0;
    return p.who;
  };
  const checks = (S, p) => {
    const gate = S.rooms.find(r => r.type === 'gate'), g = gate ? E.workers(S, gate) : [], w = g.slice().sort((a, b) => E.pool(b, 'analysis') - E.pool(a, 'analysis'))[0];
    const cp = S.rooms.filter(r => r.type === 'checkpoint').flatMap(r => E.workers(S, r)).concat(S.hall ? g.filter(x => x !== w) : []), clinic = S.rooms.find(r => r.type === 'clinic'), cl = clinic ? E.workers(S, clinic) : [];
    const m = cp[0] || cl[0] || g.find(x => x !== w) || null;
    if (p.look === undefined) {
      const dog = E.dogs && E.dogs(S).some(d => d.alive && d.role === 'find' && !d.pup);
      p.look = dog ? 9 : w ? E.rollSkill(w, 'analysis', 6).succ : -1; p.dog = dog;
      p.med = E.techOn && E.techOn(S, 'm3') && m ? 9 : m ? E.rollSkill(m, 'medicine', 6).succ + (cp[0] ? 1 : 0) : -1;
    }
    return { w, m, cp: !!cp[0] };
  };
  const tell = (p, w, t) => (p.look >= 1 && (w || p.dog) ? `\n${p.dog ? 'The dog growls. ' : `${w.name}: `}${t}` : '');
  // critic fix round 4: the porthole reads people. The guard's Insight against the arrival's Deception, shown, and no verdict line more than 3 times a run.
  const VER = {
    ok: ['"That checks out. The mud on the boots matches."', '"Sounds right. I know that road."', '"Too slow to be rehearsed. I believe it."', '"Their hands stayed still the whole time. Honest, I think."', '"Story holds. The boots are worn through the way they should be."', '"I\'d buy it. Nobody lies that badly on purpose."', '"Fits. That coat has road dust from out that way."', '"They didn\'t try to sell it. People who lie try to sell it."', '"Same answer I\'d give. Sounds true."'],
    doubt: ['"Boots are too clean for that road."', '"They looked at the floor when they said it."', '"That came out too fast. Rehearsed."', '"Hands went to the pockets. Watch that."', '"That\'s not how you talk about a place you lived."', '"Something\'s off. I can\'t say what yet."', '"They told it twice and it changed the second time."', '"Too many details. Liars give you too many details."'],
  };
  const verdict = (S, p, w, lying) => {
    if (!(w || p.dog)) return '';
    S.verN = S.verN || {};
    if (p.dec == null) p.dec = E.roll(1 + Math.ceil(E.d10() / 2), 6).succ;
    if (!p.dog) { const bi = E.humans(S).filter(o => !o.away && !o.sealed && !o.damned).sort((a, b) => E.pool(b, 'insight') - E.pool(a, 'insight'))[0]; if (bi && (!w || E.pool(bi, 'insight') > E.pool(w, 'insight'))) w = bi; }
    const rr = p.dog ? null : E.rollSkill(w, 'insight', 6), ins = p.dog ? 3 : rr.succ, crit = !!(rr && rr.crit), seen = lying ? (crit || ins > p.dec) : ins === 0 && !crit && Math.random() < .25;
    const arr = VER[seen ? 'doubt' : 'ok'], fresh = arr.filter(t => (S.verN[t] || 0) < 3), t = pick(fresh.length ? fresh : arr); S.verN[t] = (S.verN[t] || 0) + 1;
    return `\n${p.dog ? 'The dog watches them, ears flat. ' : `${w.name}: `}${t}${p.dog ? '' : `\n(${w.name}, Insight: ${rr.dice.length} dice vs DR 6, rolled ${rr.dice.join(' ')}. ${ins} success${ins === 1 ? '' : 'es'} against their Deception ${p.dec}.${crit ? ' Cosmic Crit: nothing gets past them.' : ''})`}`;
  };
  const BIT_OK = ['rolls up both sleeves without being asked twice. Bruises, old scabs, no bites.', 'pulls off the jacket and turns round slowly, arms out. Scratches from brambles, nothing with teeth in it.', 'shows both arms, then the neck, then, without being asked, the ankles. Clean.', 'holds both arms up to the glass. A burn scar, a tattoo of a name, no bites.', 'says "Look all you want" and does not flinch while you do.', 'rolls up the sleeves. One forearm is wrapped in a dirty bandage. Under it: a cut from glass, clean edges, not a bite.'];
  const ANS = {
    where: { q: '"Where did you come from?"', a: (S, p, x, w) => p.mimic ? `"From where you came from." A pause that goes on too long. "From the road. The road."${tell(p, w, '"It repeated me. It\'s trying out words."')}` : `"${x.from}"${verdict(S, p, w, !!x.lie && Math.random() < .5)}` },
    bitten: { q: '"Anyone bitten? Show me your arms."', a: (S, p, x, w) => p.mimic ? `${He(x)} rolls up both sleeves at once, smooth as a machine. Clean skin. Too clean. Not a scratch, not a bruise, not a hair.${tell(p, w, '"Nobody out there has skin like that."')}` : p.hiddenDmd ? `"No. No, just a scratch from a fence." ${He(x)} rolls up one sleeve and keeps the other arm behind ${his(x)} back.${verdict(S, p, w, true)}` : `${He(x)} ${pick(BIT_OK)}${verdict(S, p, w, false)}` },
    skill: { q: '"What can you do?"', a: (S, p, x, w) => `"${pick(CLS_SAY[x.lie || x.cls] || CLS_SAY.survivor)}"${p.mimic ? tell(p, w, '"It answered before you finished asking."') : verdict(S, p, w, !!x.lie)}` },
    who: { q: '"Who else is out there?"', a: (S, p, x, w) => p.mimic ? `"Just me. Just me." It smiles. "Just me."${tell(p, w, '"Same tone all three times. Like a recording."')}` : `"${x.out[1]}"` },
  };
  const bagText = x => x.bag.map(b => `${b[1]} ${b[3]} ${b[2]}`).concat(x.gun ? ['a pistol with the serial filed off'] : []).concat(x.photo ? ['a creased photo of people who are not here'] : []).join(', ');
  const cellFree = S => E.cells(S) > E.sealed(S).length;

  EV.gatecomer.view = (S, p) => {
    const x = setup(S, p), { w, m, cp } = checks(S, p), room = E.roomFor(S);
    const knock = p.knock || (p.knock = pick([`Three slow knocks. Through the porthole: ${x.name}, soaked to the bone, hands up and empty.`, `Someone is scratching at the hatch with a coin. ${x.name}, hood down so you can see ${his(x)} face, breath fogging the glass.`, `A fist on the hatch, then a voice: "Please. I can work." ${x.name}, shivering, with a pack on ${his(x)} back.`, `${x.name} is sitting on the hatch like ${he(x)} is waiting for a bus. ${He(x)} stands up when the porthole slides open.`,
      `Knocking in a pattern: three, two, three. Through the porthole, ${x.name}, grinning nervously. "Sorry. Habit. We used that at the last place."`,
      `${x.name} is lying on the hatch, face up in the rain, not moving. When the porthole opens ${he(x)} says "Oh thank God" without opening ${his(x)} eyes.`,
      `A flashlight blinks at the porthole: on, off, on. ${x.name} is holding it under ${his(x)} chin like a kid telling ghost stories, to show ${his(x)} face is a face.`,
      `${x.name} has written PLEASE on a piece of cardboard and holds it up to the glass. The ink is running.`,
      `Somebody is kicking the hatch, slow and steady. ${x.name}, both hands full: a bag in one, a dead rabbit in the other. "I brought dinner."`,
      `${x.name} is singing, quietly, right up against the hatch, so whoever is inside knows ${he(x)} is not one of them. ${He(x)} stops when the porthole opens, embarrassed.`,
      `The alarm wire twitches. ${x.name} is standing exactly where the old sign says to stand, as if ${he(x)} read the rules on the way in.`,
      `${x.name} knocks once, then sits back on ${his(x)} heels and waits, the way you wait at a door you have been turned away from before.`]));
    const log = p.asked.map(k => `${ANS[k].q}\n${p.ans[k]}`).join('\n\n');
    if (p.step === 0) {
      const left = Object.keys(ANS).filter(k => !p.asked.includes(k));
      const head = p.asked.length ? knock : `${knock}\n\n${w ? `${w.name} is on the porthole.` : 'Nobody is on the Gate to read them, so you will have to judge for yourself.'} You have time for one question before the rain gets to whoever is standing out there. Make it count.`;
      return { title: 'Someone at the hatch', text: `${head}${log ? `\n\n${log}` : ''}`, art: { p: x.sprite }, choices: left.map(k => `Ask: ${ANS[k].q}`).concat(['Enough talk. Bring them to the checkpoint']) };
    }
    const med = !m ? 'Nobody is free to check them over.' : p.med >= 1 ? (p.mimic ? `${m.name} presses two fingers to ${his(x)} neck and goes pale. "There's no pulse. There's no pulse and it's talking."` : p.hiddenDmd ? `${m.name} checks eyes and gums${cp ? ' under the Checkpoint lamp' : ''}: the black is already in ${him(x)}. Not far along, but it's there.` : `${m.name} checks eyes, gums and both arms${cp ? ' under the Checkpoint lamp' : ''}: clean. No rain in ${him(x)}.`) : `${m.name} checks ${him(x)} over and finds nothing, but it was a rushed look in bad light.`;
    p.opts = [];
    if (room) p.opts.push(['in', 'Let them in. They keep their things'], ['share', 'Let them in, but the bag goes to the stores']);
    if (cellFree(S)) p.opts.push(['iso', 'Quarantine first, decide later']);
    if (room) p.opts.push(['watch', 'Let them in, and someone sleeps with a gun on them']);
    p.opts.push(['away', 'Turn them away']);
    return { title: `${x.name} at the checkpoint`, text: `${log ? `${log}\n\n` : `${knock}\n\n`}Medicine: ${med}\nThe bag: ${bagText(x)}.${room ? '' : '\n\nThere is no bed for them. Only Quarantine or the road.'}`, art: { p: x.sprite }, choices: p.opts.map(o => o[1]) };
  };

  EV.gatecomer.pick = (S, p, i) => {
    const x = setup(S, p), { w } = checks(S, p);
    if (p.step === 0) {
      const left = Object.keys(ANS).filter(k => !p.asked.includes(k));
      if (i < left.length) { const k = left[i]; p.ans[k] = ANS[k].a(S, p, x, w); p.asked.push(k); if (k === 'who' && !p.mimic) p.outDone = x.out[0]; }
      if (i >= left.length || p.asked.length >= 1) p.step = 1;
      S.queue.unshift({ k: 'gatecomer', p });
      return;
    }
    if (!p.opts) EV.gatecomer.view(S, p);
    const o = (p.opts[i] || ['away'])[0];
    // what they told you about the road matters whatever you decide
    if (p.outDone === 'raid') { S.noise = (S.noise || 0) + .35; E.log(S, `${x.name} warned you about raiders on the north road. Keep the Gate manned.`, 'bad'); }
    if (p.outDone === 'site') { S.res.meds += 1; E.log(S, `${x.name} told you how to get into an untouched pharmacy. Somebody went and came back with Med supplies.`); }
    if (o === 'away') {
      if (!p.mimic) E.humans(S).forEach(h => { if (E.psy && E.psy(h).a >= 7) E.addStress(S, h, 1); });
      return E.say(S, 'The porthole closes', p.mimic ? 'It stood in the rain and watched the porthole until dawn, not blinking. In the morning it was gone, and so were the birds.' : pick([`${x.name} stood there a long time. Then ${he(x)} nodded, like ${he(x)} had expected it, and walked back into the rain.`, `"Okay," ${x.name} said. Just that. Nobody slept well.`, `${x.name} left something on the hatch before going: ${x.photo ? 'the photo, face up, in the rain' : 'a can of food, for the next person you turn away'}.`]), { p: x.sprite });
    }
    if (p.mimic) {
      const gate = S.rooms.find(r => r.type === 'gate'), g = gate ? E.workers(S, gate) : [];
      if (o === 'iso') return E.say(S, 'The cell', `It tore at the Quarantine door all night, in ${x.name}'s voice, then in yours. ${g[0] ? g[0].name : 'Somebody'} put it down through the slot at dawn. Nobody else got hurt.`);
      const m = E.named('Mimic Survivor', Math.max(4, Math.ceil(S.day / 14))) || E.named('Infected Human', 2);
      if (!m) return E.say(S, 'Gone', 'By morning the stranger was gone. The blanket you gave them was cold, and wet, and full of something like hair.');
      const home = E.home(S).filter(h => !h.sealed && !h.damned);
      const team = o === 'watch' ? g.concat(home.filter(h => !g.includes(h)).slice(0, 2)) : (g.length ? g : home.slice(0, 3));
      if (o === 'watch' && m.hp) m.hp = Math.ceil(m.hp * .6);
      const f = E.fight(S, team, [m], { where: 'the hatch', inside: true });
      return E.say(S, 'It was never a person', o === 'watch' ? 'It went for the throat at three in the morning, and found a gun already pointed at it.' : 'It wore a person the way you wear a coat.', { m: 'mimic-survivor', fight: f });
    }
    const np = E.addSurvivor(S, { sprite: x.sprite, cls: x.cls, dmd: p.hiddenDmd || undefined }); if (!np) return;
    np.name = x.name; if (p.hiddenDmd) np.dmd = p.hiddenDmd; if (x.lie) np.claimed = x.lie;
    const L = E.leader && E.leader(S), rel = (a, b, v) => { if (a && b && a !== b && E.addRel) E.addRel(S, a, b, v); };
    if (o === 'in') { np.stress = 0; rel(np, L, 15); x.bag.forEach(b => { S.res[b[0]] = (S.res[b[0]] || 0) + Math.floor(b[3] / 2); }); }
    if (o === 'share') { x.bag.forEach(b => { S.res[b[0]] = (S.res[b[0]] || 0) + b[3]; }); np.stress = (np.stress || 0) + 2; rel(np, L, -15); }
    if (o === 'watch') { np.stress = (np.stress || 0) + 1; rel(np, L, -5); }
    if ((o === 'in' || o === 'watch') && x.gun) S.res.rounds += 6;
    if (o === 'iso') E.seal(S, np);
    const after = { in: ` ${He(x)} put half of what was in the bag on the table anyway, and said thank you twice.`, share: ` ${He(x)} watched the bag get emptied into your stores and said nothing at all.`, iso: ` ${He(x)} sits in the Quarantine cell with ${his(x)} knees up, waiting to see if you will open it.`, watch: ` ${He(x)} noticed the gun. ${He(x)} sleeps facing it.` }[o] || '';
    const lieT = x.lie ? `\n\n${x.name} said ${he(x)} could do more than ${he(x)} can. You will find out the first time it matters.` : '';
    E.say(S, `${x.name} ${np.last} joins you`, `${E.classNameOf(np)}. Level ${np.level}.${after}${lieT}`, { p: np.sprite });
  };
})();

// ===== Entry Hall and ladders you build (Buddy 2026-11-17). New games only (S.hall); old saves keep their layout.
// Row 0: one room left, the Entry Hall in the middle over the shaft (it is the Gate, and its second worker runs the checkpoint), one room right.
// Below that a floor is only reached by a ladder: the center ladder down the shaft, or a side ladder down the left or right edge.
(() => {
  const E = globalThis.ShelterEngine;
  const W = r => r.w || 1;
  const ng0 = E.newGame; E.newGame = (d) => {
    const S = ng0(d); if (!S.mid) return S;
    S.hall = true; S.lad = { c: 2, l: -1, r: -1 }; // deepest row each ladder reaches; -1 = not built
    const gate = S.rooms.find(r => r.type === 'gate'); if (gate) { gate.row = 0; gate.col = 1; gate.w = 2; }
    E.relayout && E.relayout(S);
    return S;
  };
  E.maxRow = S => Math.max(...S.slots.map(s => s.row));
  E.ladderOk = (S, p) => {
    if (!S.hall) return false; const L = S.lad || (S.lad = { c: 0, l: -1, r: -1 }), d = L[p] ?? -1;
    if (d >= E.maxRow(S)) return false;
    if (p === 'l' && d < 0 && !E.roomAt(S, 0, 0)) return false; // a side ladder starts in the room beside the Entry Hall
    if (p === 'r' && d < 0 && !E.roomAt(S, 0, 3)) return false;
    return true;
  };
  E.ladderCost = (S, p) => { const d = Math.max(0, (S.lad || {})[p] ?? 0); return 10 + d * 4 + (p === 'c' ? 0 : 6); };
  E.buildLadder = (S, p) => {
    if (!E.ladderOk(S, p)) return false; const c = E.ladderCost(S, p); if (S.res.scrap < c) return false;
    S.res.scrap -= c; S.lad[p] = Math.max(1, (S.lad[p] ?? -1) + 1); if (p !== 'c' && S.lad[p] < 1) S.lad[p] = 1;
    E.log(S, `Built a ladder down to floor ${S.lad[p] + 1} ${({ c: 'in the middle shaft', l: 'on the left side', r: 'on the right side' })[p]}.`, 'good');
    return true;
  };
  const re0 = E.reachable; E.reachable = (S, row, col) => {
    if (!S.hall) return re0(S, row, col);
    if (row === 0) return true; // the top floor opens straight off the Entry Hall
    const L = S.lad || {}, has = (r, c) => !!E.roomAt(S, r, c);
    const left = col <= 1;
    // from the center ladder: walk outward from the shaft through built rooms
    if ((L.c ?? -1) >= row) { let ok = true; if (left) { for (let c = col + 1; c <= 1; c++) if (!has(row, c)) ok = false; } else { for (let c = 2; c < col; c++) if (!has(row, c)) ok = false; } if (ok) return true; }
    // from a side ladder: walk inward from the edge
    if (left && (L.l ?? -1) >= row) { let ok = true; for (let c = 0; c < col; c++) if (!has(row, c)) ok = false; if (ok) return true; }
    if (!left && (L.r ?? -1) >= row) { let ok = true; for (let c = col + 1; c <= 3; c++) if (!has(row, c)) ok = false; if (ok) return true; }
    return false;
  };
  // the Entry Hall never grows sideways, and nothing else may cross the shaft
  const ce0 = E.canExpand; E.canExpand = (S, r) => (S.hall && r.type === 'gate' ? false : ce0(S, r));
})();

// ===== Life before, and temperaments (Buddy 2026-11-17: new personality types; use where they're from, age, hobbies, trauma)
// Every resident gets a hometown, an old job that fits their age, a hobby, a keepsake, a fear, often a trauma, and one of 12 temperaments.
// Traumas fire on what happens in the shelter; temperaments do something small every few days; both feed the chatter.
(() => {
  const E = globalThis.ShelterEngine, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const FROM = ['a farm town in Kansas', 'Lagos', 'the Bronx', 'a fishing village in Maine', 'Manila', 'Houston', 'a reservation in Arizona', 'Glasgow', 'Mexico City', 'a trailer park off Route 9', 'Seoul', 'Detroit', 'a ski town in Colorado', 'Karachi', 'New Orleans', 'Kraków', 'a suburb nobody remembers', 'Chicago', 'Addis Ababa', 'Oakland', 'a mining town in West Virginia', 'São Paulo', 'Toronto', 'Atlanta', 'a houseboat on the river', 'Tehran', 'Kyiv', 'Honolulu', 'Anchorage', 'Columbus'];
  const JOBS = { kid: ['a sixth grader', 'a kid who hated school', 'a paperboy for a week', 'a kid who sold lemonade'], teen: ['a high school student', 'a shelf stacker on weekends', 'a lifeguard at the town pool', 'a junior varsity point guard', 'a kid who fixed phones for cash'],
    adult: ['a long-haul trucker', 'an accountant', 'a line cook', 'a nurse', 'a schoolteacher', 'a roofer', 'a bank teller', 'a security guard', 'an electrician', 'a hairdresser', 'a bus driver', 'a dental hygienist', 'a cell tower technician', 'a real estate agent', 'a bartender', 'a social worker', 'a plumber', 'a welder', 'a call center worker', 'a librarian', 'a pastor', 'a paramedic', 'a delivery driver', 'a mechanic', 'a pharmacist', 'a carpenter', 'a cop', 'an army medic', 'a farmhand', 'a museum guard'],
    old: ['a retired mailman', 'a retired seamstress', 'a retired coal miner', 'a retired judge', 'a retired chemistry teacher', 'a retired fisherman', 'a widow who ran a diner', 'a retired railway man', 'a retired midwife', 'a retired boxer'] };
  const HOBBY = ['chess', 'fishing', 'knitting', 'birdwatching', 'church choir', 'karaoke', 'model trains', 'baking bread', 'poker night', 'skateboarding', 'gardening', 'crossword puzzles', 'boxing', 'drawing comics', 'salsa dancing', 'restoring old cars', 'video games', 'marathons', 'ham radio', 'woodcarving', 'stand-up comedy open mics', 'quilting', 'bowling league', 'stargazing', 'guitar', 'hunting', 'tropical fish', 'reading mysteries', 'bodybuilding', 'collecting stamps'];
  const KEEP = ['a photo of a dog that did not make it', 'a wedding ring on a string', 'a child\'s drawing, folded small', 'a pocket Bible with a bullet hole in it', 'a car key to a car that is gone', 'a cassette with no player', 'a medal from a war nobody talks about', 'a lighter that belonged to their brother', 'a hospital bracelet', 'a seashell', 'a broken watch stopped at 4:12', 'a lucky coin', 'a lock of hair in an envelope', 'a postcard never sent', 'a hotel key card'];
  const TRAUMA = [
    ['fire', 'Got out of a house fire. Their family did not.'], ['dark', 'Was trapped two days in a collapsed basement, in the dark.'], ['hunger', 'Went eleven days without food on the road.'],
    ['loss', 'Watched their whole family turn, one by one.'], ['crowds', 'Survived a stampede at the evacuation center.'], ['raid', 'Was held by raiders for a month.'],
    ['rain', 'Was caught out in the first black rain and saw what it did.'], ['dogs', 'Was mauled by a pack of dogs in the first week.'], ['alone', 'Spent sixty days completely alone before finding anyone.'], ['guilt', 'Left someone behind to save themselves.'], ['flood', 'Rode out the flood on a roof for four days.'], ['tunnel', 'Crawled a mile through a storm drain to get out of the city.'], ['bite', 'Was bitten once, and has never told anyone how they lived.'], ['ward', 'Worked the last open hospital ward until it closed.'], ['road', 'Walked here from the coast, alone, in winter.'], ['siren', 'Was in the city when the sirens stopped.'], ['child', 'Lost a child in the evacuation and never found out where.'], ['cult', 'Got out of a doomsday church that saw this coming and welcomed it.'],
  ];
  const FEAR = { fire: 'fire', dark: 'the dark', hunger: 'empty shelves', loss: 'goodbyes', crowds: 'crowds', raid: 'strangers with guns', rain: 'the sound of rain', dogs: 'dogs', alone: 'being left alone', guilt: 'being trusted', flood: 'rising water', tunnel: 'tight spaces', bite: 'being touched without warning', ward: 'the smell of hospitals', road: 'the cold', siren: 'silence', child: 'crowds of children', cult: 'sermons' };
  const TEMPER = {
    optimist: ['The Optimist', 'Finds the good in a bad day, out loud. Every few days someone near them feels a little lighter.'],
    cynic: ['The Cynic', 'Expects the worst and is usually right. Bad news barely moves them, and neither does good news.'],
    joker: ['The Joker', 'Jokes about everything, which helps, until it doesn\'t. Bad timing after a death.'],
    hothead: ['The Hothead', 'Short fuse. Picks fights with whoever is in the room.'],
    caretaker: ['The Caretaker', 'Sits with the sick and the scared without being asked.'],
    loner: ['The Loner', 'Needs space the shelter does not have. A crowded shelter wears them down.'],
    coward: ['The Coward', 'Freezes when the threat is real. Hates themselves for it.'],
    zealot: ['The Zealot', 'Believes this is a test. Holds people together, and pushes some away.'],
    hoarder: ['The Hoarder', 'Hides a little food, just in case. Every shelter has one.'],
    peacemaker: ['The Peacemaker', 'Can\'t stand a feud. Quietly patches things up between people.'],
    schemer: ['The Schemer', 'Always working an angle. Wears away at whoever leads.'],
    survivor: ['The Hard Case', 'Has been through worse. Hunger and grief barely touch them.'],
  };
  E.TEMPER = TEMPER;
  const ageOf = p => (globalThis.GEN.age || {})[p.sprite] ?? 38;
  E.life = p => {
    if (p.life) return p.life;
    const age = Math.max(9, ageOf(p) + Math.floor(Math.random() * 7) - 3), band = age < 13 ? 'kid' : age < 19 ? 'teen' : age >= 68 ? 'old' : 'adult';
    const tr = Math.random() < .7 ? (() => { const g = globalThis.__trUsed = globalThis.__trUsed || []; let left = TRAUMA.filter(t => !g.includes(t[0])); if (!left.length) { g.length = 0; left = TRAUMA; } const t = pick(left); g.push(t[0]); return t; })() : null, ps = E.psy ? E.psy(p) : { a: 5, n: 5, e: 5, c: 5 };
    const lean = ps.a >= 7 ? ['caretaker', 'peacemaker', 'optimist'] : ps.a <= 3 ? ['hothead', 'schemer', 'cynic'] : ps.n >= 8 ? ['coward', 'loner', 'hoarder'] : ps.e >= 7 ? ['joker', 'optimist', 'zealot'] : ps.c >= 7 ? ['survivor', 'zealot', 'peacemaker'] : Object.keys(TEMPER);
    p.life = { age, from: pick(FROM), job: pick(JOBS[band]), hobby: pick(HOBBY), keep: pick(KEEP), trauma: tr ? tr[0] : null, tt: tr ? tr[1] : null, fear: tr ? FEAR[tr[0]] : pick(['heights', 'needles', 'deep water', 'spiders', 'silence', 'hospitals']), temper: Math.random() < .75 ? pick(lean) : pick(Object.keys(TEMPER)) };
    return p.life;
  };
  E.lifeText = p => { const L = E.life(p), t = TEMPER[L.temper]; return { head: `${t[0]}`, line: `${L.age} years old, from ${L.from}. Was ${L.job}. Loved ${L.hobby}. Carries ${L.keep}.`, scar: L.tt ? `${L.tt} Afraid of ${L.fear}.` : `Afraid of ${L.fear}.`, temp: t[1] }; };
  // traumas and temperaments in daily life
  const tEnd = E.endDay; E.endDay = S => {
    const d0 = S.day, r = tEnd(S); if (S.day === d0 || S.over) return r;
    const home = E.humans(S).filter(o => !o.away && !o.sealed), need = E.needs(S), dead = (S.memorial || []).filter(m => !m.dog && !m.left && m.day >= S.day - 1).length;
    const said = (p, t) => { S.sayLast = S.sayLast || {}; if (S.day - (S.sayLast[t] ?? -99) < 25) return; if (Math.random() < .5) { S.sayLast[t] = S.day; E.log(S, `${p.name}: "${t}"`); } }; // each line once per 25 days (critic fix round 4)
    home.forEach(p => {
      const L = E.life(p);
      // trauma triggers
      const hit = { fire: S.rooms.some(x => x.broken && x.type === 'generator') || (S.incidents || []).some(i => /fire/i.test(i.type)), dark: !!S.blackout, hunger: S.res.food < need.food * 3, loss: dead > 0, crowds: home.length > 18 && S.day % 3 === 0, raid: !!(S.threat && S.threat.known), rain: !!(D.WEATHER[S.weather] || {}).dr && Math.random() < .3, dogs: E.dogs && E.dogs(S).some(x => x.alive) && Math.random() < .1, alone: home.length <= 3, guilt: dead > 0 && Math.random() < .5 }[L.trauma];
      if (hit && L.temper !== 'survivor') { E.addStress(S, p, L.trauma === 'loss' ? 2 : 1); if (Math.random() < .25 && S.day - (p.trigSaid ?? -99) >= 8 && (p.trigSaid = S.day)) said(p, { fire: 'I can smell smoke. Tell me you can\'t smell smoke.', dark: 'Somebody talk. Just talk. I need to hear where everyone is.', hunger: 'I know what eleven days feels like. I\'m not doing it again.', loss: 'Not again. Not again.', crowds: 'Too many people. I need air. There is no air.', raid: 'If they get in, I\'m not going back. You understand me? I\'m not going back.', rain: 'Listen to it. You can hear it eating the roof.', dogs: 'Keep that dog away from me.', alone: 'Don\'t leave me on my own down here.', guilt: 'It should have been me. It\'s always somebody else.' }[L.trauma]); }
      // temperaments
      const roomies = home.filter(o => o !== p && o.room && o.room === p.room), anyone = roomies.length ? roomies : home.filter(o => o !== p), o = anyone[Math.floor(Math.random() * anyone.length)];
      switch (L.temper) {
        case 'optimist': if (o && S.day % 4 === 0) { o.stress = Math.max(0, o.stress - 1); if (Math.random() < .3) said(p, pick(['Another day above ground. Well, below it. You know what I mean.', 'We\'re still here. That\'s not nothing.', 'The beans came up. Did you see? The beans came up.'])); } break;
        case 'joker': if (o && S.day % 5 === 0) { if (dead) { E.addStress(S, o, 1); E.addRel(S, p, o, -4); } else { o.stress = Math.max(0, o.stress - 1); E.addRel(S, p, o, 2); if (Math.random() < .3) said(p, pick([`Where I grew up we called this weather "Tuesday".`, 'What do you call a zombie who tells jokes? Dead funny. No? Tough room.', `I was ${L.job}. Now I\'m a professional bucket emptier. Career growth.`])); } } break;
        case 'hothead': if (o && Math.random() < .08) { E.addRel(S, p, o, -6); E.addStress(S, o, 1); said(p, pick(['Say that again.', 'Get out of my face.', 'You want to do this? We can do this.'])); } break;
        case 'caretaker': { const sick = home.find(x => x.ill || x.hp < E.maxHp(x) / 2 || x.stress >= 7); if (sick && sick !== p) { sick.stress = Math.max(0, sick.stress - 1); E.addRel(S, p, sick, 2); } } break;
        case 'loner': if (home.length > 12 && S.day % 2 === 0) E.addStress(S, p, 1); break;
        case 'coward': if (S.threat && S.threat.known) { E.addStress(S, p, 1); if (Math.random() < .3) said(p, 'Maybe I should sit this one out. Somebody has to watch the... somebody has to watch.'); } break;
        case 'zealot': if (S.day % 3 === 0) { S.order = Math.min(100, (S.order ?? 55) + .5); if (o && E.psy && E.psy(o).o >= 7) E.addRel(S, p, o, -3); if (Math.random() < .2) said(p, 'This is a test. All of it. And we are passing it.'); } break;
        case 'hoarder': if (Math.random() < .04 && S.res.food > 2) { S.res.food -= 1; p.stash = (p.stash || 0) + 1; } break;
        case 'peacemaker': if (S.day % 3 === 0 && home.length > 2) { let worst = null, wv = 0; for (let i = 0; i < Math.min(8, home.length); i++) { const a = pick(home), b = pick(home); if (a === b || a === p || b === p) continue; const v = E.rel(S, a, b); if (v < wv) { wv = v; worst = [a, b]; } } if (worst) { E.addRel(S, worst[0], worst[1], 4); if (Math.random() < .3) E.log(S, `${p.name} sat ${worst[0].name} and ${worst[1].name} down and made them talk.`); } } break;
        case 'schemer': { const Ld = E.leader && E.leader(S); if (Ld && Ld !== p && S.day % 4 === 0) { S.order = Math.max(0, (S.order ?? 55) - .4); E.addRel(S, p, Ld, -2); } } break;
        case 'survivor': if (p.stress > 4 && S.day % 3 === 0) p.stress -= 1; break;
        case 'cynic': if (p.stress > 6 && S.day % 4 === 0) p.stress -= 1; break;
      }
    });
    return r;
  };
  // the hoarder's stash comes out when they die, or when someone finds it
  const k0 = E.kill; E.kill = (S, p, why) => { const st = p.stash || 0; const r = k0(S, p, why); if (st >= 3) { S.res.food += st; E.log(S, `Under ${p.name}'s bunk they found ${st} food, wrapped in plastic. Nobody said anything for a long time.`); p.stash = 0; } return r; };
})();

// ===== Game night: Tower of Trials (Buddy 2026-11-17). A board game someone carried down the ladder, a quiet nod to TOFU.
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const NIGHTS = [
    g => `${g.host} dug a battered box out of a backpack: Tower of Trials, the corners held together with tape. ${g.pl.join(', ')} climbed the tower by lamplight, floor by floor, rolling ten-sided dice. ${g.pl[0]} lost a hero on the third floor and demanded a rematch.`,
    g => `Game night. Tower of Trials again, with half the cards missing and the rest drawn back in pencil. ${g.pl[0]} rolled a ten on the very first roll and the whole shelter heard the cheer.`,
    g => `${g.host} ran Tower of Trials for ${g.pl.length} people. They reached the top floor for the first time and nobody knew what to do with themselves. ${g.pl[1] || g.pl[0]} said it was the first time in weeks they forgot where they were.`,
    g => `Somebody found the missing dice for Tower of Trials in the pocket of a coat on a run. That night ${g.pl.join(' and ')} played until the lamp ran dry. ${g.host} cheated, everyone knew, and nobody minded.`,
    g => `Tower of Trials night. ${g.pl[0]} made up a new rule halfway up the tower, then a second one, then a third. By the end it was a different game, and a better one.`,
  ];
  EV.towernight = {
    chance: 2, when: S => S.day > 6 && E.humans(S).filter(o => !o.away && !o.sealed).length >= 4 && !(E.deadSince && E.deadSince(S, 3).length) && S.day - (S.towerLast ?? -99) >= 12,
    view: (S, p) => {
      if (p.host == null) { const h = E.humans(S).filter(o => !o.away && !o.sealed && !o.damned).sort(() => Math.random() - .5); p.host = h[0].id; p.pl = h.slice(1, 4).map(o => o.id); p.v = Math.floor(Math.random() * NIGHTS.length); S.towerLast = S.day; }
      const host = S.people.find(o => o.id === p.host), pl = p.pl.map(id => S.people.find(o => o.id === id)).filter(Boolean).map(o => o.name);
      return { title: 'Game night: Tower of Trials', text: NIGHTS[p.v]({ host: host ? host.name : 'Someone', pl: pl.length ? pl : ['everyone'] }), art: {}, choices: ['Roll the dice'] };
    },
    pick: (S, p) => {
      const ppl = [p.host, ...(p.pl || [])].map(id => S.people.find(x => x.id === id)).filter(o => o && o.alive);
      ppl.forEach(o => { o.stress = Math.max(0, o.stress - 3); });
      for (let i = 0; i < ppl.length; i++) for (let j = i + 1; j < ppl.length; j++) if (E.addRel) E.addRel(S, ppl[i], ppl[j], 3);
    },
  };
})();

// ===== Critic fixes, round 4 (Buddy 2026-11-18, "fix it all")
// The raincoat girl gets her own road card (she never comes to the door), run reports merge, quiet runs go to the log,
// raids warn you and give you a choice, rot is reported weekly, body cards vary, cards stop after the last person dies,
// Tower of Trials is a real roll, and Q.U.E.S.T. counts the real days and gets a scene between Day 160 and Day 230.
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.humans(S).filter(o => !o.away && !o.sealed);
  const byId = (S, id) => S.people.find(o => o.id === id);
  const fresh = (S, key, arr) => { S.fr4 = S.fr4 || {}; let u = S.fr4[key] = S.fr4[key] || []; let f = arr.map((x, i) => i).filter(i => !u.includes(i)); if (!f.length) { u = S.fr4[key] = []; f = arr.map((x, i) => i); } const i = pick(f); u.push(i); return arr[i]; };
  const him = p => (p.he === 'he' ? 'him' : 'her'), his = p => (p.he === 'he' ? 'his' : 'her');
  const names = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');
  const skN = s => (D.SKILL_NAME && D.SKILL_NAME[s]) || s[0].toUpperCase() + s.slice(1);
  const diceTxt = (sk, r) => `${skN(sk)}: ${r.dice.length} dice vs DR ${r.dr}, rolled ${r.dice.join(' ')}. ${r.succ} success${r.succ === 1 ? '' : 'es'}${r.crit ? ', and a Cosmic Crit' : ''}.`;

  // ---------- loot lines: no "X or Y" table leftovers, no "a arrow", no encounters listed as loot
  const tf0 = E.tidyFind;
  E.tidyFind = t => {
    t = String(t).replace(/\b(\w+) or \w+\b/g, '$1').replace(/^(?:\d+\s*)?x \d+ gal(?:lons)? of /i, '').replace(/^([^:]{3,40}):\s*\d+\s*,\s*/, '$1 and ').replace(/\bchem\b/gi, 'chemicals');
    return tf0(t).replace(/\b([Aa]) ([aeiou])/g, '$1n $2').replace(/\s*\([^)]*$/, '').replace(/\s{2,}/g, ' ');
  };
  const NOTLOOT = /went feral|\bpack\b|horde|ambush|infected|^dead\b|^x\b|backed out|survivors had|still inside|^some\b|and armed/i;
  const rp0 = E.runProse;
  E.runProse = (S, r) => { (r.finds || []).forEach(f => { if (!f.gear && !f.res && NOTLOOT.test(String(f.t).trim())) f.none = 1; }); return rp0(S, r); };

  // ---------- the girl in the yellow raincoat, on the road only (Buddy 2026-11-18: she never comes to the door)
  const OPEN = [
    v => `The rain had been coming down for an hour when somebody at the back said "Is that a kid?" A little girl in a yellow raincoat stood in the road behind them, hood up, perfectly still. Her coat was dry. Then she was running at them, low and fast.`,
    v => `They heard her before they saw her: small bare feet slapping the wet road, too fast, far too fast. A yellow raincoat came out of the dark straight at ${v.name}.`,
    v => `A child was crying in the ditch. ${v.name} went to look. Under the hood of the yellow raincoat there was a smile that went too far back.`,
    v => `She was sitting on the roof of a dead car, swinging her legs and humming. She waved. Then she jumped, and she jumped much too far.`,
    v => `The thing they had been hearing in the trees all afternoon was not a dog. It was a little girl in a yellow raincoat, on all fours, keeping pace.`,
    v => `Halfway home the rain stopped, which it never does. In the quiet a small voice said ${v.name}'s name, very politely, right behind them.`,
    v => `Somebody had chalked a hopscotch on the road. At the end of it stood a girl in a yellow raincoat, waiting for her turn. She looked at ${v.name} and said "You're it."`,
  ];
  const TAKE = [
    (v, w) => `She went for ${v.name}, the slowest of them, and took ${him(v)} down into the ditch so fast nobody saw her move. There was one scream. In the ditch there were only small footprints, and one of ${v.name}'s boots.`,
    (v, w) => `She came over ${w.name}'s shoulder as if ${w.name} were not there and took ${v.name} by the collar. They chased her for a mile. They found ${v.name}'s jacket on a fence, folded.`,
    (v, w) => `${v.name} went down under her. By the time anyone fired she was dragging ${him(v)} off the road backwards, impossibly strong for something that small. Then the rain closed over both of them.`,
    (v, w) => `Nobody saw her take ${v.name}. One second ${v.name} was at the back of the line. The next, the line was shorter, and a little voice in the trees was humming.`,
    (v, w) => `She took ${v.name} gently, almost, the way you lead a child by the hand. ${v.name} did not fight. That is the part nobody can talk about.`,
  ];
  const SIGHT = ['Far back on the road, a small figure in a yellow coat. When they looked again it was gone.', 'Somebody swore they saw a child in a yellow raincoat watching them from a bus shelter. Nobody else saw it.', 'Small bare footprints in the mud beside their own, all the way home. They stopped at the last corner.', 'A yellow raincoat hung on a fence, dry in the black rain. Nobody touched it. On the way back it was gone.'];
  const TALK = ['"She knew my name," somebody says at dinner, to nobody in particular.', 'Somebody painted over every yellow thing in the shelter.', '"If you see a kid alone out there, you keep walking. You hear me? You keep walking."', 'Nobody wants the back of the line on a run any more. They draw for it.', 'Somebody heard humming in the vents last night. Tonight everybody heard it.', 'A new rule nobody voted on: you don\'t say her name. Nobody knows her name, and you still don\'t say it.'];
  const talk = S => { S.girlTalk = S.day; };
  E.girlRoad = (S, team, site, rep) => {
    if ((S.girlN || 0) >= 4) return;
    const seen = S.girlSeen || 0;
    if (seen < 2) { if (S.day - (S.girlSeenDay ?? -99) >= 10 && Math.random() < .06) { S.girlSeen = seen + 1; S.girlSeenDay = S.day; rep.notes.push(fresh(S, 'gsight', SIGHT)); } return; }
    if (S.day - (S.girlLast ?? -99) < 30 || S.day - (S.girlSeenDay ?? -99) < 3 || Math.random() >= .035) return;
    S.girlLast = S.day; S.girlN = (S.girlN || 0) + 1;
    const v = team.slice().sort((a, b) => a.hp - b.hp)[0];
    if (team.length === 1) {
      E.kill(S, v, 'Taken on the road by the girl in the yellow raincoat'); talk(S);
      E.say(S, `Nobody came back from ${site.name}`, `${fresh(S, 'gopen', OPEN)(v)}\n\n${v.name} was alone. Nobody saw the rest. Two days later ${his(v)} pack turned up on the hatch, zipped shut, dry.`);
      return 'gone';
    }
    rep.notes.push('On the way home something followed them out of the rain.');
    S.queue.push({ k: 'girlroad', p: { ids: team.map(p => p.id), v: v.id, place: site.name } });
  };
  EV.girlroad = {
    view: (S, p) => {
      const team = p.ids.map(id => byId(S, id)).filter(o => o && o.alive), v = byId(S, p.v) || team[0];
      if (!team.length || !v) return { title: 'The yellow raincoat', text: 'Something followed them home. Nobody will say what.', art: {}, choices: ['Understood'] };
      if (p.t == null) p.t = fresh(S, 'gopen', OPEN)(v);
      const best = sk => team.slice().sort((a, b) => E.pool(b, sk) - E.pool(a, sk))[0], slow = team.slice().sort((a, b) => E.pool(a, 'athletics') - E.pool(b, 'athletics'))[0];
      const sh = best('ranged'), ml = best('melee'), tk = best('insight');
      // critic round 5: she is meant to be terrifying. Pools are capped at 5, and fighting or talking needs 2 successes
      const all = [['shoot', sh.id, 'ranged', 8, 0, 1], ['line', ml.id, 'melee', 8, Math.min(2, team.length - 1), 2], ['run', slow.id, 'athletics', 7, 0, 1], ['call', tk.id, 'insight', 9, 0, 2]];
      const nd = o => Math.min(5, Math.max(1, E.pool(byId(S, o[1]), o[2]) + o[4]));
      p.opt = all.filter(o => nd(o) >= 2); if (p.opt.length < 2) p.opt = all.slice().sort((a, b) => nd(b) - nd(a)).slice(0, 2);
      const need = o => (o[5] > 1 ? ', needs 2 successes' : '');
      const lab = { shoot: (x, o) => `Shoot her (${x.name}, Ranged ${nd(o)} dice vs DR 8${need(o)})`, line: (x, o) => `Stand together and fight (${x.name} leads, Melee ${nd(o)} dice vs DR 8${need(o)})`, run: (x, o) => `Run for it (${x.name} is slowest, Athletics ${nd(o)} dice vs DR 7${need(o)})`, call: (x, o) => `Talk to her like a child (${x.name}, Insight ${nd(o)} dice vs DR 9${need(o)})` };
      return { title: 'The yellow raincoat', text: `On the road home from ${p.place}.\n\n${p.t}\n\nThere is no time to think.`, art: {}, choices: p.opt.map(o => lab[o[0]](byId(S, o[1]), o)) };
    },
    pick: (S, p, i) => {
      if (!p.opt) EV.girlroad.view(S, p);
      const team = p.ids.map(id => byId(S, id)).filter(o => o && o.alive); if (!team.length || !p.opt) return;
      const o = p.opt[i] || p.opt[0], who = byId(S, o[1]) || team[0], r = E.roll(Math.min(5, Math.max(1, E.pool(who, o[2]) + o[4])), o[3]), dice = diceTxt(o[2], r);
      const victim = o[0] === 'run' ? who : (team.find(x => x.id === p.v) || team[0]);
      team.forEach(x => E.addStress(S, x, 2)); talk(S);
      if (r.succ >= (o[5] || 1) || r.crit) {
        const ok = { shoot: `The shot spins her round. She looks at ${who.name}, hurt and surprised, the way a real child would, and then she is gone into the trees on all fours.`, line: `She hits the line like a dog hits a fence and bounces off a wall of crowbars and boots. ${victim.name} has a bite on the forearm, black at the edges. Then she is gone.`, run: 'They run until their lungs give out. When they look back she is standing exactly where she was, waving.', call: `${who.name} kneels in the road and says "Hey. Hey, sweetheart. Where's your mom?" She stops. She tilts her head. For a long moment she looks like she is trying to remember something. Then she walks away into the rain and does not look back.` }[o[0]];
        if (o[0] === 'line') { victim.hp = Math.max(1, victim.hp - 4); E.expose && E.expose(S, victim, 1, 6, 'the girl'); }
        return E.say(S, 'She is gone. For now.', `${dice}\n\n${ok}`);
      }
      if (Math.random() < .75 || (r.succ === 0 && Math.random() < .5)) { E.kill(S, victim, 'Taken on the road by the girl in the yellow raincoat'); return E.say(S, `${victim.name} is gone`, `${dice}\n\n${fresh(S, 'gtake', TAKE)(victim, team.find(x => x !== victim) || who)}`); }
      victim.hp = Math.max(1, victim.hp - 6); E.expose && E.expose(S, victim, 1, 6, 'the girl');
      E.say(S, 'Bitten', `${dice}\n\nShe got her teeth into ${victim.name}, hard, before the others dragged her off. The bite is black at the edges. ${victim.name} will live, for now.`);
    },
  };

  // ---------- the body card: varied, and Butcher only when food is short
  const BOPEN = [
    x => `${x.name} ${x.last} is lying in the corridor under a tarp.`,
    x => `They carried ${x.name} up from the lower level and laid ${him(x)} by the ladder.`,
    x => `${x.name}'s boots stick out from under a blanket in the corridor. Somebody tied the laces.`,
    x => `${x.name} is on the workbench, the only flat place long enough. Nobody can work there until this is done.`,
    x => `Someone closed ${x.name}'s eyes and put a coin on each. Nobody knows who.`,
    x => `${x.name} is wrapped in a sleeping bag by the hatch, zipped all the way up.`,
    x => `${x.name} is lying where it happened. Nobody wanted to be the first to move ${him(x)}.`,
    x => `${x.name} is under ${his(x)} own coat in the corridor. The coat is too short. Somebody put a second one over the feet.`,
  ];
  const FULL = ['The stores are full. This is only about what is right.', 'Nobody is hungry. Nobody needs to say the other thing.', 'There is food. That makes it simpler, and no easier.', 'The shelves are full enough that nobody even looks at them.'];
  const bv0 = EV.body.view;
  EV.body.view = (S, p, e) => {
    const v = bv0(S, p, e || E), dead = p.ids.map(id => byId(S, id)).filter(Boolean), need = E.needs(S).food, days = need ? Math.floor(S.res.food / need) : 99;
    if (dead.length === 1) { if (p.bo == null) p.bo = fresh(S, 'bodyo', BOPEN.map((f, i) => i)); v.text = v.text.replace(`${dead[0].name} ${dead[0].last} is lying in the corridor under a tarp.`, BOPEN[p.bo](dead[0])); }
    if (days >= 10 && !p.law) { if (p.bf == null) p.bf = fresh(S, 'bodyf', FULL.map((f, i) => i)); v.text = v.text.replace('There is still food on the shelves. For now.', FULL[p.bf]); v.choices = v.choices.slice(0, 2); }
    return v;
  };
  const bp0 = EV.body.pick;
  EV.body.pick = (S, p, i, e) => {
    const need = E.needs(S).food, days = need ? Math.floor(S.res.food / need) : 99;
    if (!p.law && days >= 10 && i < 2 && !p.auto) { const w = S.bodyWay; S.bodyWay = w && w.i === i ? { i, n: w.n + 1 } : { i, n: 1 }; }
    return bp0(S, p, i, e || E);
  };

  // ---------- what the next card is: drop cards nobody is left to see, handle bodies the way you always do, merge run reports
  const solo = ['body', 'refugees', 'gatecomer', 'signal', 'mercenary', 'found_survivors', 'towernight', 'goodnight', 'birthday', 'weekly', 'losses', 'threat', 'rotnote'];
  const FLAV = /dead traveler|abandoned car|roadside building|crashed vehicle|note on the wall|search went badly|Lucky find/;
  const quiet = r => !(r.dead && r.dead.length) && !(r.fights || []).some(f => !f.won || (f.hurt && f.hurt.length) || (f.dead && f.dead.length)) && !(r.notes || []).some(t => /raincoat|followed them|Lucky find/.test(t)) && !r.people; // only deaths, fights, finds of people and the girl get a card
  const gotTxt = g => Object.entries(g || {}).filter(([, v]) => v).map(([k, v]) => `+${Math.round(v)} ${(D.RES_NAME[k] || k).toLowerCase()}`).join(', ');
  // runs after each night and each decision, so E.current never finds an empty queue
  const tidy = S => {
    for (let g = 0; g < 80 && S.queue.length; g++) {
      const q = S.queue[0], n = home(S).length;
      if ((n < 2 && solo.includes(q.k)) || (n < 3 && (/^(crime_|g_)/.test(q.k) || ['lawprompt', 'strike', 'cult', 'coup', 'unrest', 'theft', 'quarrel', 'wedding', 'gamble', 'still', 'escape', 'kitchenrevolt', 'hungerstrike', 'confession', 'deserter', 'towernight', 'goodnight', 'birthday', 'faction', 'appoint', 'succession'].includes(q.k)))) { S.queue.shift(); continue; }
      if (q.k === 'body' && !q.p.law && S.bodyWay && S.bodyWay.n >= 3) {
        const need = E.needs(S).food, days = need ? Math.floor(S.res.food / need) : 99;
        if (days >= 10) { S.queue.shift(); q.p.auto = 1; const nm = names(q.p.ids.map(id => byId(S, id)).filter(Boolean).map(x => x.name)); EV.body.pick(S, q.p, S.bodyWay.i, E); E.log(S, `${nm} ${S.bodyWay.i === 0 ? 'went under the floor' : 'went into the fire'}, the way it is done here now.`); continue; }
      }
      if (q.k === 'weekly' && q.p.r >= 4 && q.p.r <= 8) { const v = EV.weekly.view(S, q.p); S.queue.shift(); E.log(S, `${v.title}. ${v.text}`); continue; }
      if (q.k === 'runreport' && !q.p.merged) {
        const all = S.queue.filter(z => z.k === 'runreport' && !z.p.merged), loud = all.filter(z => !quiet(z.p));
        all.filter(z => quiet(z.p)).forEach(z => { const r = z.p, t = gotTxt(r.got); E.log(S, `${names(r.team)} came back from ${E.placeName ? E.placeName(r.place) : r.place}${t ? `: ${t}` : ' with nothing worth the walk'}${r.gear && r.gear.length ? `, and ${[...new Set(r.gear)].slice(0, 2).join(', ')}` : ''}.`, 'good'); S.queue.splice(S.queue.indexOf(z), 1); });
        if (loud.length) {
          const head = loud[0].p; head.merged = 1;
          loud.slice(1).forEach(z => { const x = z.p; head.story = (head.story || E.runProse(S, head)) + '\n\n' + (x.story || E.runProse(S, x)); Object.entries(x.got || {}).forEach(([k, v]) => { head.got[k] = (head.got[k] || 0) + v; }); head.gear = head.gear.concat(x.gear || []); head.fights = head.fights.concat(x.fights || []); head.dead = head.dead.concat(x.dead || []); head.left = (head.left || []).concat(x.left || []); head.places = (head.places || [head.place]).concat(x.place); S.queue.splice(S.queue.indexOf(z), 1); });
          const at = S.queue.indexOf(loud[0]); if (at > 0) { S.queue.splice(at, 1); S.queue.unshift(loud[0]); }
        }
        continue;
      }
      break;
    }
  };
  const rr0 = EV.runreport.view;
  EV.runreport.view = (S, r) => { const v = rr0(S, r); if (r.places && r.places.length > 1) v.title = `Runs today: ${names(r.places.map(x => (E.placeName ? E.placeName(x) : x)))}`; return v; };

  // ---------- raids: a warned raid gives you a choice, and never two nights running
  EV.threat = {
    view: (S, p) => {
      const t = S.threat; if (!t) return { title: 'Quiet', text: 'Whatever was out there moved on.', art: {}, choices: ['Good'] };
      const human = t.groups.includes('human'), fee = Math.ceil(S.res.food * .15) + 8;
      p.fee = fee; p.human = human;
      return { title: human ? 'Armed people on the road' : t.groups.includes('machine') ? 'Machines moving this way' : 'Something is gathering outside', text: `${E.threatText(t)}\n\nYou have the day to get ready.${S.res.rounds < 10 ? ' The rounds box is nearly empty.' : ''}`, art: {}, choices: ['Double the watch tonight. Everyone sleeps in their boots', human ? `${S.res.food < fee || S.res.rounds < 10 ? '~' : ''}Leave a payment on the hatch (${fee} food, 10 rounds)` : 'Lights out, total silence, and hope it passes', 'Let them come'] };
    },
    pick: (S, p, i) => {
      if (!S.threat) return;
      if (i === 0) { S.reinfOn = 1; home(S).forEach(o => E.addStress(S, o, 1)); return E.log(S, 'Everyone sleeps in their boots tonight. The watch is doubled.', ''); }
      if (i === 1 && p.human) { if (S.res.food < p.fee || S.res.rounds < 10) return E.log(S, 'There is not enough to pay them. They are coming anyway.', 'bad'); S.res.food -= p.fee; S.res.rounds -= 10; if (Math.random() < .6) { S.threat = null; return E.say(S, 'The payment', pick([`In the morning the food and rounds were gone from the hatch, and somebody had scratched a mark into the steel: a circle with a line through it. Paid. ${Math.random() < .5 ? 'It means they know you pay.' : 'It means they will be back.'}`, 'The bag was gone before midnight. Nobody came. In the morning there was a single round left on the hatch, standing on its end, like change.', 'They took it without a word. Headlights went back up the road, and the watch let out a breath it had held for an hour.', 'Gone by dawn. Somebody had wiped their boots on the hatch on the way out, slowly, so you would know they could have come in.'])); } return E.say(S, 'The payment', pick(['They took the payment. They came anyway.', 'The bag was gone by midnight. So was any hope it would be enough. They came at two.', 'They took it, counted it on the hatch where you could hear, and laughed. Then they came in for the rest.', 'Paid, and it bought nothing. They came anyway, and they were angrier about the short weight.'])); }
      if (i === 1) { home(S).forEach(o => E.addStress(S, o, 1)); if (Math.random() < .45) { S.threat = null; return E.say(S, 'Silence', 'Forty people holding their breath in the dark for six hours. Something walked over the hatch twice, slowly, and then it was gone.'); } return E.log(S, 'They went dark and silent. It did not help. Something heard the heartbeat.', 'bad'); }
    },
  };
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, S0 && S0.reinfOn ? Math.max(2, Math.round(budget * .88)) : budget, maxN);
  let S0 = null;

  // ---------- Rot, once a week, with a way to fix it
  EV.rotnote = {
    view: (S, p) => {
      const slot = S.slots.find(s => E.reachable(S, s.row, s.col) && !E.roomAt(S, s.row, s.col)), cost = D.ROOMS.cold.build, can = slot && S.res.scrap >= cost && !S.rooms.some(r => r.type === 'cold');
      p.can = !!can;
      return { title: 'The storeroom is rotting', text: `${p.lost} food went up the ladder in buckets this week. Anything past ${p.keep} food spoils fast without a Cold Room.${can ? '' : S.rooms.some(r => r.type === 'cold') ? '' : slot ? ` A Cold Room costs ${cost} scrap.` : ' There is no free room to build one in.'}`, art: {}, choices: can ? [`Build a Cold Room (${cost} scrap)`, 'Not now'] : ['Understood'] };
    },
    pick: (S, p, i) => { if (!p.can || i !== 0) return; const slot = S.slots.find(s => E.reachable(S, s.row, s.col) && !E.roomAt(S, s.row, s.col)); if (slot && E.build(S, 'cold', slot)) E.log(S, 'Built a Cold Room. The food will keep now.', 'good'); },
  };

  // ---------- Q.U.E.S.T.: the real countdown, and one scene between Day 160 and Day 230
  if (EV.q_hour) { const qh = EV.q_hour.view; EV.q_hour.view = (S, p) => { const o = qh(S, p), n = Math.max(1, E.STRIKE_DAY - S.day), w = `${n} days`; o.title = o.title.replace('Twenty days', w[0].toUpperCase() + w.slice(1)); o.text = o.text.replace(/Twenty days/g, w[0].toUpperCase() + w.slice(1)); return o; }; }
  EV.q_mid = {
    view: S => {
      const ppl = home(S).filter(o => !o.damned), n = Math.max(1, E.STRIKE_DAY - S.day);
      return { title: 'The names', text: `The radio, at three in the morning. "${n} days. I want to ask you for something, and it is not food or people."\n\n"Read me your names. All of them, the living and the ones on the Wall. Somebody should have a list that survives this, and I am very hard to kill."\n\nThere are ${ppl.length} of you and ${(S.memorial || []).filter(m => !m.dog).length} names on the Wall.`, art: { q: 1 }, choices: ['Read her every name', 'Give her nothing. She has enough'] };
    },
    pick: (S, p, i) => {
      const a = S.qarc || (S.qarc = { st: 0, trust: 0, mercy: 0 });
      if (i === 0) { a.trust += 1; home(S).forEach(o => { o.stress = Math.max(0, o.stress - 1); }); return E.say(S, 'Read into the radio', 'It took two hours. People came and went from the radio room, and everybody said their own name when it was their turn. When the Wall was read, nobody said anything for a while. Then she said "Thank you. I have them," and went quiet for a week.', { q: 1 }); }
      a.trust -= 1; E.say(S, 'Static', '"I understand," she said. "I would not trust me either." The radio stayed off for a week. Nobody admitted to missing her.', { q: 1 });
    },
  };

  // ---------- the weekly card knows what kind of week it was
  const wk0 = EV.weekly.view;
  EV.weekly.view = (S, p) => {
    const v = wk0(S, p), need = E.needs(S), dead = (E.deadSince ? E.deadSince(S, 7) : []).length;
    if (p.r >= 4 && p.r <= 9 && (S.res.fuel <= 0 || S.res.food < need.food * 2 || S.res.water < need.water * 2 || dead >= 2)) {
      if (p.hw == null) p.hw = Math.floor(Math.random() * 4);
      v.title = 'A hard week';
      v.text = S.res.fuel <= 0 ? ['The generator is dry. A week of cold dinners in the dark.', 'No fuel. People talk in whispers, as if the dark can hear.', 'The lamps are out. Somebody counts the days on the wall by touch.', 'Dark, cold, and quiet. Nobody wants to be the one to say how long.'][p.hw] : dead >= 2 ? [`${dead} names on the Wall this week. Nobody remembers anything else about it.`, 'A week of funerals. The chores got done anyway, somehow.', 'Everyone is counting, and nobody says what.', 'The bunks are emptier. Nobody moves into them yet.'][p.hw] : ['Half rations, then quarter rations. Everyone is short with everyone.', 'The stores are almost bare. Somebody licked a can lid and nobody laughed.', 'Every meal is a meeting about the next one.', 'Hunger makes the shelter loud, then very quiet.'][p.hw];
      if (p.r === 9) p.r = 5;
    }
    return v;
  };

  // ---------- Tower of Trials is a real roll now, and the shelter remembers its best floor
  const TOW = [
    g => `${g.host} dug the battered box out from under a bunk: Tower of Trials, the corners held together with tape. ${names(g.pl)} sat down to climb by lamplight.`,
    g => `Game night. Tower of Trials again, half the cards missing and the rest redrawn in pencil. ${names(g.pl)} pulled up crates.`,
    g => `${g.host} ran Tower of Trials for ${g.pl.length} people tonight, doing all the monster voices.`,
    g => `Somebody found the missing ten-sided dice in a coat pocket from a run. ${names(g.pl)} wanted to use them right away.`,
    g => `Tower of Trials night. ${g.pl[0]} wrote new rules on the back of a ration label before anyone could stop them.`,
    g => `The board came out after dinner. ${g.host} insisted on being the Tower, which means being the bad guy, which means enjoying it too much.`,
    g => `${g.pl[0]} had never played. Everyone else pretended to explain the rules and actually argued about them for twenty minutes.`,
    g => `Rain on the hatch, lamp turned low, and the clatter of dice. ${names(g.pl)} started the climb.`,
    g => `${g.host} built a little tower out of ration cans for the board. It fell over twice. It counted as a trap the second time.`,
    g => `Tower of Trials, with a candle stub as the timer. When it went out, the round was over, no arguments.`,
    g => `Somebody bet their dessert on the climb. ${g.host} raised them a pair of dry socks.`,
    g => `${names(g.pl)} played Tower of Trials on the floor of the Bunks so the kids could watch, if there were any kids. There weren't. They played anyway.`,
  ];
  EV.towernight.view = (S, p) => {
    if (p.host == null) { const h = home(S).filter(o => !o.damned).sort(() => Math.random() - .5); p.host = h[0].id; p.pl = h.slice(1, 4).map(o => o.id); p.v = fresh(S, 'tow', TOW.map((f, i) => i)); S.towerLast = S.day; }
    const host = byId(S, p.host), pl = p.pl.map(id => byId(S, id)).filter(o => o && o.alive).map(o => o.name);
    const g = { host: host ? host.name : 'Someone', pl: pl.length ? pl : ['everyone'] }, n = 2 + pl.length;
    const best = S.towerBest || 0;
    return { title: 'Game night: Tower of Trials', text: `${TOW[p.v](g)}\n\n${best ? `The shelter's best climb is floor ${best} of 10.` : 'Nobody here has ever reached the top.'}`, art: {}, choices: [`Go for the top (${n} dice vs DR 8)`, `Play it safe (${n} dice vs DR 5)`] };
  };
  EV.towernight.pick = (S, p, i) => {
    const ppl = [p.host, ...(p.pl || [])].map(id => byId(S, id)).filter(o => o && o.alive);
    const r = E.roll(2 + Math.max(0, ppl.length - 1), i === 0 ? 8 : 5), floor = Math.min(10, i === 0 ? r.succ * 3 + (r.crit ? 4 : 0) : 1 + r.succ), best = S.towerBest || 0;
    let t = `${r.dice.length} dice vs DR ${r.dr}, rolled ${r.dice.join(' ')}. They reached floor ${floor} of 10.`;
    if (floor >= 10 && best < 10) t += ' The top of the Tower, for the first time in this shelter. People who were asleep woke up to the cheering and did not mind.';
    else if (floor >= 10) t += ' The top again. It never gets old.';
    else if (floor > best) t += ` A new shelter record. Somebody scratched "${floor}" into the wall by the board.`;
    else if (floor === 0) t += ` The Tower wins on the first floor. ${ppl[0] ? ppl[0].name : 'Somebody'} flipped the board, then apologised, then laughed.`;
    else t += ' Not the best climb. Nobody cared.';
    S.towerBest = Math.max(best, floor);
    const ease = floor >= 10 ? 4 : floor > best ? 3 : floor === 0 ? 1 : 2;
    ppl.forEach(o => { o.stress = Math.max(0, o.stress - ease); });
    for (let a = 0; a < ppl.length; a++) for (let b = a + 1; b < ppl.length; b++) if (E.addRel) E.addRel(S, ppl[a], ppl[b], floor === 0 ? 1 : 3);
    E.say(S, 'Tower of Trials', t);
  };

  // ---------- each day: rot report, talk about the girl, raid warnings, nobody left
  const GT = TALK;
  const ed0 = E.endDay;
  E.endDay = S => {
    S0 = S;
    const d0 = S.day, r = ed0(S);
    S.reinfOn = 0;
    if (!E.humans(S).length) { S.over = true; S.queue = S.queue.filter(q => q.k === 'q_end'); return r; }
    if (S.day === d0) return r;
    if (S.queue.some(q => q.k === 'raid') || S.raidNow) S.raidDay = S.day;
    if (S.threat && S.day - (S.raidDay ?? -99) <= 1) { const tt = E.threatText(S.threat); for (let k = S.log.length - 1; k >= Math.max(0, S.log.length - 12); k--) if (S.log[k] && S.log[k].t === tt) { S.log.splice(k, 1); break; } S.threat = null; }
    if (S.threat && S.threat.known && !S.queue.some(q => q.k === 'threat') && S.day - (S.threatCard ?? -99) >= 8) { S.threatCard = S.day; S.queue.push({ k: 'threat', p: {} }); }
    if (S.day % 7 === 0 && S.rotWeek > 0) {
      const cold = S.rooms.some(x => x.type === 'cold');
      if (!cold && S.rotWeek >= 8 && S.day - (S.rotCard ?? -99) >= 14) { S.rotCard = S.day; S.queue.push({ k: 'rotnote', p: { lost: S.rotWeek, keep: S.rotKeep || 0 } }); }
      else E.log(S, `Rot took ${S.rotWeek} food from the back of the storeroom this week. Food past ${S.rotKeep || 0} spoils${cold ? ' even in the Cold Room' : ' without a Cold Room'}.`, 'bad');
      S.rotWeek = 0;
    }
    tidy(S);
    if (S.girlTalk != null && S.day - S.girlTalk <= 10 && S.day > S.girlTalk && Math.random() < .3) E.log(S, fresh(S, 'gtalk', GT));
    const a = S.qarc;
    if (a && a.st >= 4 && !S.qMid && S.day >= 190 && S.day <= 228 && home(S).length >= 2) { S.qMid = S.day; S.queue.push({ k: 'q_mid', p: {} }); }
    return r;
  };
  const dc0 = E.decide;
  E.decide = (S, i) => { S0 = S; const r = dc0(S, i); if (!E.humans(S).length) { S.over = true; S.queue = S.queue.filter(q => q.k === 'q_end'); } else tidy(S); return r; };
})();

// ===== Balance round 4: the danger comes in the middle of the year (Days 30 to 140), not only at the end
(() => {
  const E = globalThis.ShelterEngine, d0 = E.dif;
  E.dif = S => { const d = d0(S); if (!S || !S.day || S.day < 30) return d; if (S.day > 200) return Object.assign({}, d, { raidB: d.raidB * (1 + (E.lure ? E.lure(S) : 0) * .25) }); if (S.day > 140) return d; return Object.assign({}, d, { raid: d.raid * 1.08, raidB: d.raidB * 1.04 }); }; // after Day 200 a full stockpile draws bigger raids
})();

// ===== Crime in the shelter: one thief and one murderer per run (Buddy 2026-11-17 and 2026-11-19).
// Both are picked from your real residents each run. Clues come in over weeks; checks are TOFU dice, shown on the cards.
// Accuse the wrong person and it costs you. Invented for this game, for DB's review.
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)], shuf = a => a.slice().sort(() => Math.random() - .5);
  const byId = (S, id) => S.people.find(o => o.id === id);
  const live = (S, id) => { const p = byId(S, id); return p && p.alive && !p.left ? p : null; };
  const home = S => E.humans(S).filter(o => !o.away && !o.sealed);
  const pr = (p, a, b) => (p.he === 'he' ? a : b), He = p => pr(p, 'He', 'She'), he = p => pr(p, 'he', 'she'), him = p => pr(p, 'him', 'her'), his = p => pr(p, 'his', 'her');
  const names = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || 'nobody');
  const skN = s => (D.SKILL_NAME && D.SKILL_NAME[s]) || s[0].toUpperCase() + s.slice(1);
  const best = (S, sk, not) => home(S).filter(o => !o.damned && !(not || []).includes(o.id)).sort((a, b) => E.pool(b, sk) - E.pool(a, sk))[0];
  const check = (p, sk, dr) => { const r = E.roll(Math.max(1, E.pool(p, sk)), dr); r.txt = `${p.name}, ${skN(sk)}: ${r.dice.length} dice vs DR ${dr}, rolled ${r.dice.join(' ')}. ${r.succ ? `${r.succ} success${r.succ > 1 ? 'es' : ''}` : 'No successes'}.`; return r; };
  const temper = p => (E.life ? E.life(p).temper : '');
  const order = (S, v) => { S.order = Math.max(0, Math.min(100, (S.order ?? 55) + (v < 0 ? v / 2 : v))); };
  const sus = (S, c) => c.sus.filter(id => live(S, id));
  const susTxt = (S, c) => `Suspects: ${names(sus(S, c).map(id => byId(S, id).name))}.`;
  const cut = (S, c) => { const inn = sus(S, c).filter(id => id !== c.id); if (!inn.length) return null; const x = pick(inn); c.sus = c.sus.filter(id => id !== x); return byId(S, x); };
  const accuseChoices = (S, c) => sus(S, c).map(id => `Accuse ${byId(S, id).name}`);

  // ---------------- the thief
  const T_MOTIVE = [
    x => `It comes out in pieces. ${x.name} has been feeding someone outside, through the vent grate at night: a sister, ${he(x)} says, who would not pass the hatch interview. Nobody has seen the sister. The food is always gone by morning.`,
    x => `${x.name} had a bag packed under the bunk: food, water tablets, a map with the coast circled. "When it falls apart down here," ${he(x)} says, "I'm not going to be the one who stayed."`,
    x => `${x.name} wasn't eating it. ${He(x)} was trading it, one can at a time, to the Damned in Quarantine, for stories about the people they used to be.`,
    x => `${x.name} cries before anyone asks a question. ${He(x)} went eleven days without food before the shelter, and ${he(x)} says some nights the fear is louder than everything else.`,
    x => `${x.name} shrugs. "Everybody takes. I'm just the one who got caught." Nobody can tell if ${he(x)} believes it.`,
  ];
  const thiefStart = S => {
    const pool = home(S).filter(o => !o.damned && o !== (E.leader && E.leader(S)));
    if (pool.length < 5) return;
    const w = pool.flatMap(o => Array(['hoarder', 'schemer', 'cynic'].includes(temper(o)) ? 4 : 1).fill(o)), x = pick(w);
    S.thiefArc = { id: x.id, sus: shuf([x.id, ...shuf(pool.filter(o => o !== x)).slice(0, 3).map(o => o.id)]), start: S.day, taken: 0, clue: 0, next: S.day + 3, kinds: shuf(['prints', 'wrapper', 'witness']) };
  };
  const thiefDay = S => {
    if (!S.thiefDay) S.thiefDay = 12 + Math.floor(Math.random() * 25);
    if (!S.thiefArc && !S.thiefDone && S.day >= S.thiefDay) thiefStart(S);
    const c = S.thiefArc; if (!c || c.done) return;
    const x = live(S, c.id); if (!x) { c.done = 1; S.thiefDone = 1; if (c.clue) E.log(S, 'The stores stopped coming up short. Whoever it was, it stopped.'); return; }
    if (!x.away && S.res.food > 3 && S.day % 2 === 0) { S.res.food -= 1; c.taken += 1; }
    if (S.day === c.start + 3) E.log(S, 'The stores are short again. Somebody counted twice to be sure.', 'bad');
    if (S.queue.some(q => q.k && q.k.startsWith('crime_'))) return;
    if (S.day >= c.next && c.clue < 3 && S.res.food > 3) { c.next = S.day + 5 + Math.floor(Math.random() * 4); S.queue.push({ k: 'crime_tclue', p: { kind: c.kinds[c.clue] } }); c.clue++; return; }
    if (c.clue >= 2 && !c.trapped && S.day >= c.next) { c.trapped = 1; c.next = S.day + 6; S.queue.push({ k: 'crime_trap', p: {} }); return; }
    if (S.day - c.start > 55) { c.done = 1; S.thiefDone = 1; const got = Math.min(S.res.food, 20); S.res.food -= got; E.depart(S, x, 'Walked out one night with a full pack. The stores were short for good reason after all.'); E.say(S, 'Gone in the night', `${x.name} was gone in the morning, and so were ${got} food and the good flashlight. That was the end of the missing cans.\n\nIn ${x.name}'s bunk there was a note: "Sorry. Not sorry."`, { p: x.sprite }); }
  };
  EV.crime_tclue = {
    view: (S, p) => {
      const c = S.thiefArc, x = c && live(S, c.id); if (!x) return { title: 'The stores', text: 'Nothing else went missing.', art: {}, choices: ['Good'] };
      const intro = { prints: 'Somebody spilled flour by the storeroom door last week and nobody swept it up. This morning there are footprints in it.', wrapper: 'A torn ration wrapper turned up in the Bunks, licked clean. Rations are eaten at the table, by rule.', witness: 'Somebody on night watch says they saw a shape by the stores around three in the morning, and it went back toward the Bunks.' }[p.kind];
      const ask = { prints: [`Have someone read the prints (Survival)`, 'Sweep them up and say nothing'], wrapper: ['Search every bunk', 'Leave it. Searching bunks breaks trust'], witness: ['Have them describe it, slowly (Analysis)', 'Tell them they were dreaming'] }[p.kind];
      return { title: `Missing food: ${c.taken} gone so far`, text: `${intro}\n\n${susTxt(S, c)}`, art: {}, choices: [...ask, 'Call everyone together and accuse someone'] };
    },
    pick: (S, p, i) => {
      const c = S.thiefArc, x = c && live(S, c.id); if (!x) return;
      if (i === 2) return S.queue.unshift({ k: 'crime_accuse', p: { t: 'thief' } });
      if (i === 1) { if (p.kind === 'wrapper') home(S).forEach(o => { if (o.stress > 0) o.stress -= 0; }); return E.log(S, p.kind === 'witness' ? 'The watch was told they dreamed it. They stopped reporting things.' : 'Left alone. The stores came up short again that night.'); }
      if (p.kind === 'wrapper') {
        order(S, -3); const planted = Math.random() < .25, inn = sus(S, c).filter(id => id !== c.id), wrong = planted && inn.length ? byId(S, pick(inn)) : null;
        if (wrong) return E.say(S, 'The bunk search', `Everybody stood by their bunk while it was turned over. Under ${wrong.name}'s mattress: six empty cans, rinsed.\n\n${wrong.name} goes white. "Those aren't mine. Somebody put those there."\n\n${susTxt(S, c)}`, { p: wrong.sprite });
        const y = cut(S, c); return E.say(S, 'The bunk search', `Everybody stood by their bunk while it was turned over. Nobody's was clean, exactly, but ${x.name}'s smelled of peaches, and there has not been a peach ration in a month.${y ? `\n\n${y.name} was on watch all week and is cleared.` : ''}\n\n${susTxt(S, c)}`, { p: x.sprite });
      }
      const sk = p.kind === 'prints' ? 'survival' : 'analysis', w = best(S, sk, sus(S, c)) || best(S, sk); if (!w) return;
      const r = check(w, sk, 7);
      if (!r.succ) { E.addStress(S, w, 1); return E.say(S, 'Nothing', `${r.txt}\n\n${p.kind === 'prints' ? 'Just footprints. Boots like everyone\'s boots.' : 'A shape. Medium height. Moving fast. It could have been anyone, and everyone knows it.'}\n\n${susTxt(S, c)}`); }
      const y = cut(S, c), why = p.kind === 'prints' ? (y ? `The prints are too small for ${y.name}'s boots.` : 'The prints match nobody new.') : (y ? `${w.name} remembers the limp, or the lack of one. It was not ${y.name}.` : 'Nothing new.');
      E.say(S, p.kind === 'prints' ? 'The prints' : 'The witness', `${r.txt}\n\n${why}\n\n${susTxt(S, c)}`);
    },
  };
  EV.crime_trap = {
    view: (S, p) => { const c = S.thiefArc; const a = best(S, 'analysis', c ? sus(S, c) : []), g = best(S, 'engineering', c ? sus(S, c) : []); p.a = a && a.id; p.g = g && g.id; return { title: 'Set a trap', text: `${c ? c.taken : 0} food gone so far. Whoever it is, they come at night.\n\n${c ? susTxt(S, c) : ''}`, art: {}, choices: [a ? `Mark the cans with a scratch only you know (${a.name}, Analysis vs DR 7)` : 'Mark the cans', g ? `Rig a bell on the storeroom door (${g.name}, Engineering vs DR 6)` : 'Rig a bell', 'Call everyone together and accuse someone'] }; },
    pick: (S, p, i) => {
      const c = S.thiefArc, x = c && live(S, c.id); if (!x) return;
      if (i === 2) return S.queue.unshift({ k: 'crime_accuse', p: { t: 'thief' } });
      const w = live(S, i === 0 ? p.a : p.g); if (!w) return;
      const r = check(w, i === 0 ? 'analysis' : 'engineering', i === 0 ? 7 : 6);
      if (r.succ) return S.queue.unshift({ k: 'crime_caught', p: { t: 'thief', how: `${r.txt}\n\n${i === 0 ? `Two days later a marked can turned up in ${x.name}'s coat.` : `The bell went at four in the morning. ${x.name} was standing in the storeroom with an armful of cans and nowhere to put them.`}` } });
      E.say(S, 'The trap', `${r.txt}\n\n${i === 0 ? 'The marked cans went missing and never turned up anywhere.' : 'The bell never rang. In the morning it had been carefully muffled with a sock.'} Whoever it is, they are careful.`);
      c.trapped = 0; c.next = S.day + 6;
    },
  };

  // ---------------- the murderer
  const M_MOTIVE = {
    hothead: x => `${x.name} doesn't deny it. "${He(x)} wouldn't stop. Every day, the same thing, and nobody did anything." ${He(x)} looks at ${his(x)} hands like they belong to someone else.`,
    schemer: x => `${x.name} had it all worked out: one fewer mouth, one more bunk, and the person who saw ${him(x)} at the stores gone. ${He(x)} explains it calmly, like a budget.`,
    zealot: x => `"They were turning," ${x.name} says. "I saw it in the eyes. I did what nobody else had the courage to do." There was nothing wrong with the eyes.`,
    cynic: x => `"You'd all have done it eventually," ${x.name} says. "I just didn't wait for a vote."`,
    other: x => `It was about someone left outside, weeks ago, on a run. ${x.name} begged them to go back. They didn't. ${x.name} never forgot whose call it was.`,
  };
  const murderStart = S => {
    const pool = home(S).filter(o => !o.damned); if (pool.length < 6) return;
    const w = pool.flatMap(o => Array(['hothead', 'schemer', 'zealot', 'cynic'].includes(temper(o)) ? 4 : 1).fill(o)), k = pick(w);
    const vics = pool.filter(o => o !== k).sort((a, b) => E.rel(S, k, a) - E.rel(S, k, b)), v = vics[0];
    S.murder = { id: k.id, sus: shuf([k.id, ...shuf(pool.filter(o => o !== k && o !== v)).slice(0, 3).map(o => o.id)]), start: S.day, known: 0, n: 1, used: [], next: 0 };
    E.kill(S, v, 'Found at the bottom of the ladder.');
    S.queue.forEach(q => { if (q.k === 'body') q.p.ids = q.p.ids.filter(id => id !== v.id); }); S.queue = S.queue.filter(q => q.k !== 'body' || q.p.ids.length);
    S.queue.push({ k: 'crime_mbody', p: { v: `${v.name} ${v.last}`, vn: v.name, vs: v.sprite, he: v.he } });
  };
  const strike = S => {
    const c = S.murder, k = live(S, c.id); if (!k || k.away) return;
    const v = home(S).filter(o => o !== k && !o.damned).sort((a, b) => E.rel(S, k, a) - E.rel(S, k, b))[0]; if (!v) return;
    if (Math.random() < .55) { E.kill(S, v, 'Killed in the night. The shelter knows how now.'); c.n++; S.queue.push({ k: 'crime_again', p: { v: v.name, vs: v.sprite, lived: 0 } }); }
    else { v.hp = Math.max(1, v.hp - 5); const y = cut(S, c); S.queue.push({ k: 'crime_again', p: { v: v.name, vs: v.sprite, lived: 1, cleared: y ? y.name : '' } }); }
    c.known = 1;
  };
  const murderDay = S => {
    if (!S.murderDay) S.murderDay = 40 + Math.floor(Math.random() * 50);
    if (!S.murder && !S.murderDone && S.day >= S.murderDay) return murderStart(S);
    const c = S.murder; if (!c || c.done) return;
    if (!live(S, c.id)) { c.done = 1; S.murderDone = 1; if (c.known) E.log(S, 'The killings stopped. Nobody will ever be sure why.'); return; }
    if (S.queue.some(q => q.k && q.k.startsWith('crime_'))) return;
    if (!c.known) { if (S.day - c.start >= 12 && !c.again) { c.again = 1; strike(S); } return; }
    if (S.day >= c.next) { c.next = S.day + 4 + Math.floor(Math.random() * 3); S.queue.push({ k: 'crime_minv', p: {} }); return; }
    if ((c.strikes || 0) < 2 && S.day - (c.last ?? c.start) >= 12 && Math.random() < .25) { c.last = S.day; c.strikes = (c.strikes || 0) + 1; strike(S); return; }
    if (S.day - c.start > 70) { const k = live(S, c.id); c.done = 1; S.murderDone = 1; E.depart(S, k, 'Disappeared one night. The killings stopped after that.'); E.say(S, 'Gone', `One morning ${k.name}'s bunk was empty and the hatch was unbolted from the inside. The killings stopped after that.

Nobody says it out loud. Everybody knows.`, { p: k.sprite }); }
  };
  EV.crime_mbody = {
    view: (S, p) => { const m = best(S, 'medicine', S.murder ? [S.murder.id] : []); p.m = m && m.id; return { title: `${p.vn} fell`, text: `They found ${p.vn} at the bottom of the ladder this morning, neck at a wrong angle. The rungs are wet. It happens.\n\nIt happens. Doesn't it?`, art: { p: p.vs }, choices: [m ? `Have ${m.name} look at the body (Medicine vs DR 7)` : 'Look at the body yourself', 'Bury them. It was an accident'] }; },
    pick: (S, p, i) => {
      const c = S.murder; if (!c) return;
      if (i === 1) return E.log(S, `${p.vn} was buried under the floor. A terrible accident, everyone agreed.`);
      const m = live(S, p.m); const r = m ? check(m, 'medicine', 7) : E.roll(1, 7);
      if (!r.succ) return E.say(S, 'An accident', `${r.txt || ''}\n\nA broken neck from a bad fall. That's all anybody could see.`);
      c.known = 1; c.next = S.day + 1; S.queue.forEach(q => { });
      home(S).forEach(o => E.addStress(S, o, 2)); order(S, -5);
      E.say(S, 'Not an accident', `${r.txt}\n\n${m ? m.name : 'Somebody'} rolls the collar down and goes quiet. Bruises on the throat, four on one side and one on the other. Somebody held ${p.vn} by the neck before the fall.\n\nSomeone in this shelter did this. ${susTxt(S, c)}`, { p: p.vs });
    },
  };
  EV.crime_again = {
    view: (S, p) => { const c = S.murder; return { title: p.lived ? `Someone went for ${p.v}` : `${p.v} is dead`, text: p.lived ? `${p.v} woke up with hands around ${'their'} throat in the dark and fought, and screamed, and whoever it was ran. ${p.v} is hurt but alive, and has a scratch-mark story to tell.${p.cleared ? `\n\nWhoever it was had both hands free, so it was not ${p.cleared}, who ${(() => { const o = S.people.find(x => x.name === p.cleared && x.alive), rm = o && o.room && E.roomOf(S, o.room); return rm && rm.type === 'gate' ? 'was on watch at the Gate all night, in plain sight' : 'shares a bunk wall with two people who swear nobody got up'; })()}.` : ''}\n\n${c ? susTxt(S, c) : ''}` : `${p.v} was found in the morning in the corridor, and nobody can call this one an accident. ${c && c.n > 2 ? 'That makes ' + c.n + '.' : 'There is a killer down here, and everybody knows it now.'}\n\n${c ? susTxt(S, c) : ''}`, art: { p: p.vs }, choices: ['Keep looking', 'Call everyone together and accuse someone'] }; },
    pick: (S, p, i) => { home(S).forEach(o => E.addStress(S, o, 2)); if (i === 1) S.queue.unshift({ k: 'crime_accuse', p: { t: 'murder' } }); },
  };
  const LEADS = {
    question: { l: 'Question everyone, one at a time (Insight)', sk: 'insight', dr: 7, ok: (S, c, y) => (y ? `${y.name}'s story holds up, every detail, three times over. ${y.name} is cleared.` : 'Nothing new.'), no: 'Everyone says they were asleep. Everyone looks tired. Nobody looks guilty, which is worse.' },
    logs: { l: 'Check who was at their post that night (Analysis)', sk: 'analysis', dr: 6, ok: (S, c, y) => (y ? `The watch log puts ${y.name} on the Gate all night, with two witnesses. Cleared.` : 'Nothing new.'), no: 'The watch log has gaps nobody can explain. Half the shelter could have been anywhere.' },
    search: { l: 'Search the bunks and the vents (Survival)', sk: 'survival', dr: 7, ok: (S, c, y, k) => (Math.random() < .7 ? `Wrapped in a sock in the vent above ${k.name}'s bunk: a kitchen knife nobody reported missing.` : `A torn sleeve, stuffed behind the boiler. ${y ? `It is too small for ${y.name}, who is cleared.` : 'It could be anyone\'s.'}`), no: 'The search turns up a lot of things people should not have, and nothing that matters.' },
    dog: { l: 'Walk the dog past everyone', sk: null, ok: (S, c, y, k) => `The dog walks the line, tail low, sniffing hands. At ${k.name} it stops, backs away, and will not come closer, no matter how anybody calls it.`, no: '' },
    quest: { l: 'Ask Q.U.E.S.T. what she heard', sk: null, ok: (S, c, y) => (y ? `"I heard footsteps," she says. "Heavy. Not ${y.name}'s. ${y.name} walks like an apology." Cleared, if you trust her.` : '"I hear everything," she says. "I keep most of it."'), no: '' },
  };
  EV.crime_minv = {
    view: (S, p) => {
      const c = S.murder; if (!c) return { title: 'Quiet', text: 'Nothing new.', art: {}, choices: ['Understood'] };
      const dog = E.dogs && E.dogs(S).some(d => d.alive && !d.pup), q = S.qarc && S.qarc.st >= 1;
      p.ls = Object.keys(LEADS).filter(k => !c.used.includes(k) && (k !== 'dog' || dog) && (k !== 'quest' || q)).slice(0, 3);
      return { title: 'The investigation', text: `${c.n > 1 ? `${c.n} dead.` : 'One dead.'} Everyone is sleeping in pairs now, and nobody wants to be paired with the wrong person.\n\n${susTxt(S, c)}`, art: {}, choices: [...p.ls.map(k => LEADS[k].l), 'Call everyone together and accuse someone'] };
    },
    pick: (S, p, i) => {
      const c = S.murder, k = c && live(S, c.id); if (!k) return;
      if (i >= (p.ls || []).length) return S.queue.unshift({ k: 'crime_accuse', p: { t: 'murder' } });
      const key = p.ls[i], L = LEADS[key]; c.used.push(key);
      if (!L.sk) { const y = key === 'quest' ? cut(S, c) : null; return E.say(S, key === 'dog' ? 'The dog knows' : 'Q.U.E.S.T. heard', L.ok(S, c, y, k) + `\n\n${susTxt(S, c)}`); }
      const w = best(S, L.sk, sus(S, c)) || best(S, L.sk); if (!w) return;
      const r = check(w, L.sk, L.dr);
      if (!r.succ) return E.say(S, 'No closer', `${r.txt}\n\n${L.no}\n\n${susTxt(S, c)}`);
      const y = key === 'search' ? null : cut(S, c), y2 = key === 'search' ? cut(S, c) : null;
      E.say(S, 'A lead', `${r.txt}\n\n${L.ok(S, c, y || y2, k)}\n\n${susTxt(S, c)}`);
    },
  };

  // ---------------- accusing, and what happens after
  EV.crime_accuse = {
    view: (S, p) => { const c = p.t === 'thief' ? S.thiefArc : S.murder; if (!c) return { title: 'Nothing', text: 'It is over.', art: {}, choices: ['Understood'] }; p.ids = sus(S, c); return { title: p.t === 'thief' ? 'Who took the food?' : 'Who did it?', text: `Everyone in the Common Room. The leader stands up. Whoever you name, everyone will remember you named them.\n\n${susTxt(S, c)}`, art: {}, choices: [...p.ids.map(id => `It was ${byId(S, id).name}`), 'Not yet'] }; },
    pick: (S, p, i) => {
      const c = p.t === 'thief' ? S.thiefArc : S.murder; if (!c || i >= p.ids.length) return;
      const x = live(S, p.ids[i]); if (!x) return;
      if (x.id === c.id) return S.queue.unshift({ k: 'crime_caught', p: { t: p.t, how: `${x.name} doesn't say anything for a long time. Then ${he(x)} sits down on the floor, right there, in front of everyone.` } });
      order(S, -8); E.addStress(S, x, 4); home(S).forEach(o => { if (o !== x && E.addRel) E.addRel(S, x, o, -10); });
      c.sus = c.sus.filter(id => id !== x.id);
      E.say(S, 'Wrong', `${x.name} denies it, and keeps denying it, and in the end it is ${his(x)} word against nothing. ${p.t === 'thief' ? 'That night the stores came up short again, while ${x.name} was sitting in the Common Room with three people watching ${him(x)}.' : 'Two nights later the killer moved again, and ' + x.name + ' was in Quarantine with the door locked. It was never ' + x.name + '.'}\n\n${x.name} has not forgiven anyone, and probably never will.`.replace(/\$\{x\.name\}/g, x.name).replace(/\$\{him\(x\)\}/g, him(x)), { p: x.sprite });
      if (p.t === 'murder') { const c2 = S.murder; c2.last = S.day - 9; }
    },
  };
  EV.crime_caught = {
    view: (S, p) => {
      const c = p.t === 'thief' ? S.thiefArc : S.murder, x = c && live(S, c.id); if (!x) return { title: 'Over', text: 'It is over.', art: {}, choices: ['Understood'] };
      if (p.t === 'thief') { if (p.m == null) { const ok = i => !/Damned in Quarantine/.test(T_MOTIVE[i](x)) || (S.rooms.some(r => r.type === 'quarantine') && S.people.some(o => o.alive && (o.damned || o.sealed))); const can = T_MOTIVE.map((f, i) => i).filter(ok); p.m = can[Math.floor(Math.random() * can.length)] ?? 0; } return { title: `It was ${x.name}`, text: `${p.how}\n\n${T_MOTIVE[p.m](x)}\n\n${c.taken} food, all told.`, art: { p: x.sprite }, choices: ['Exile. Out the hatch, tonight', 'Half rations for a month, and everyone knows why', 'Forgive. Once', ...(E.leader && E.leader(S) && E.leader(S) !== x ? [`Let ${E.leader(S).name} decide`] : [])] }; }
      if (p.end == null) { const t = temper(x); p.end = t === 'hothead' ? 'fight' : t === 'schemer' || t === 'coward' ? 'run' : 'confess'; }
      const mot = (M_MOTIVE[temper(x)] || M_MOTIVE.other)(x);
      if (p.end === 'run' && !p.ran) return { title: `${x.name} runs`, text: `${p.how}\n\nThen ${x.name} is up and running for the ladder, for the hatch, for the rain.`, art: { p: x.sprite }, choices: ['Stop them at the ladder', 'Let them go. Lock the hatch behind them'] };
      if (p.end === 'fight' && !p.fought) return { title: `${x.name} fights`, text: `${p.how}\n\nThen ${x.name} has a knife out, and the Common Room is very small.`, art: { p: x.sprite }, choices: ['Everyone at once', 'Talk them down'] };
      return { title: `It was ${x.name}`, text: `${p.how}\n\n${mot}\n\n${c.n} dead.`, art: { p: x.sprite }, choices: ['Execute. Tonight, by the hatch', 'Exile. Out into the rain', 'Lock them in Quarantine for good'] };
    },
    pick: (S, p, i) => {
      const c = p.t === 'thief' ? S.thiefArc : S.murder, x = c && live(S, c.id); if (!x) return;
      const end = () => { c.done = 1; if (p.t === 'thief') S.thiefDone = 1; else S.murderDone = 1; };
      if (p.t === 'thief') {
        end(); S.res.food += Math.floor(c.taken / 3);
        if (i === 0) { order(S, 4); return E.depart(S, x, 'Exiled for stealing food.'); }
        if (i === 1) { order(S, 2); x.hunger = Math.max(x.hunger || 0, 1); E.addStress(S, x, 3); return E.log(S, `${x.name} eats last now, and less. Everybody watches ${him(x)} do it.`); }
        if (i === 2) { order(S, -3); x.stress = Math.max(0, x.stress - 2); if (Math.random() < .25) { S.thiefDone = 0; S.thiefArc = null; S.thiefDay = S.day + 30; } return E.log(S, `${x.name} was forgiven, in front of everyone. ${He(x)} cried. Not everyone believes it will last.`); }
        const L = E.leader(S); if (L) { order(S, L.level >= 4 ? 4 : 1); return E.depart(S, x, `Exiled by ${L.name} for stealing food.`); }
        return;
      }
      if (p.end === 'run' && !p.ran) {
        p.ran = 1;
        if (i === 1) { end(); order(S, -4); return E.depart(S, x, 'Ran into the rain after being named a murderer.'); }
        const w = best(S, 'athletics', [x.id]), r = w ? check(w, 'athletics', 7) : null;
        if (r && r.succ) { p.how = `${r.txt}\n\n${w.name} caught ${him(x)} on the third rung and dragged ${him(x)} back down.`; return S.queue.unshift({ k: 'crime_caught', p }); }
        end(); E.depart(S, x, 'Escaped up the ladder after being named a murderer.'); return E.say(S, 'Gone', `${r ? r.txt + '\n\n' : ''}${x.name} was through the hatch before anyone reached the ladder. Nobody went after ${him(x)}. Some nights you can hear somebody walking around up there.`);
      }
      if (p.end === 'fight' && !p.fought) {
        p.fought = 1;
        if (i === 1) { const w = best(S, 'insight', [x.id]) || best(S, 'negotiation', [x.id]), r = w ? check(w, 'insight', 8) : null; if (r && r.succ) { p.how = `${r.txt}\n\n${w.name} talks, low and steady, for a long time. The knife goes down.`; return S.queue.unshift({ k: 'crime_caught', p }); } }
        const t = home(S).filter(o => o !== x && !o.damned).sort((a, b) => E.pool(b, 'melee') - E.pool(a, 'melee')).slice(0, 3);
        const v = t[t.length - 1]; if (v && Math.random() < .35) { v.hp = Math.max(1, v.hp - 6); }
        p.how = `${v ? `${v.name} took a cut across the arm. ` : ''}It took three of them to get the knife away.`; return S.queue.unshift({ k: 'crime_caught', p });
      }
      end();
      if (i === 0) { order(S, 6); home(S).forEach(o => E.addStress(S, o, 1)); E.kill(S, x, 'Executed for murder.'); return; }
      if (i === 1) { order(S, 3); return E.depart(S, x, 'Exiled for murder.'); }
      if (E.seal(S, x)) { x.lifer = 1; order(S, 2); return E.log(S, `${x.name} is locked in Quarantine. Somebody slides food under the door twice a day. Nobody talks to ${him(x)}.`); }
      order(S, 3); E.depart(S, x, 'Exiled for murder. There was no cell to hold them.');
    },
  };

  // the sealed murderer never gets let out by accident
  const un0 = E.unseal; E.unseal = (S, p) => (p && p.lifer ? false : un0(S, p));

  const ed0 = E.endDay;
  E.endDay = S => { const d0 = S.day, r = ed0(S); if (S.day !== d0 && !S.over && E.humans(S).length) { thiefDay(S); murderDay(S); } return r; };
})();

// ===== More variety (Buddy 2026-11-19, "a lot more variety in game systems like meeting ppl at gate, murderer, events").
// Twelve new kinds of visitor at the hatch, and twenty-two new shelter events, each with a real choice. Invented for DB's review.
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const byId = (S, id) => S.people.find(o => o.id === id);
  const home = S => E.humans(S).filter(o => !o.away && !o.sealed && !o.damned);
  const pr = (p, a, b) => (p && p.he === 'he' ? a : b), He = p => pr(p, 'He', 'She'), he = p => pr(p, 'he', 'she'), him = p => pr(p, 'him', 'her'), his = p => pr(p, 'his', 'her');
  const skN = s => (D.SKILL_NAME && D.SKILL_NAME[s]) || s[0].toUpperCase() + s.slice(1);
  const best = (S, sk) => home(S).sort((a, b) => E.pool(b, sk) - E.pool(a, sk))[0];
  const check = (p, sk, dr) => { const r = E.roll(Math.max(1, E.pool(p, sk)), dr); r.txt = `${p.name}, ${skN(sk)}: ${r.dice.length} dice vs DR ${dr}, rolled ${r.dice.join(' ')}. ${r.succ ? `${r.succ} success${r.succ > 1 ? 'es' : ''}` : 'No successes'}.`; return r; };
  const order = (S, v) => { S.order = Math.max(0, Math.min(100, (S.order ?? 55) + (v < 0 ? v / 2 : v))); };
  const calm = (S, n) => home(S).forEach(o => { o.stress = Math.max(0, o.stress - n); });
  const fret = (S, n) => home(S).forEach(o => E.addStress(S, o, n));
  const beds = (S, n) => E.humans(S).length + n <= E.bedsOf(S) && E.roomFor(S);
  const join = (S, o, name) => { const p = E.addSurvivor(S, o || {}); if (p && name) p.name = name; return p; };
  const say = (S, t, x, a) => E.say(S, t, x, a || {});
  const has = (S, k, n) => (S.res[k] || 0) >= n;
  const gateGuard = S => { const g = S.rooms.find(r => r.type === 'gate'); return g ? E.workers(S, g)[0] : null; };
  const GATE = ['g_family', 'g_wounded', 'g_trader', 'g_reunion', 'g_soldier', 'g_prisoner', 'g_boy', 'g_doctor', 'g_preacher', 'g_parcel', 'g_twins', 'g_kids'];

  // ---------------- visitors at the hatch
  Object.assign(EV, {
    g_family: {
      chance: 1, when: S => S.day > 8 && beds(S, 2),
      view: (S, p) => { p.sur = p.sur || pick(D.SURNAMES || ['Reyes']); return { title: 'A family at the hatch', text: `A mother and her teenage son, the ${p.sur}s, soaked through. She does the talking. He holds a hammer like he has had to use it.\n\n"We work. Both of us. He's stronger than he looks." The boy says nothing. His knuckles are split.`, art: {}, choices: ['Take them both', 'Take the boy. Only the boy', 'Turn them away'] }; },
      pick: (S, p, i) => {
        if (i === 2) { fret(S, 1); return say(S, 'The porthole closes', 'She did not argue. She put her hand on the back of her son\'s neck and walked him away into the rain, and he looked back once.'); }
        const b = join(S, { cls: 'bruiser' }); if (b) b.last = p.sur;
        if (i === 0) { const m = join(S, { cls: 'survivor' }); if (m) m.last = p.sur; if (b && m && E.addRel) E.addRel(S, b, m, 60); return say(S, `The ${p.sur}s`, `They came down the ladder together and stood in the corridor holding hands like they were at a wedding. ${b ? b.name : 'The boy'} cried that night, once everyone was asleep. ${m ? m.name : 'His mother'} sat up with him.`); }
        if (b) { E.addStress(S, b, 5); return say(S, 'Only the boy', `${b.name} would not come down the ladder until his mother told him to. She said "go", and closed the hatch on herself. ${b.name} has not said a word since.`, { p: b.sprite }); }
      },
    },
    g_wounded: {
      chance: 1, when: S => S.day > 5 && beds(S, 1),
      view: (S, p) => { const m = best(S, 'medicine'); p.m = m && m.id; return { title: 'Blood on the hatch', text: 'Someone is slumped against the hatch, holding their side. There is a lot of blood in the rain, and it is red, not black. "Bitten?" you ask. "Shot," they say. "People. Not them."', art: {}, choices: [m && has(S, 'meds', 3) ? `Bring them in and operate (${m.name}, Medicine vs DR 8, 3 Med supplies)` : 'Bring them in and do what you can', 'Leave them a bottle of water and close the porthole'] }; },
      pick: (S, p, i) => {
        if (i === 1) { fret(S, 1); S.res.water = Math.max(0, S.res.water - 1); return say(S, 'The porthole closes', 'In the morning the bottle was empty, and the hatch was clean. The rain had seen to that.'); }
        const m = byId(S, p.m); let ok = Math.random() < .3, txt = '';
        if (m && has(S, 'meds', 3)) { S.res.meds -= 3; const r = check(m, 'medicine', 8); ok = r.succ >= 1; txt = r.txt + '\n\n'; }
        if (!ok) return say(S, 'On the table', `${txt}They got the bullet out. It did not matter. The stranger died on the Clinic table before anyone learned their name, and someone had to scrub the table after.`);
        const n = join(S, { cls: pick(['sharpshooter', 'scavenger', 'survivor']) }); if (n) { n.hp = Math.max(1, Math.floor(n.hp / 3)); n.stress = 4; }
        say(S, n ? `${n.name} lives` : 'They live', `${txt}They will live. When ${n ? n.name : 'they'} can talk, the first thing ${n ? he(n) : 'they'} says is the name of the people who shot ${n ? him(n) : 'them'}, and which road they use.`);
        S.noise = (S.noise || 0) + .2;
      },
    },
    g_trader: {
      chance: 1, when: S => S.day > 10,
      view: (S, p) => { if (!p.o) p.o = pick([['food', 15, 'rounds', 25], ['rounds', 30, 'meds', 5], ['scrap', 20, 'water', 20], ['food', 20, 'fuel', 12], ['water', 25, 'scrap', 18]]); const [a, an, b, bn] = p.o, R = D.RES_NAME; return { title: 'A trader', text: `A woman with a shopping cart full of everything, umbrella taped to the handle. She does not want in. She wants to deal.\n\n"${an} ${R[a].toLowerCase()} for ${bn} ${R[b].toLowerCase()}. I don't haggle, I don't wait, and I don't come back to the same hatch twice."`, art: {}, choices: [has(S, a, an) ? `Deal: give ${an} ${R[a].toLowerCase()}, get ${bn} ${R[b].toLowerCase()}` : `~You don't have ${an} ${R[a].toLowerCase()}`, 'Ask what else she has heard (Negotiation vs DR 7)', 'No deal'] }; },
      pick: (S, p, i) => {
        const [a, an, b, bn] = p.o;
        if (i === 0 && has(S, a, an)) { S.res[a] -= an; S.res[b] = (S.res[b] || 0) + bn; return E.log(S, `Traded ${an} ${D.RES_NAME[a].toLowerCase()} for ${bn} ${D.RES_NAME[b].toLowerCase()} at the hatch.`, 'good'); }
        if (i === 1) { const w = best(S, 'negotiation'); if (!w) return; const r = check(w, 'negotiation', 7); if (r.succ) { S.radio = (S.radio || 0) + 60; return say(S, 'What she heard', `${r.txt}\n\nShe tells ${w.name} about a pharmacy nobody has touched, and a road the raiders don't use. The radio crew writes it all down.`); } return say(S, 'No sale', `${r.txt}\n\n"Information costs," she says, and she is gone.`); }
      },
    },
    g_reunion: {
      chance: 1, when: S => S.day > 12 && beds(S, 1) && home(S).length >= 3,
      view: (S, p) => { if (p.id == null) { const x = pick(home(S)); p.id = x.id; p.rel = pick(['brother', 'sister', 'best friend', 'husband', 'wife', 'cousin']); p.mim = Math.random() < .15; } const x = byId(S, p.id); if (!x) return { title: 'Gone', text: 'Whoever it was has gone.', art: {}, choices: ['Understood'] }; const L = E.life ? E.life(x) : {}; return { title: `Someone asking for ${x.name}`, text: `A voice at the porthole says ${x.name}'s full name. ${x.name} goes to the glass and then makes a sound nobody has heard ${him(x)} make.\n\n"That's my ${p.rel}. From ${L.from || 'home'}. I thought... I watched..."\n\nThe ${p.rel} is smiling. ${p.mim ? 'Smiling a lot.' : 'Crying, too.'}`, art: { p: x.sprite }, choices: [`Open the hatch for ${x.name}'s ${p.rel}`, 'Check them first (Insight vs DR 7)', 'No. Not even for this'] }; },
      pick: (S, p, i) => {
        const x = byId(S, p.id); if (!x || !x.alive) return;
        if (i === 1) { const g = gateGuard(S) || best(S, 'insight'); if (g) { const r = check(g, 'insight', 7); if (r.succ && p.mim) { E.addStress(S, x, 5); return say(S, 'It was not them', `${r.txt}\n\n${g.name}: "Ask it something only your ${p.rel} would know." ${x.name} does. It answers perfectly, in a voice that is perfect, and that is how ${g.name} knows. Nobody's family remembers everything perfectly.\n\n${x.name} watched it walk away. It waved.`); } if (r.succ) { say(S, 'They check out', `${r.txt}\n\nIt is really them.`); } else if (!p.mim) say(S, 'Hard to tell', `${r.txt}\n\nNobody can tell anything through the rain on the glass. ${x.name} is already opening the hatch.`); } }
        if (i === 2) { E.addStress(S, x, 6); if (E.addRel) { const L = E.leader && E.leader(S); if (L && L !== x) E.addRel(S, x, L, -40); } return say(S, 'No', `${x.name} stood at the porthole until the ${p.rel} gave up and left. Then ${x.name} went to ${his(x)} bunk and stayed there for two days.`, { p: x.sprite }); }
        if (p.mim) { const m = E.named('Mimic Survivor', Math.max(3, Math.ceil(S.day / 15))); if (m) { const f = E.fight(S, home(S).slice(0, 4), [m], { where: 'the hatch', inside: true }); E.addStress(S, x, 6); return say(S, 'It was never them', `It hugged ${x.name} for a long time. Then it tried to keep hugging, harder, and harder.`, { m: 'mimic-survivor', fight: f }); } }
        const n = join(S, {}); if (n) { n.last = x.last; if (E.addRel) E.addRel(S, n, x, 80); x.stress = 0; }
        order(S, 2); say(S, 'Found', `${x.name} and ${his(x)} ${p.rel} sat on the floor by the ladder until morning, talking about people neither of them will see again. It was the best night anyone has had down here.`, { p: x.sprite });
      },
    },
    g_soldier: {
      chance: 1, when: S => S.day > 20 && beds(S, 1),
      view: () => ({ title: 'A soldier at the hatch', text: 'Full kit, rifle slung, name tape torn off. "By order of the regional authority, open this hatch." There is no regional authority. He knows it, and he knows you know it. He says it anyway, like he needs one of you to believe it.', art: {}, choices: ['Let him in. A rifle is a rifle', 'Let him in, but the rifle goes to the armory', 'Tell him there is no authority any more'] }),
      pick: (S, p, i) => {
        if (i === 2) { if (Math.random() < .35) { S.threat = { groups: ['human'], known: true }; return say(S, 'He did not take it well', 'He stood very still. Then he said "Understood", and walked off toward the road where the trucks are. Tonight, something is coming.'); } return say(S, 'He sat down', 'He sat down in the rain and took his helmet off and did not say anything at all. In the morning he was gone.'); }
        const n = join(S, { cls: 'sharpshooter' }); if (!n) return;
        if (i === 1) { S.res.rounds += 20; E.addStress(S, n, 3); return say(S, `${n.name}, no rank`, `${n.name} handed over the rifle and stood there with empty hands like they did not know what to do with them. 20 rounds went into the stores.`, { p: n.sprite }); }
        order(S, -4); n.level = Math.min(10, n.level + 1); say(S, `${n.name}, no rank`, `${n.name} sleeps with the rifle and calls the leader "sir" or "ma'am" regardless. People are not sure if that is comforting.`, { p: n.sprite });
      },
    },
    g_prisoner: {
      chance: 1, when: S => S.day > 15 && beds(S, 1),
      view: () => ({ title: 'Two at the hatch', text: 'Two men. One has the other\'s wrists zip-tied and a knife at his back. "He killed my brother on the bridge," the first one says. "I want somewhere to keep him till I decide." The prisoner says, quite calmly, "His brother had it coming. Ask him what they did."', art: {}, choices: ['Take the one with the knife', 'Cut the prisoner loose and take him', 'Neither. Close the porthole'] }),
      pick: (S, p, i) => {
        if (i === 2) return say(S, 'The porthole closes', 'Through the steel, a little later, a single scream. Then just rain.');
        const n = join(S, { cls: i === 0 ? 'bruiser' : 'scavenger' });
        if (i === 0) { if (n) E.addStress(S, n, 4); return say(S, 'One came in', `The prisoner was left tied to the hatch railing. In the morning the ties were cut and he was gone. ${n ? n.name : 'The other man'} says he did not do it. Nobody asks.`); }
        if (n) { n.perks = n.perks || []; if (Math.random() < .4 && S.thiefDone !== 1 && !S.thiefArc) { S.thiefDay = S.day + 5; } }
        say(S, 'One came in', `The man with the knife watched you open the hatch for the man he had tied up. He said "You'll see," and walked away. ${n ? n.name : 'The prisoner'} thanked everyone, one by one, very politely.`);
      },
    },
    g_boy: {
      chance: 1, when: S => S.day > 10 && beds(S, 1),
      view: () => ({ title: 'A boy at the hatch', text: 'A boy, maybe twelve, with a cereal box full of batteries. He keeps glancing behind him at the road. "It\'s not her," he says before anyone asks. "I\'m not her. I know what you\'re thinking. Check my teeth if you want."', art: {}, choices: ['Check his teeth, then let him in', 'Let him in. He\'s a kid', 'You can\'t risk it. Not after the girl'] }),
      pick: (S, p, i) => {
        if (i === 2) { fret(S, 2); return say(S, 'The porthole closes', 'He left the batteries on the hatch. Thirty-one of them. He had counted.'); }
        S.res.scrap += 4; const n = join(S, { cls: 'scavenger', level: 1 });
        if (n) { n.stress = 2; calm(S, 1); }
        say(S, 'A kid', `${i === 0 ? 'Normal teeth. Two missing. ' : ''}${n ? n.name : 'The boy'} eats like he has never eaten before and falls asleep sitting up. Everyone moves a little quieter the next day.`, n ? { p: n.sprite } : {});
      },
    },
    g_doctor: {
      chance: 1, when: S => S.day > 15 && beds(S, 1),
      view: () => ({ title: 'A doctor, with terms', text: 'A surgeon, she says, and her bag says it too. "I will come in on terms. A bed of my own. Double rations. And nobody tells me who to treat first."', art: {}, choices: ['Accept her terms', 'Let her in, but on your terms (Negotiation vs DR 8)', 'Nobody gets double rations down here'] }),
      pick: (S, p, i) => {
        if (i === 2) { order(S, 2); return say(S, 'No terms', 'She said "your loss" and meant it. A week later, somebody needed a surgeon.'); }
        let terms = i === 0; let txt = '';
        if (i === 1) { const w = best(S, 'negotiation'); if (w) { const r = check(w, 'negotiation', 8); txt = r.txt + '\n\n'; if (!r.succ) terms = true; } }
        const n = join(S, { cls: 'medic' }); if (!n) return; n.level = Math.min(10, n.level + 2); S.res.meds += 4;
        if (terms) { n.vip = 1; order(S, -5); return say(S, `Dr. ${n.last}`, `${txt}${n.name} eats twice and sleeps alone and is the best medic you have ever had. People hate ${him(n)} a little, and line up for ${him(n)} anyway.`, { p: n.sprite }); }
        say(S, `Dr. ${n.last}`, `${txt}${n.name} came down the ladder on the same terms as everyone else, and complained about it for a week, and stitched everyone who needed it.`, { p: n.sprite });
      },
    },
    g_preacher: {
      chance: 1, when: S => S.day > 18 && beds(S, 1),
      view: () => ({ title: 'A preacher', text: 'A tall man in a black coat with a Bible held together by duct tape. "I don\'t need food. I need a congregation. You look like you need a sermon."', art: {}, choices: ['Let him in to preach', 'Let him in, but no sermons', 'Close the porthole'] }),
      pick: (S, p, i) => {
        if (i === 2) return E.log(S, 'The preacher preached at the hatch for an hour anyway, then left.');
        const n = join(S, { cls: 'survivor' }); if (!n) return;
        if (i === 0) { order(S, 6); calm(S, 1); if (Math.random() < .3) S.cultSeed = S.day; return say(S, 'Sunday', `${n.name} preached that night in the Common Room, about floods and arks and staying below. Half the shelter came. Some of them came back the next night, too.`, { p: n.sprite }); }
        E.addStress(S, n, 2); say(S, 'No sermons', `${n.name} agreed, and kept to it, mostly. He prays out loud in his bunk. It carries.`, { p: n.sprite });
      },
    },
    g_parcel: {
      chance: 1, when: S => S.day > 6,
      view: () => ({ title: 'Something left on the hatch', text: 'Nobody knocked. In the morning there is a parcel on the hatch, wrapped in a garbage bag, tied with a shoelace. On top, in marker: FOR THE PEOPLE DOWN THERE.', art: {}, choices: ['Bring it in and open it', 'Leave it. Nobody leaves gifts any more'] }),
      pick: (S, p, i) => {
        if (i === 1) return E.log(S, 'The parcel sat on the hatch for three days. Then it was gone.');
        const r = Math.random();
        if (r < .5) { const k = pick(['food', 'meds', 'rounds', 'water']), v = { food: 12, meds: 4, rounds: 20, water: 15 }[k]; S.res[k] += v; return say(S, 'A gift', `${v} ${D.RES_NAME[k].toLowerCase()}, and a note: "From the house on the hill. We're leaving. Good luck."`); }
        if (r < .8) { fret(S, 1); return say(S, 'A warning', 'Inside: a photo of your hatch, taken from the treeline. On the back: the number of people who went in and out, last Tuesday. It is right.'); }
        const v = pick(home(S)); if (v && E.expose) E.expose(S, v, 1, 6, 'the parcel'); say(S, 'A trap', `It was full of black rain, in a balloon, and it burst in ${v ? v.name : 'somebody'}'s hands.`);
      },
    },
    g_twins: {
      chance: 1, when: S => S.day > 25 && beds(S, 2),
      view: () => ({ title: 'Twins', text: 'Two women at the porthole, the same face, the same coat, the same scar through the same eyebrow. They finish each other\'s sentences. One of them blinks a fraction of a second after the other, every time.', art: {}, choices: ['Take them both', 'Take only the one who blinks first', 'Neither'] }),
      pick: (S, p, i) => {
        if (i === 2) return E.log(S, 'The twins left together, walking in step. Exactly in step.');
        const a = join(S, { cls: 'scavenger' });
        if (i === 1) { return say(S, 'One twin', `The other one did not argue. She just watched ${a ? a.name : 'her sister'} go down the ladder, and then she smiled with too many teeth and walked into the dark.\n\n${a ? a.name : 'Her sister'} says she never had a twin.`); }
        const m = E.named('Mimic Survivor', Math.max(3, Math.ceil(S.day / 15))); if (!m) return; const f = E.fight(S, home(S).slice(0, 4), [m], { where: 'the Bunks', inside: true });
        say(S, 'Only one twin', 'At three in the morning one of them stopped pretending.', { m: 'mimic-survivor', fight: f });
      },
    },
    g_kids: {
      chance: 1, when: S => S.day > 30 && beds(S, 2),
      view: () => ({ title: 'Two kids and a dog', text: 'A brother and sister, maybe sixteen and fourteen, with a skinny shepherd dog on a rope. "The dog stays with us," the girl says. "That\'s the deal. All three or none."', art: {}, choices: ['All three', 'None'] }),
      pick: (S, p, i) => {
        if (i === 1) { fret(S, 1); return E.log(S, 'The kids and their dog walked away. Somebody watched them all the way to the treeline.'); }
        const a = join(S, { cls: 'scavenger', level: 1 }), b = join(S, { cls: 'survivor', level: 1 }); if (a && b) { b.last = a.last; if (E.addRel) E.addRel(S, a, b, 70); }
        if (E.newDog) { const d = E.newDog(S, {}); if (a && E.giveDog) E.giveDog(S, d, a); } S.res.food = Math.max(0, S.res.food - 2);
        calm(S, 1); say(S, 'All three', 'The dog checked every room before it lay down. The kids watched it do it, and only slept once it had.');
      },
    },
  });

  // ---------------- new things that happen down there
  Object.assign(EV, {
    flood: { chance: 1, when: S => S.day > 15 && S.rooms.some(r => r.row >= 2),
      view: S => { const w = best(S, 'engineering'); return { title: 'Water in the lowest level', text: 'The black rain found a crack. There is water on the floor of the lowest level, ankle deep and rising, and it has a sheen on it.', art: {}, choices: [w ? `Pump it and patch the crack (${w.name}, Engineering vs DR 7, 8 scrap)` : 'Patch it', 'Seal off the room until it drains'] }; },
      pick: (S, p, i) => { const r = S.rooms.filter(x => x.row >= 2).sort((a, b) => b.row - a.row)[0]; if (i === 1 || !has(S, 'scrap', 8)) { if (r) r.broken = true; return E.log(S, `The ${D.ROOMS[r.type] ? D.ROOMS[r.type].name : 'room'} is shut until the water drains.`, 'bad'); } S.res.scrap -= 8; const w = best(S, 'engineering'), x = w && check(w, 'engineering', 7); if (x && x.succ) return say(S, 'Patched', `${x.txt}\n\nPumped dry by midnight. The patch is ugly. It holds.`); if (r) r.broken = true; if (w && E.expose) E.expose(S, w, 1, 5, 'the flood'); say(S, 'Still leaking', `${x ? x.txt : ''}\n\nThe patch blew out at dawn. The room is under water and ${w ? w.name : 'whoever was working'} got soaked in it.`); } },
    rats: { chance: 1, when: S => S.day > 8 && S.res.food > 20,
      view: () => ({ title: 'Rats', text: 'Something has been in the grain. Droppings, chewed bags, tiny footprints in the dust. Then somebody sees one: big as a cat, grey, with black at the edges of the eyes.', art: {}, choices: ['Build traps (4 scrap)', 'Poison (it might get into the food)', 'Hunt them by lamp, tonight'] }),
      pick: (S, p, i) => { if (i === 0 && has(S, 'scrap', 4)) { S.res.scrap -= 4; S.res.food = Math.max(0, S.res.food - 3); return E.log(S, 'The traps caught eleven. The stores lost a little first.'); } if (i === 1) { if (Math.random() < .3) { S.res.food = Math.max(0, Math.round(S.res.food * .85)); return say(S, 'Poison', 'The rats died. So did a sixth of the food, because somebody used too much.'); } return E.log(S, 'The poison worked. Nobody wants to eat the bottom sacks anyway.'); } const w = best(S, 'melee'); const v = w && Math.random() < .3; if (v && E.expose) E.expose(S, w, 1, 4, 'a rat bite'); S.res.food = Math.max(0, S.res.food - 5); say(S, 'Rat hunt', `Six people with lamps and shovels, at midnight, shouting. It was the most fun anyone has had in weeks.${v ? ` ${w.name} got bitten.` : ''}`); calm(S, 1); } },
    wedding: { chance: 1, when: S => (S.couples || []).length > 0 && S.day > 30 && !S.wedSeen,
      view: S => { const c = (S.couples || [])[0] || [], a = byId(S, c[0]), b = byId(S, c[1]); return { title: 'A wedding?', text: `${a ? a.name : 'Someone'} and ${b ? b.name : 'someone'} want to get married. Down here. Rings made out of washers, a speech, the works. It would mean a real meal.`, art: {}, choices: ['Yes, and a feast (10 food)', 'Yes, but no feast', 'There is no time for this'] }; },
      pick: (S, p, i) => { S.wedSeen = 1; if (i === 2) { fret(S, 1); return E.log(S, 'No wedding. The couple stopped talking to the leader for a week.'); } if (i === 0 && has(S, 'food', 10)) { S.res.food -= 10; calm(S, 4); order(S, 6); return say(S, 'The wedding', 'Washers for rings. A dress made out of a parachute. Somebody played the harmonica badly and everyone danced anyway. For one night, the world had not ended.'); } calm(S, 2); say(S, 'The wedding', 'A short speech, two washers, and a kiss. People clapped. It counted.'); } },
    quarrel: { chance: 2, when: S => home(S).length >= 6,
      view: (S, p) => { if (!p.a) { const h = home(S).sort(() => Math.random() - .5); p.a = h[0].id; p.b = h[1].id; } const a = byId(S, p.a), b = byId(S, p.b); if (p.t == null) p.t = Math.floor(Math.random() * 6); const T = [['The top bunk', 'a bunk. The top one, by the vent, the only warm spot in the room', 'the bunk'], ['The last coffee', 'the last jar of instant coffee, which one of them found and the other one says they hid', 'the coffee'], ['The good boots', 'a pair of dry boots off a dead runner. They both wear a ten', 'the boots'], ['The radio hour', 'who gets the radio between nine and ten, the only hour there is ever music', 'the radio hour'], ["The dead man's coat", 'the coat of someone who died last week. One of them says it was promised to them', 'the coat'], ['The photo wall', 'a photo on the memorial wall. One of them wants it taken down. The other one put it up', 'the photo']][p.t]; p.thing = T[2]; return { title: T[0], text: `${a.name} and ${b.name} are shouting about ${T[1]}. It has been building for days. Everyone is watching to see what the leader does.`, art: {}, choices: [`Side with ${a.name}`, `Side with ${b.name}`, 'Make them share it'] }; },
      pick: (S, p, i) => { const a = byId(S, p.a), b = byId(S, p.b); if (!a || !b) return; if (i < 2) { const [w, l] = i === 0 ? [a, b] : [b, a]; E.addStress(S, l, 2); if (E.addRel) { E.addRel(S, a, b, -15); const L = E.leader && E.leader(S); if (L) E.addRel(S, l, L, -10); } return E.log(S, `${w.name} got ${p.thing || 'it'}. ${l.name} has not let it go.`); } if (Math.random() < .5) { if (E.addRel) E.addRel(S, a, b, 10); return E.log(S, `${a.name} and ${b.name} share ${p.thing || 'it'} now. Somehow that turned into a friendship.`); } if (E.addRel) E.addRel(S, a, b, -10); E.log(S, `Taking turns lasted two nights. Then it came to blows.`, 'bad'); } },
    digging: { chance: 1, when: S => S.day > 30,
      view: () => ({ title: 'Digging under the floor', text: 'At night, under the lowest floor: scraping. Steady, patient, in no hurry. It stops when you put your ear to the concrete, and starts again when you take it away.', art: {}, choices: ['Break through and see', 'Pour concrete on it (12 scrap)', 'Ignore it'] }),
      pick: (S, p, i) => { if (i === 1 && has(S, 'scrap', 12)) { S.res.scrap -= 12; return E.log(S, 'Fresh concrete over the floor. The scraping stopped. Mostly.'); } if (i === 2) { fret(S, 1); if (Math.random() < .4) S.threat = { groups: ['infected'], known: false }; return E.log(S, 'The scraping went on for a week.'); } if (Math.random() < .5) { S.res.food += 15; S.res.scrap += 10; return say(S, 'An old cellar', 'Under the floor: a sealed cellar from before, dry, full of jars, and a skeleton holding a shovel, who had been trying to get out, not in.'); } const foes = E.pickFoes(['infected'], Math.max(2, Math.ceil(S.day / 30)), 4); const f = foes.length && E.fight(S, home(S).slice(0, 4), foes, { where: 'the lowest level', inside: true }); say(S, 'They were digging up', 'You broke through to them. They had been waiting.', f ? { fight: f } : {}); } },
    voicemail: { chance: 1, when: S => S.day > 20 && home(S).length >= 2,
      view: (S, p) => { if (!p.id) p.id = pick(home(S)).id; const x = byId(S, p.id); return { title: 'A phone rings', text: `A dead phone in the junk pile lights up and plays a voicemail, nobody knows how. It is a woman's voice, saying ${x.name}'s name, telling ${him(x)} to come home for dinner. It is the date from before.`, art: { p: x.sprite }, choices: ['Let it play to the end', 'Smash it'] }; },
      pick: (S, p, i) => { const x = byId(S, p.id); if (!x) return; if (i === 0) { x.stress = Math.max(0, x.stress - 3); return E.log(S, `${x.name} listened to it eleven times, and then asked everyone to please not talk about it.`); } E.addStress(S, x, 3); E.log(S, `${x.name} smashed it ${him(x)}self, and then picked up every piece.`); } },
    airdrop: { chance: 1, when: S => S.day > 25,
      view: () => ({ title: 'A plane', text: 'A plane, low, the first in months. Something drops out of it on a parachute, two miles off, toward the river. Everyone else for miles saw it too.', art: {}, choices: ['Send two runners now, fast (Athletics vs DR 7)', 'Let it go. Everyone will be there'] }),
      pick: (S, p, i) => { if (i === 1) return E.log(S, 'Smoke rose by the river all afternoon. Whatever it was, people fought over it.'); const t = home(S).sort((a, b) => E.pool(b, 'athletics') - E.pool(a, 'athletics')).slice(0, 2); if (!t.length) return; const r = check(t[0], 'athletics', 7); if (r.succ) { S.res.meds += 8; S.res.food += 12; S.res.rounds += 30; return say(S, 'First there', `${r.txt}\n\n${t.map(o => o.name).join(' and ')} got there first: a crate of military rations, medicine and rounds. They ran home with as much as they could carry.`); } const v = t[t.length - 1]; v.hp = Math.max(1, v.hp - 5); say(S, 'Not first', `${r.txt}\n\nThere were already six people at the crate, and they had guns. ${v.name} came home bleeding and empty-handed.`); } },
    rainplants: { chance: 1, when: S => S.day > 40,
      view: () => ({ title: 'Something growing', text: 'Under the vent where the black rain drips in, something has grown overnight: pale stalks, waist high, heavy with fat grey pods. They smell like bread.', art: {}, choices: ['Harvest them. It\'s food', 'Burn them'] }),
      pick: (S, p, i) => { if (i === 1) return E.log(S, 'Burned. The smoke smelled like bread too.'); S.res.food += 14; home(S).slice(0, 4).forEach(o => E.expose && E.expose(S, o, 1, 7, 'the grey pods')); say(S, 'Grey bread', 'They taste fine. Better than fine. Four people ate a lot of them before anyone thought to ask what they were growing in.'); } },
    confession: { chance: 1, when: S => S.day > 20 && home(S).length >= 3,
      view: (S, p) => { if (!p.id) p.id = pick(home(S)).id; const x = byId(S, p.id), L = E.life ? E.life(x) : {}; return { title: `${x.name} needs to talk`, text: `${x.name} asks to talk to the leader, alone. "Before all this, ${L.trauma ? 'there was something. ' : ''}I left someone. Back in ${L.from || 'the city'}. I could have gone back for them, and I didn't. Everybody here thinks I'm a good person. I need somebody to know I'm not."`, art: { p: x.sprite }, choices: ['"You are now."', '"I know. I don\'t care."', 'Tell everyone, so there are no secrets'] }; },
      pick: (S, p, i) => { const x = byId(S, p.id); if (!x) return; if (i === 0) { x.stress = Math.max(0, x.stress - 4); return E.log(S, `${x.name} slept through the night for the first time in weeks.`); } if (i === 1) { x.stress = Math.max(0, x.stress - 1); return E.log(S, `${x.name} laughed, the bad kind of laugh, and went back to work.`); } order(S, 3); E.addStress(S, x, 5); home(S).forEach(o => { if (o !== x && E.addRel) E.addRel(S, x, o, -8); }); E.log(S, `Now everyone knows what ${x.name} did. Nobody says anything. That is worse.`, 'bad'); } },
    still: { chance: 1, when: S => S.day > 15 && S.res.food > 25,
      view: () => ({ title: 'A still', text: 'Someone has built a still behind the generator out of a pressure cooker and copper pipe. It is making something clear and terrible, from the potato peels.', art: {}, choices: ['Allow it. People need something', 'Allow it, rationed by the leader', 'Smash it'] }),
      pick: (S, p, i) => { if (i === 2) { order(S, 2); fret(S, 1); return E.log(S, 'The still is scrap now. Everyone knows who smashed it.'); } S.res.food -= 4; S.res.fuel = Math.max(0, S.res.fuel - 2); if (i === 0) { calm(S, 3); order(S, -6); return say(S, 'Moonshine', 'A loud night. A fist fight, two songs, one proposal, one apology. Most people say it was worth it.'); } calm(S, 2); order(S, 2); E.log(S, 'One cup each, Saturdays, poured by the leader. It is a ritual now.'); } },
    hungerstrike: { chance: 1, when: S => S.day > 20 && (S.laws || []).length > 0 && home(S).length >= 4,
      view: (S, p) => { if (!p.id) { const L = E.leader && E.leader(S), pool = home(S).filter(o => o !== L); p.id = pick(pool.length ? pool : home(S)).id; } const x = byId(S, p.id); return { title: `${x.name} won't eat`, text: `${x.name} has stopped eating, in protest of the leader's laws. ${He(x)} sits in the Common Room at every meal with an empty plate in front of ${him(x)}. People are starting to sit with ${him(x)}.`, art: { p: x.sprite }, choices: ['Repeal the newest law', 'Let ' + x.name + ' starve if ' + he(x) + ' wants', 'Talk to ' + him(x) + ' (Negotiation vs DR 8)'] }; },
      pick: (S, p, i) => { const x = byId(S, p.id); if (!x) return; if (i === 0) { (S.laws || []).pop(); order(S, -4); return E.log(S, `The law is gone. ${x.name} ate, slowly, in front of everyone.`); } if (i === 1) { x.hunger = (x.hunger || 0) + 2; order(S, -6); return E.log(S, `${x.name} kept it up for nine days and collapsed. Half the shelter blames the leader.`, 'bad'); } const w = (E.leader && E.leader(S)) || best(S, 'negotiation'); const r = check(w, 'negotiation', 8); if (r.succ) return say(S, 'Talked down', `${r.txt}\n\n${w.name} and ${x.name} talked until four in the morning. ${x.name} ate breakfast.`); order(S, -3); say(S, 'Not talked down', `${r.txt}\n\nIt made it worse.`); } },
    flare: { chance: 1, when: S => S.day > 12,
      view: () => ({ title: 'A flare', text: 'A red flare goes up from the hills to the east, a mile out. Then another. Someone is in trouble, or someone wants you to think so.', art: {}, choices: ['Send a team to look (Survival vs DR 7)', 'Stay in'] }),
      pick: (S, p, i) => { if (i === 1) return E.log(S, 'No more flares came up. Nobody slept well.'); const t = home(S).slice(0, 3), w = best(S, 'survival'); if (!w) return; const r = check(w, 'survival', 7); if (r.succ && beds(S, 1)) { const n = join(S, {}); return say(S, 'Someone in trouble', `${r.txt}\n\nA survivor with a broken leg in a ravine, three flares left. ${n ? n.name : 'They'} cried the whole way back.`); } const foes = E.pickFoes(['human'], Math.max(2, Math.ceil(S.day / 30)), 3); const f = foes.length && E.fight(S, t, foes, { where: 'the hills', canFlee: true }); say(S, 'A trap', `${r.txt}\n\nThe flares were bait.`, f ? { fight: f } : {}); } },
    gamble: { chance: 1, when: S => home(S).length >= 5 && S.day > 10,
      view: () => ({ title: 'Cards for rations', text: 'A poker game has started in the Bunks, for rations. Some people are eating very well. Some people have not eaten in two days and are still playing.', art: {}, choices: ['Ban it', 'Allow it, with a limit', 'Leave it alone'] }),
      pick: (S, p, i) => { if (i === 0) { order(S, 3); fret(S, 1); return E.log(S, 'Gambling is banned. The game moved somewhere else.'); } if (i === 1) { calm(S, 1); return E.log(S, 'One ration a hand, five hands a night. It works, more or less.'); } const h = home(S); const v = pick(h); if (v) { v.hunger = (v.hunger || 0) + 1; } order(S, -4); E.log(S, `${v ? v.name : 'Someone'} lost everything at cards and is not eating. There has been a fight about it.`, 'bad'); } },
    radiosong: { chance: 1, when: S => S.rooms.some(r => r.type === 'radio') && S.day > 10,
      view: () => ({ title: 'Music', text: 'The radio, scanning static, lands on music. Real music, an old song, live, someone playing guitar into a microphone somewhere. Between songs he says "If anyone is out there, this one\'s for you."', art: {}, choices: ['Turn it up for everyone', 'Answer him'] }),
      pick: (S, p, i) => { if (i === 0) { calm(S, 2); return E.log(S, 'The whole shelter listened. Somebody knew the words.', 'good'); } calm(S, 1); if (Math.random() < .5) { S.noise = (S.noise || 0) + .3; return say(S, 'He answered', '"I hear you," he said. "Where are you?" Somebody almost told him. Somebody else pulled the plug.'); } S.radio = (S.radio || 0) + 50; say(S, 'He answered', 'He told you where the good water is, and that the bridge is down. Then he played one more song, for you, by name.'); } },
    deserter: { chance: 1, when: S => S.day > 15 && S.rooms.some(r => r.type === 'gate' && E.workers(S, r).length),
      view: (S, p) => { const g = gateGuard(S); p.id = g && g.id; return { title: 'Asleep on watch', text: `${g ? g.name : 'The watch'} fell asleep on the Gate last night. Nothing came. This time. Everyone knows, and everyone is waiting to see what happens.`, art: g ? { p: g.sprite } : {}, choices: ['Extra shifts for a week', 'Public warning', 'Let it go'] }; },
      pick: (S, p, i) => { const g = byId(S, p.id); if (!g) return; if (i === 0) { g.exh = (g.exh || 0) + 2; order(S, 3); return E.log(S, `${g.name} works the Gate double for a week. ${He(g)} hasn't complained.`); } if (i === 1) { E.addStress(S, g, 3); order(S, 4); return E.log(S, `${g.name} stood in front of everyone and was told. Nobody has slept on watch since.`); } order(S, -4); E.log(S, `Nothing happened to ${g.name}. People noticed that, too.`); } },
    escape: { chance: 1, when: S => S.day > 40 && home(S).length >= 8,
      view: (S, p) => { if (!p.ids) p.ids = home(S).sort(() => Math.random() - .5).slice(0, 3).map(o => o.id); const ppl = p.ids.map(id => byId(S, id)).filter(Boolean); return { title: 'A plan to leave', text: `${ppl.map(o => o.name).join(', ')} have been planning to leave for the coast. There are supposed to be boats. They want a share of the stores to go with.`, art: {}, choices: ['Let them go, with a fair share', 'Let them go with nothing', 'Talk them out of it (Negotiation vs DR 8)'] }; },
      pick: (S, p, i) => { const ppl = p.ids.map(id => byId(S, id)).filter(o => o && o.alive); if (i === 2) { const w = (E.leader && E.leader(S)) || best(S, 'negotiation'); const r = w && check(w, 'negotiation', 8); if (r && r.succ) { ppl.forEach(o => { o.stress = Math.max(0, o.stress - 2); }); return say(S, 'They stay', `${r.txt}\n\nThe boats are a rumor, ${w.name} says. The shelter is real. They stay, for now.`); } } const share = i === 0 ? ppl.length * 5 : 0; S.res.food = Math.max(0, S.res.food - share); S.res.water = Math.max(0, S.res.water - share); ppl.forEach(o => E.depart(S, o, 'Left for the coast. Nobody heard from them again.')); say(S, 'They left', `${ppl.map(o => o.name).join(', ')} climbed the ladder at dawn${i === 0 ? ' with full packs' : ' with nothing'}. They did not look back. Some nights people talk about whether they made it.`); } },
    photo: { chance: 1, uncanny: 1, when: S => S.day > 35,
      view: () => ({ title: 'An old photograph', text: 'Behind a loose panel in the Common Room: a photograph of this shelter, these rooms, full of people. The date on the back is next year. One of the faces is very clearly the leader.', art: {}, choices: ['Burn it', 'Pin it on the wall'] }),
      pick: (S, p, i) => { if (i === 0) { fret(S, 1); return E.log(S, 'Burned. Nobody can stop thinking about it anyway.'); } order(S, 3); E.log(S, 'The photo is on the wall. People say it means they make it. People stare at it a lot.'); } },
    kitchenrevolt: { chance: 1, when: S => S.rooms.some(r => r.type === 'kitchen') && S.res.food > 30 && home(S).length >= 8,
      view: () => ({ title: 'The kitchen crew', text: 'The kitchen crew has stopped cooking. They want an extra half ration for the people who cook. "We stand over food all day and go to bed hungry. You try it."', art: {}, choices: ['Give them the half ration', 'Swap the crew out', 'Cook yourself, tonight'] }),
      pick: (S, p, i) => { if (i === 0) { S.res.food -= 6; order(S, -2); return E.log(S, 'The kitchen crew eats a little more. The food is a little better.'); } if (i === 1) { order(S, 3); fret(S, 1); return E.log(S, 'New cooks. The food got worse and nobody complains out loud.'); } const L = E.leader && E.leader(S); order(S, 5); E.log(S, `${L ? L.name : 'The leader'} cooked dinner for everybody. It was awful. The kitchen crew went back to work the next day, laughing.`); } },
    sickdog: { chance: 1, when: S => E.dogs && E.dogs(S).some(d => d.alive && !d.pup),
      view: (S, p) => { const d = E.dogs(S).find(x => x.alive && !x.pup); p.dog = d && d.name; return { title: `${p.dog} won't eat`, text: `${p.dog} has stopped eating and lies by the hatch, panting, eyes cloudy. Maybe it is just old age. Maybe it drank the rain.`, art: {}, choices: ['Treat the dog (2 Med supplies)', 'Watch and wait'] }; },
      pick: (S, p, i) => { if (i === 0 && has(S, 'meds', 2)) { S.res.meds -= 2; return E.log(S, `${p.dog} ate a little on the third day. Everyone cheered, which confused ${p.dog}.`, 'good'); } fret(S, 1); if (Math.random() < .5) return E.log(S, `${p.dog} pulled through on ${'its'} own.`); const d = E.dogs(S).find(x => x.name === p.dog); if (d) { d.hp = 0; d.alive = false; S.memorial.push({ name: d.name, dog: true, day: S.day, why: 'Got sick and did not get better.' }); } say(S, `${p.dog}`, `${p.dog} died in the night, by the hatch, where ${p.dog} always waited for the runs to come home.`); } },
  });

  // visitors share the hatch's spacing with the other arrivals
  const ok0 = E.evOk;
  E.evOk = (S, k) => { if (GATE.includes(k)) { if (S.day - (S.doorLast ?? -99) < 12) return false; if ((S.evN || {})[k] >= 1) return false; }
    if (['escape', 'rainplants', 'wedding', 'photo', 'hungerstrike'].includes(k) && (S.evN || {})[k] >= 1) return false;
    if (['digging', 'flood', 'airdrop', 'flare', 'still', 'gamble', 'kitchenrevolt', 'confession', 'voicemail'].includes(k) && (S.evN || {})[k] >= 2) return false; return ok0 ? ok0(S, k) : true; };
  const mk0 = E.evMark; E.evMark = (S, k) => { if (mk0) mk0(S, k); if (GATE.includes(k)) S.doorLast = S.day; };
})();

// ===== Balance round 5: with many more events in the deck, the knock at the hatch keeps its old share
(() => { const EV = globalThis.SHELTER_EVENTS; EV.gatecomer.chance = 7; if (EV.refugees) EV.refugees.chance = Math.max(EV.refugees.chance || 1, 2); })();

// ===== Training focus (Buddy 2026-11-19): pick what each person drills in the Training Yard.
// CANON allocation is kept: each level gives priority x level points, capped at Level + 1. Training moves the chosen skill to the
// front of the person's list, so after a few days of drills their points are re-spent with that skill first.
(() => {
  const E = globalThis.ShelterEngine, D = globalThis.SHELTER_DATA, EV = globalThis.SHELTER_EVENTS;
  const FOCUS = ['melee', 'ranged', 'athletics', 'dodge', 'block', 'stealth', 'medicine', 'engineering', 'survival', 'analysis', 'insight', 'negotiation', 'intimidation'];
  const skN = s => (D.SKILL_NAME && D.SKILL_NAME[s]) || s[0].toUpperCase() + s.slice(1);
  const catOf = s => Object.keys(D.SKILLS).find(c => D.SKILLS[c].includes(s));
  E.FOCUS = FOCUS;
  E.focusName = p => (p.focus ? skN(p.focus) : 'general fitness (XP only)');
  E.nextFocus = p => { const i = p.focus ? FOCUS.indexOf(p.focus) : -1; p.focus = i + 1 < FOCUS.length ? FOCUS[i + 1] : null; p.fdays = 0; };
  const ed0 = E.endDay;
  E.endDay = S => {
    const d0 = S.day, r = ed0(S); if (S.day === d0 || S.over) return r;
    S.rooms.filter(x => x.type === 'training' && !x.broken).forEach(room => {
      E.workers(S, room).forEach(p => {
        if (!p.focus || p.damned) return;
        p.fdays = (p.fdays || 0) + 1;
        if (p.fdays < Math.max(2, 5 - room.tier)) return;
        p.fdays = 0;
        const cat = catOf(p.focus), list = p.pref.filter(s => catOf(s) === cat);
        if (list[0] === p.focus) return; // already their first skill in that group
        const was = p.skills[p.focus] || 0, hp0 = E.maxHp(p);
        p.pref = [p.focus, ...p.pref.filter(s => s !== p.focus)];
        E.allocate(p); p.hp = Math.min(E.maxHp(p), p.hp + Math.max(0, E.maxHp(p) - hp0));
        const now = p.skills[p.focus] || 0;
        E.log(S, now > was ? `Drills paid off: ${p.name}'s ${skN(p.focus)} went from ${was} to ${now}. Other ${cat} skills gave up the points.` : `${p.name} has drilled ${skN(p.focus)} as far as Level ${p.level} allows. More levels, more room to grow.`, 'good');
      });
    });
    return r;
  };
  // the room says what it does now
  D.ROOMS.training.desc = 'Workers here level up about twice as fast. Click a person in the Yard to choose what they drill: every few days their skill points shift toward it (up to Level + 1).';
})();

// ===== Critic fixes, round 5 (Buddy 2026-11-19, "fix all"): results right after choices, raids as a scene,
// varied raid warnings with a scouting roll, a harder back half of the year, capped log lines, Cosmic Crits in
// investigations, a last-survivor ending, and a Training Yard tip.
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.humans(S).filter(o => !o.away && !o.sealed && !o.damned);
  const skN = s => (D.SKILL_NAME && D.SKILL_NAME[s]) || s[0].toUpperCase() + s.slice(1);

  // ---------- the log: no line more than 8 times a run, and never the same line two days running
  E.logOk = (S, t) => { t = String(t || ''); if (t.length > 160 || !S.day) return true; S.logN = S.logN || {}; S.logDay = S.logDay || {}; const n = S.logN[t] || 0, last = S.logDay[t] ?? -99; if (n >= 8 || (S.day - last === 1)) return false; S.logN[t] = n + 1; S.logDay[t] = S.day; return true; };
  const capLog = S => { return;
    if (!S.log || !S.log.length) return;
    S.logN = S.logN || {}; S.logDay = S.logDay || {};
    S.log = S.log.filter(l => {
      if (l.seen4) return true;
      const t = String(l.t || ''); if (t.length > 160) { l.seen4 = 1; return true; }
      const n = S.logN[t] || 0, last = S.logDay[t] ?? -99;
      if (n >= 8 || (S.day - last <= 1 && S.day !== last)) return false;
      S.logN[t] = n + 1; S.logDay[t] = S.day; l.seen4 = 1; return true;
    });
  };

  // ---------- raid card first, with what happened, then the bodies
  const raidFirst = S => {
    const ri = S.queue.findIndex(q => q.k === 'raid'), bi = S.queue.findIndex(q => q.k === 'body');
    if (ri > 0 && bi >= 0 && bi < ri) { const [r] = S.queue.splice(ri, 1); S.queue.splice(bi, 0, r); }
  };
  const rv0 = EV.raid.view;
  EV.raid.view = (S, p) => {
    const v = rv0(S, p), fs = p.fights || [];
    const dead = [...new Set(fs.flatMap(f => f.dead || []))], hurt = [...new Set(fs.flatMap(f => f.hurt || []))].filter(n => !dead.includes(n));
    const foes = (p.foes || []).length, where = [...new Set(fs.map(f => f.where).filter(Boolean))];
    const lines = [];
    if (where.length) lines.push(`They fought at ${where.length > 3 ? `${where.slice(0, 2).join(', ')} and ${where.length - 2} more rooms` : where.join(', then ')}.`);
    if (foes) lines.push(`${foes} came.`);
    lines.push(dead.length ? `${dead.join(', ')} ${dead.length > 1 ? 'did' : 'did'} not live to see the morning.` : 'Nobody died.');
    if (hurt.length) lines.push(`${hurt.join(', ')} ${hurt.length > 1 ? 'are' : 'is'} hurt.`);
    if (!p.v4) p.v4 = pick(['In the morning there was a lot of cleaning up to do, and nobody talked while they did it.', 'Somebody counted the shell casings afterward, just to have something to count.', 'The Gate is dented in three new places. Somebody painted a tally mark by each one.', 'Nobody slept. At dawn somebody made coffee from the last of the grounds, and everybody drank it standing up.', 'The kids, if there are any, were told it was thunder. They know it wasn\'t.']);
    v.text = `${v.text}\n\n${lines.join(' ')}\n\n${p.v4}`;
    return v;
  };

  // ---------- raid warnings: written per enemy, with a scouting roll
  const WARN = {
    human: ['Armed people on the road. Somebody saw headlights stop at the bend, and nobody got out while they were watching.', 'Smoke from a campfire on the ridge, where nobody should be. A truck, maybe two. Someone up there is watching the hatch through binoculars.', 'A raider stood in the road at noon and waved, just to let you know. Tonight, he means.', 'The dog barked at the road for an hour. Then the watch saw them: men with rifles, moving between the cars.', 'Somebody left a dead crow on the hatch with a number painted on it. It is the number of people inside. They will come tonight.', 'Engines, far off, getting closer, then stopping. Raiders always stop before they come in on foot.'],
    machine: ['Something tall is moving along the ridge, stopping, scanning, moving again. Its lights are the wrong color.', 'The radio is full of clicking. The machines talk to each other before they hunt.', 'Tracks in the mud this morning, not boots, not paws. Treads, and something with too many legs.', 'A drone hung over the hatch for twenty minutes at dawn, then went back the way it came. Tonight, the rest come.', 'The lights in the old substation came on by themselves. Machines are waking up out there.', 'The watch heard servos in the rain. Lots of them.'],
    other: ['Infected are gathering outside. More every hour. They stand facing the hatch, swaying.', 'The rain smells like rot. The pack that hunts the creek is coming up the hill.', 'Something big has been circling the shelter all day, out of sight, breaking branches.', 'The birds left all at once this afternoon. Every one of them.', 'Scratching at the vent covers, testing each one, patient.', 'A low moaning from the treeline that does not stop for breath. There are a lot of them.'],
  };
  const tv0 = EV.threat.view;
  EV.threat.view = (S, p) => {
    const v = tv0(S, p), t = S.threat; if (!t) return v;
    const key = t.groups.includes('human') ? 'human' : t.groups.includes('machine') ? 'machine' : 'other';
    if (p.w == null) { S.warnI = S.warnI || {}; p.w = (S.warnI[key] = ((S.warnI[key] ?? -1) + 1) % WARN[key].length); }
    const sc = home(S).sort((a, b) => E.pool(b, 'stealth') - E.pool(a, 'stealth'))[0]; p.sc = sc && sc.id;
    v.text = `${WARN[key][p.w]}\n\nYou have the day to get ready.${S.res.rounds < 10 ? ' The rounds box is nearly empty.' : ''}`;
    if (sc && !S.stayed && v.choices.length === 3) v.choices.splice(2, 0, `Send ${sc.name} to scout and set an ambush (Stealth ${Math.max(1, E.pool(sc, 'stealth'))} dice vs DR 7)`);
    return v;
  };
  const tp0 = EV.threat.pick;
  EV.threat.pick = (S, p, i) => {
    if (!S.threat) return;
    const scout = p.sc != null && i === 2;
    if (!scout) return tp0(S, p, i > 2 ? i - 1 : i);
    const x = S.people.find(o => o.id === p.sc); if (!x) return;
    const r = E.roll(Math.max(1, E.pool(x, 'stealth')), 7), dice = `${x.name}, Stealth: ${r.dice.length} dice vs DR 7, rolled ${r.dice.join(' ')}. ${r.succ} success${r.succ === 1 ? '' : 'es'}${r.crit ? ', Cosmic Crit' : ''}.`;
    if (r.crit) { S.threat = null; return E.say(S, 'The ambush', `${dice}\n\n${x.name} found where they were camped and set fire to it before dark. Whatever was coming is not coming any more.`); }
    if (r.succ) { S.ambush = 1; return E.say(S, 'The ambush', `${dice}\n\n${x.name} came back at dusk with a count and a plan: they will come by the culvert. Traps are set there now. Fewer of them will reach the Gate.`); }
    x.hp = Math.max(1, x.hp - 4); E.addStress(S, x, 2); E.say(S, 'Spotted', `${dice}\n\n${x.name} was seen. ${x.name} made it back, bleeding, and they know you are expecting them now.`);
  };
  const pf0 = E.pickFoes;
  let S1 = null;
  E.pickFoes = (g, l, b, m) => pf0(g, l, S1 && S1.ambush ? Math.max(2, Math.round(b * .7)) : b, m);

  // ---------- a harder back half of the year: the soil goes bad, and the shelter needs upkeep
  const d1 = E.dif;
  E.dif = S => { const d = d1(S); if (!S || !S.day || S.day <= 200) return d; return Object.assign({}, d, { yield: d.yield * .88 }); };
  const upkeep = S => {
    if (S.day < 120 || S.day % 7) return;
    const n = S.rooms.filter(r => r.type !== 'gate').length, cost = Math.ceil(n * (S.day > 240 ? 1.2 : .8));
    if (S.res.scrap >= cost) { S.res.scrap -= cost; E.log(S, `Weekly repairs: ${cost} scrap for seals, wiring and patches.`); return; }
    S.res.scrap = 0; const r = pick(S.rooms.filter(x => x.type !== 'gate' && !x.broken)); if (r) { r.broken = true; E.log(S, `No scrap for repairs this week. The ${(D.ROOMS[r.type] || {}).name || 'room'} broke down.`, 'bad'); }
  };

  // ---------- Cosmic Crits in the investigations
  if (EV.crime_minv) {
    const mp0 = EV.crime_minv.pick;
    EV.crime_minv.pick = (S, p, i) => {
      const c = S.murder, k = c && S.people.find(o => o.id === c.id && o.alive);
      if (k && p.ls && i < p.ls.length && Math.random() < .06) {
        c.used.push(p.ls[i]); const keep = c.sus.filter(id => id !== k.id && S.people.some(o => o.id === id && o.alive)); c.sus = [k.id].concat(keep.length ? [pick(keep)] : []).sort(() => Math.random() - .5);
        return E.say(S, 'Cosmic Crit', `The dice come up 1 and 10 together. Everything lines up at once: the watch log, the scratch on a forearm, the knife in the vent.\n\nIt is one of two people now: ${c.sus.map(id => S.people.find(o => o.id === id).name).join(' or ')}.`);
      }
      return mp0(S, p, i);
    };
  }

  // ---------- the last survivor does not stay long
  const lastOne = S => {
    const h = E.humans(S).filter(o => !o.away);
    if (h.length !== 1 || E.humans(S).length !== 1) { S.alone = 0; return; }
    S.alone = (S.alone || 0) + 1;
    if (S.alone === 3) { const x = h[0]; S.queue.push({ k: 'note', p: { title: 'Alone', text: `For three days ${x.name} kept the routine: the Gate, the filter, the beds that nobody sleeps in. On the fourth morning ${x.name} wrote every name on the Wall again, neatly, climbed the ladder, and left the hatch open behind them.`, art: { p: x.sprite } } }); E.depart(S, x, 'The last one. Climbed out and did not come back.'); S.over = true; }
  };

  // ---------- a tip the first time a Training Yard is built
  const b0 = E.build;
  E.build = (S, type, slot) => { const r = b0(S, type, slot); if (r && type === 'training' && !S.trainTip) { S.trainTip = 1; S.queue.push({ k: 'note', p: { title: 'The Training Yard', text: 'Anyone working here levels up about twice as fast.\n\nClick someone in the Yard and press "Training" to pick what they drill: Melee, Ranged, Medicine, Insight and more. Every few days their skill points shift toward it, up to Level + 1.', art: {} } }); } return r; };

  // ---------- results right after the choice that caused them
  const dc0 = E.decide;
  E.decide = (S, i) => {
    S1 = S; const before = new Set(S.queue.slice(1)), r = dc0(S, i);
    const added = S.queue.filter(q => !before.has(q) && q.k === 'note');
    if (added.length) S.queue = added.concat(S.queue.filter(q => !added.includes(q)));
    raidFirst(S); capLog(S); return r;
  };
  const ed0 = E.endDay;
  E.endDay = S => {
    S1 = S; const d0 = S.day, r = ed0(S); S.ambush = 0;
    if (S.day !== d0 && !S.over) { upkeep(S); lastOne(S); }
    raidFirst(S); capLog(S); return r;
  };
})();

// ===== Bug-run variety (Buddy 2026-11-19, "do a bug run"): the cards that came back 5 to 15 times a run now have
// several versions each, used in turn so the same words don't come back until all the others have been seen.
(() => {
  const EV = globalThis.SHELTER_EVENTS;
  const turn = (S, key, n) => { S.vary7 = S.vary7 || {}; const u = S.vary7[key] = S.vary7[key] || []; let f = []; for (let i = 0; i < n; i++) if (!u.includes(i)) f.push(i); if (!f.length) { S.vary7[key] = []; f = Array.from({ length: n }, (x, i) => i); } const i = f[Math.floor(Math.random() * f.length)]; S.vary7[key].push(i); return i; };
  const vary = (key, list) => {
    if (!EV[key]) return;
    const v0 = EV[key].view;
    EV[key].view = (S, p, E) => { const v = v0(S, p, E); if (p.v7 == null) p.v7 = turn(S, key, list.length); const t = list[p.v7]; v.text = typeof t === 'function' ? t(S, p, v) : t; return v; };
  };
  const per = (S, id) => S.people.find(o => o.id === id);
  const he = x => (x && x.he === 'he' ? 'he' : 'she'), He = x => (x && x.he === 'he' ? 'He' : 'She'), him = x => (x && x.he === 'he' ? 'him' : 'her');
  vary('found_survivors', [
    'The team found people holed up, scared and armed. One of them asks to come along.',
    'Behind a false wall in the stockroom: someone who has been living on ketchup packets for a month. They ask, very politely, if they can come with you.',
    'Someone on a rooftop waved a white towel until the team looked up. They have a rope, a crossbow and nobody left.',
    'Someone was locked in a walk-in freezer, from the outside. They say they will explain on the way, if the team takes them.',
    'Somebody followed the team for six blocks before they noticed. When they did, the stranger held up both hands and said "I can carry things."',
    'In the back of a bus, under the seats: a survivor with a broken arm and a lot of ammunition. "Fair trade?"',
    'Someone in a deckchair on a car roof, reading, a shotgun across their knees. "Took you long enough," they say.',
  ]);
  vary('caravan', [
    'A caravan stops at the hatch. Food for rounds, no questions.',
    'Three carts pulled by people, not horses. The lead trader wears a gas mask and a wedding dress. Business as usual.',
    'Mule bells in the rain, then a knock: traders, the same family as last time, one fewer of them.',
    'A truck with its windows welded shut and a slot cut in the door. Goods come out of the slot. Rounds go in.',
    'Two brothers with a shopping trolley each, arguing about prices with each other before you have said a word.',
    'A caravan, guarded by people with dogs in muzzles. The dogs never stop looking at your hatch.',
  ]);
  vary('cleared', [
    (S, p) => { const x = per(S, p.id); return `The wait is over. ${He(x)} woke up hungry for breakfast, not for anyone in the room. ${He(x)} stays at 32, and the next bite starts all of this again.`; },
    (S, p) => { const x = per(S, p.id); return `${x ? x.name : 'They'} sat up at dawn and asked what everyone was staring at. Still ${him(x)}self. Still at 32. Nobody has stopped watching ${him(x)} eat.`; },
    (S, p) => { const x = per(S, p.id); return `The fever broke in the night. ${x ? x.name : 'They'} asked for water and a joke, in that order. The meter stays full, and everyone knows it.`; },
    (S, p) => { const x = per(S, p.id); return `${He(x)} opened ${x && x.he === 'he' ? 'his' : 'her'} eyes and they were the right color. Somebody laughed out loud, then stopped, embarrassed. 32 is still 32.`; },
    (S, p) => { const x = per(S, p.id); return `Morning, and ${x ? x.name : 'they'} is still ${x ? x.name : 'themself'}. ${He(x)} won't talk about what ${he(x)} dreamed.`; },
  ]);
  vary('genfail', [
    'Something in the generator is about to go. A fix now costs scrap. Waiting costs more.',
    'The generator has a new sound, a tick under the hum, like a clock that wants you to know it is counting.',
    'Black smoke from the generator exhaust, then clean, then black again. The engineer says "soon" and doesn\'t say soon what.',
    'A bearing is screaming in the generator. You can feel it in your teeth all the way up in the Bunks.',
    'The generator stalled twice last night and caught both times. The third time, it may not.',
  ]);
  vary('drone', [
    'It hovers, looks at you with one glass eye, and tilts as if listening.',
    'A little drone with a cracked propeller sits on the hatch like a bird, blinking a red light at the porthole.',
    'A drone hangs over the vent shaft, very still, lowering a thin wire with a microphone on the end.',
    'Two drones today. They fly in a slow circle around the hatch, then land side by side and switch off, waiting.',
    'A drone with a child\'s drawing taped to it: a house, a sun, a stick family. It lands and does not leave.',
  ]);
  vary('milestone', [
    (S, p, v) => v.text,
    () => 'Somebody is painting the shelter\'s day count on walls in town now. People out there are keeping score of you. It brought something with it.',
    () => 'A runner from another group left a bag at the hatch with a note: "For the ones still counting." Somebody out there has been watching, kindly for once.',
    () => 'The radio picked up your own shelter mentioned on another frequency, as a rumor, as a place that is still holding. That kind of word brings things.',
  ]);
  vary('hoarder', [
    (S, p, v) => v.text,
    () => 'A woman on the radio, very calm, says she has a box of antibiotics from a pharmacy that burned. She wants 40 rounds left on the bridge, and she will be watching.',
    () => 'A boy\'s voice on the radio, trying to sound older: "I got medicine. Real stuff. Forty rounds. Bridge. Don\'t try nothing."',
    () => 'A man who says he was a vet offers antibiotics, "the same as the human ones, I promise". 40 rounds, left on the bridge, no faces.',
  ]);
  vary('signal', [
    (S, p, v) => v.text,
    () => 'A voice on the radio, shaking, gives your street name and says they can see your lamp from where they are hiding. They ask if they can come.',
    () => 'Morse on the radio, slow and careful, spelling out HELP and then your street, then HELP again.',
    () => 'A woman on the radio says she has walked three days toward the signal from your antenna. She is very close now. She asks you not to shoot.',
  ]);
})();

// ---------- Critic round 6 (2026-11-20, invented for DB's review): say why output drops, make runs worth it,
// rooms unlock as the shelter grows, raiders can hit first, invented shop names on the real streets.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  E.quietRunLog = true; // survival.js writes the "came back from" line, so the engine doesn't write a second one

  // --- why a room makes less than it should
  E.lowWhy = (S, r, short) => {
    const def = D.ROOMS[r.type]; if (!def || !def.res) return [];
    const out = [], ws = E.workers(S, r), add = (s, l) => out.push(short ? s : l);
    if (r.broken) add('broken', `it is broken, repair it for ${E.repairCost(r)} scrap`);
    const inc = (S.incidents || []).find(i => i.room === r.id); if (inc) add(inc.type, `${E.INCIDENTS[inc.type].n.replace('!', '').toLowerCase()} is not dealt with yet`);
    if (!ws.length) add('empty', 'nobody works here');
    const hung = ws.filter(p => p.hunger >= 2).length; if (hung) add('hungry workers', `${hung} of ${ws.length} ${ws.length > 1 ? 'workers are' : 'worker is'} too hungry to work properly (half output each)`);
    const dn = ws.filter(p => p.hp <= 0).length; if (dn) add('workers down', `${dn} ${dn > 1 ? 'workers are' : 'worker is'} down and can't work`);
    if (r.mold) add('mold', `black mold is costing ${Math.round((1 - E.moldPenalty(r)) * 100)}% (burn it out for 2 fuel)`);
    if (def.power && E.blackout(S) && !E.powerOk(S, r)) add('no power', 'not enough power, so it runs at half');
    if (S.lockdown && r.type !== 'gate') add('lockdown', 'lockdown halves all work');
    const om = E.orderMult(S); if (om < .95) add('low Order', `Order is low (${Math.round(S.order)}), so everyone works slower`);
    if (E.fearMult && E.fearMult(S, r) < 1) add('fear', 'someone here is afraid of a Damned co-worker');
    return out;
  };
  E.resWhy = (S, k) => {
    if (k !== 'food' && k !== 'water') return '';
    const bo = E.blackout(S), rs = S.rooms.filter(r => (D.ROOMS[r.type] || {}).res === k);
    const parts = rs.map(r => { const w = E.lowWhy(S, r, true); return `${D.ROOMS[r.type].name} +${E.outputOf(S, r, bo)}${w.length ? ` (${w.join(', ')})` : ''}`; });
    const need = E.needs(S)[k];
    return `Made each day: ${parts.join('; ') || 'nothing'}. Eaten each day: ${Math.round(need * 10) / 10}.`;
  };

  // --- a card the day a food or water room stops
  EV.prodstop = {
    view: (S, p) => {
      const r = S.rooms.find(x => x.id === p.room); if (!r) return { title: 'Back to work', text: 'It sorted itself out.', art: {}, choices: ['Good'] };
      const rk = D.ROOMS[r.type].res, name = D.ROOMS[r.type].name, res = D.RES_NAME[rk].toLowerCase(), need = E.needs(S)[rk] || 1, net = ((E.forecast(S)[rk]) || 0) - need, left = net < 0 ? Math.floor((S.res[rk] || 0) / -net) : 999;
      const why = E.lowWhy(S, r), cost = E.repairCost(r);
      p.fix = r.broken ? 'repair' : r.mold ? 'burn' : null;
      const ch = p.fix === 'repair' ? [`${S.res.scrap < cost ? '~' : ''}Repair it now (${cost} scrap)`, 'Later'] : p.fix === 'burn' ? [`${S.res.fuel < 2 ? '~' : ''}Burn out the mold (2 fuel)`, 'Later'] : ['Understood'];
      const txt = why.slice(0, 3).join('; ');
      return { title: `The ${name} ${/s$/.test(name) ? 'have' : 'has'} stopped`, text: `The ${name} made almost no ${res} today.${txt ? ` ${txt[0].toUpperCase()}${txt.slice(1)}.` : ''}\n\n${left < 1 ? `There is no ${res} left in the stores.` : left >= 999 ? `The other rooms still cover what people ${res === 'water' ? 'drink' : 'eat'}, for now.` : `At this rate the ${res} in the stores lasts about ${left} day${left === 1 ? '' : 's'}.`}`, art: {}, choices: ch };
    },
    pick: (S, p, i) => { if (i !== 0 || !p.fix) return; const r = S.rooms.find(x => x.id === p.room); if (!r) return; if (p.fix === 'repair' && E.repair(S, r)) E.log(S, `Repaired the ${D.ROOMS[r.type].name}.`, 'good'); if (p.fix === 'burn' && E.burnMold && E.burnMold(S, r)) E.log(S, `Burned the mold out of the ${D.ROOMS[r.type].name}.`, 'good'); },
  };
  const prodCheck = S => {
    if (S.day < 2) return; const bo = E.blackout(S);
    S.rooms.forEach(r => {
      const def = D.ROOMS[r.type]; if (!def || (def.res !== 'food' && def.res !== 'water')) return;
      const v = E.outputOf(S, r, bo), stopped = r.broken || (E.workers(S, r).length > 0 && v < .5);
      if (stopped && !r.alerted) { r.alerted = 1; if (!S.queue.some(q => q.k === 'prodstop' && q.p.room === r.id)) S.queue.push({ k: 'prodstop', p: { room: r.id } }); }
      if (!stopped) r.alerted = 0;
    });
  };

  // --- runs: what a place is likely to have, a real first search, and new places when the old ones run dry
  const KIND = [[/grocery|restaurant|diner|farm|truck stop|warehouse|distribution|mall|prepper/i, 'food'], [/pharmac|hospital|clinic|lab|q\.u\.e\.s\.t/i, 'meds'], [/gas station|auto|junkyard|convoy|vehicle|marina/i, 'fuel'], [/gun|pawn|police|military|fema|sporting|hunting/i, 'rounds'], [/hardware|construction|electronics|office|fire station|bank/i, 'scrap']];
  const kindOf = s => { const t = s.place || s.name || ''; for (const [re, k] of KIND) if (re.test(t)) return k; return 'mixed'; };
  const HINT = { food: 'food likely', meds: 'medicine likely', fuel: 'fuel likely', rounds: 'weapons and rounds likely', scrap: 'scrap likely', mixed: 'a bit of everything' };
  E.lootHint = s => HINT[kindOf(s)];
  const rp1 = E.runProse;
  E.runProse = (S, r) => {
    try {
      (r.finds || []).forEach(f => { if (typeof f.t === 'string') f.t = f.t.replace(/^(dead|empty|nothing|gone|none)\.\s+/i, ''); });
      const site = S.sites.find(s => s.name === r.place && s.street === r.street), alive = (r.team || []).length - (r.dead || []).length;
      if (site && site.visits === 1 && r.status !== E.STATUS_NAME[0] && alive > 0) {
        const run = (S.runs || []).find(x => x.site === site.id), h = Math.min(4, run ? run.hours : 2), n = Math.max(2, Math.round(alive * h * .3)), k = kindOf(site);
        const gains = k === 'mixed' ? { food: Math.ceil(n / 2), scrap: Math.ceil(n / 2) } : k === 'meds' ? { meds: Math.max(1, Math.ceil(n / 3)), food: Math.ceil(n / 3) } : k === 'rounds' ? { rounds: n * 2 } : k === 'food' ? { food: n } : { [k]: n };
        for (const [x, v] of Object.entries(gains)) { S.res[x] = Math.round(((S.res[x] || 0) + v) * 10) / 10; r.got[x] = (r.got[x] || 0) + v; }
        (r.notes = r.notes || []).push(`Nobody had been through ${site.name} before them, and the first look turned up ${Object.entries(gains).map(([x, v]) => `${v} ${D.RES_NAME[x].toLowerCase()}`).join(' and ')}.`);
      }
      const fresh = S.sites.filter(s => s.visits < 3 && !(s.visits && s.status === 0)).length;
      if (fresh < 2 && E.genSite && S.sites.length < 24 && S.day - (S.newSiteDay ?? -99) >= 12) { S.newSiteDay = S.day;
        const places = Object.keys(globalThis.TOFU_SCAV_DATA.places).filter(p => !/crashed convoy/i.test(p)), ns = E.genSite(S, pick(places), Math.random() < .6);
        if (ns.status === 0) ns.status = 1; ns.known = true; S.sites.push(ns);
        (r.notes = r.notes || []).push(`On the way home they spotted ${ns.name} on ${ns.street} and marked it on the map.`);
      }
    } catch (e) { }
    return rp1(S, r);
  };

  // --- rooms unlock as the shelter grows: [day, or this many people]
  const UNL = { checkpoint: [6, 7], common: [8, 8], chapel: [8, 8], bench: [10, 8], guardroom: [10, 8], kennel: [12, 9], armory: [12, 9], lab: [14, 9], trade: [15, 10], garage: [15, 10], pens: [18, 10], butcher: [20, 11], nursery: [25, 12], school: [30, 12] };
  const open = (S, k) => { const u = UNL[k]; if (!u) return true; if (S.rooms.some(r => r.type === k)) return true; if (k === 'nursery' && (S.people.some(p => p.alive && p.preg) || (E.kids && E.kids(S).length))) return true; return S.day >= u[0] || E.humans(S).length >= u[1]; };
  const bd0 = E.buildable;
  E.buildable = S => bd0(S).filter(([k]) => open(S, k));
  E.nextUnlock = S => { const l = Object.keys(UNL).filter(k => D.ROOMS[k] && !open(S, k)); if (!l.length) return ''; const d = Math.min(...l.map(k => UNL[k][0])), n = l.filter(k => UNL[k][0] === d); return `More rooms unlock as the shelter grows. Next, on Day ${d} or at ${UNL[n[0]][1]} people: ${n.map(k => D.ROOMS[k].name).join(', ')}.`; };
  const unlockCheck = S => { S.unl = S.unl || Object.keys(UNL).filter(k => open(S, k)); const now = Object.keys(UNL).filter(k => D.ROOMS[k] && open(S, k) && !S.unl.includes(k)); if (now.length) { S.unl.push(...now); E.log(S, `New rooms can be built: ${now.map(k => D.ROOMS[k].name).join(', ')}.`, 'good'); } };

  // --- raiders can hit first: always when nobody saw them coming, and some nights anyway
  const Q = E.Q;
  if (Q) {
    const sr0 = Q.startRaid; Q.startRaid = S => { S.ambNow = S.raidNow && S.raidNow.amb; try { sr0(S); } finally { S.ambNow = 0; } };
    const nx0 = Q.next; Q.next = S => {
      nx0(S); const q = S.quest; if (q && q.defend && S.ambNow && !q.amb) q.amb = S.ambNow;
      if (q && q.defend && q.amb && q.fight && q.fight.round === 1 && !q.ambDone && q.fight.foes.some(f => f.hp > 0)) { q.ambDone = 1; q.log.push({ t: q.amb === 2 ? 'They were through the door before anyone was ready.' : 'They hit the door before the watch could call it.', k: 'bad' }); Q.endTurn(S); }
    };
  }

  const ed = E.endDay;
  E.endDay = S => {
    const thr = S.threat, amb = thr ? (!thr.known && !S.reinfOn ? 2 : Math.random() < .3 ? 1 : 0) : 0;
    const r = ed(S);
    try { if (S.raidNow && amb) S.raidNow.amb = amb; if (!S.over) { prodCheck(S); unlockCheck(S); } } catch (e) { }
    return r;
  };

  // --- invented shop names on the real streets (no real brands in a game that is sold)
  const NAMES = {
    'Bank': ['First Union Savings', 'River Valley Bank', 'Citizens Trust', 'Heritage Savings & Loan', 'Granite State Bank', 'Northfield Credit Union', 'Farmers Mutual Bank', 'Lakeside Savings'],
    'Hotel or motel': ['The Harbor Inn', 'Starlite Motor Lodge', 'The Grand Union Hotel', 'Pinecrest Motel', 'Riverside Suites', 'The Commodore Arms', 'Northgate Inn', 'Sunset Motor Court'],
    'Restaurant / diner': ["Rosie's Diner", 'The Blue Plate', 'Golden Dragon', 'Burger Barn', 'Casa Lupe', 'The Lantern Grill', "Mama Rosa's Pizza", 'Eastside Cafe', 'The Corner Booth', 'Smokehouse BBQ'],
    'Hardware store': ['Miller Hardware', 'Ace of Tools', 'Valley Lumber & Supply', 'Northside Home Center', 'Hammer & Nail', 'Pioneer Hardware', 'Brick & Board Supply'],
    'Grocery store': ['Fresh Fields Market', 'Hilltop Grocery', 'Save-More Foods', 'Valley Fresh', 'Corner Pantry', 'Harvest Market', 'Price Choice Grocers', 'Kowalski Foods'],
    'Gas station': ['Fuel Stop', 'Quick Gas', 'Eagle Petrol', 'Kwik Fill', 'Northstar Gas', 'Pump & Go', 'Red Arrow Fuel', 'Crossroads Gas'],
    'Sporting goods / outdoor store': ['Trailhead Outfitters', 'Summit Sports', 'Big Sky Outdoors', 'Wheel & Spoke Bikes', 'Ridgeline Supply', 'Field & Stream Outfitters'],
    'Auto shop / junkyard': ["Ray's Auto Repair", 'Pick-A-Part Salvage', 'Main Street Garage', 'Iron Yard Salvage', 'Discount Auto Parts', "Hank's Body Shop"],
    'Electronics store': ['Circuit Shack', 'Signal Wireless', 'PhoneFix Plus', 'Volt Electronics', 'Byte Repair', 'Northwire Mobile'],
    'Gun store or pawn shop': ['Lucky Pawn', 'Gold & Gun Exchange', 'Second Chance Pawn', 'Frontier Firearms', 'Cash Corner Pawn', 'Liberty Gun & Pawn'],
    'Shopping mall': ['Riverside Plaza', 'Northgate Mall', 'Valley Square', 'Crossroads Center', 'Lakeview Galleria'],
    'Pharmacy': ['Main Street Pharmacy', 'Family Drug', 'Corner Drug Co.', 'Wellcare Pharmacy', 'Valley Rx', 'Hilltop Pharmacy'],
    'Apartment block': ['Maple Court Apartments', 'The Riverview', 'Parkside Lofts', 'Cedar Heights', 'Union Street Flats', 'Hillcrest Towers'],
    'Warehouse / distribution center': ['Lock & Key Self Storage', 'Northland Distribution', 'Riverside Warehousing', 'StoreSafe Units', 'Freightway Depot'],
    'Farm': ['Miller Family Farm', 'Twin Oaks Farm', 'Green Acres Dairy', 'Hollow Creek Orchard', 'Sunrise Pumpkin Patch'],
    'Research lab / Q.U.E.S.T. site': ['Meridian Labs', 'Helix Diagnostics', 'Northfield Research Annex', 'Corvid Biotech', 'Summit Testing Lab'],
    'Hospital': ['St. Jude General Hospital', 'County General Hospital', 'Mercy Valley Medical Center', 'Northside Urgent Care', 'Riverbend Memorial'],
    'Office building': ['Halvorsen Building', 'Union Trust Tower', 'Meridian Office Park', 'The Exchange Building', 'Northgate Professional Center', 'Riverfront Offices', 'Commerce Plaza', 'Granite Office Suites'],
    'Church or shelter': ['First Community Church', "St. Brendan's", 'Grace Fellowship', 'Hope Street Mission', 'Calvary Chapel', 'Our Lady of the Valley'],
  };
  try {
    for (const t of Object.values(globalThis.TOWNS || {})) {
      const used = {};
      (t.pois || []).forEach(p => { const L = NAMES[p[0]]; if (!L || !p[1]) return; if (p[0] === 'Office building' && /city|county|court|state|federal|municipal|government|town hall|public/i.test(p[1])) return; const i = used[p[0]] = (used[p[0]] ?? -1) + 1; const PRE = ['Maple', 'Birch', 'Crescent', 'Union', 'Pioneer', 'Elm Street', 'Harbor', 'Summit', 'Liberty', 'Cedar', 'Oak Hill', 'Lakeside', 'Granite', 'Prairie', 'Bayview', 'Westgate', 'Ironwood', 'Willow', 'Redwood', 'Hillcrest', 'Sterling', 'Meadow', 'Juniper', 'Kingsley'], NOUN = { 'Grocery store': 'Market', 'Restaurant / diner': 'Diner', 'Gas station': 'Fuel', 'Bank': 'Savings', 'Hotel or motel': 'Inn', 'Hardware store': 'Hardware', 'Pharmacy': 'Pharmacy', 'Apartment block': 'Apartments', 'Auto shop / junkyard': 'Auto', 'Electronics store': 'Electronics', 'Gun store or pawn shop': 'Pawn', 'Shopping mall': 'Plaza', 'Sporting goods / outdoor store': 'Outfitters', 'Warehouse / distribution center': 'Storage', 'Farm': 'Farm', 'Research lab / Q.U.E.S.T. site': 'Labs', 'Hospital': 'Medical Center', 'Church or shelter': 'Chapel', 'Office building': 'Building' }; p[1] = i < L.length ? L[i] : `${PRE[(i - L.length) % PRE.length]} ${NOUN[p[0]] || 'Place'}${i - L.length >= PRE.length ? ` ${Math.floor((i - L.length) / PRE.length) + 1}` : ''}`; });
    }
  } catch (e) { }
})();

// ---------- Critic round 7 (2026-11-22, invented for DB's review): a spare pair of hands for runs, warnings before a run
// empties a food, water or power room, fuel when it runs out, new arrivals get a job, fewer repeats, cleaner names.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA, G = globalThis.GEN;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const VITAL = ['grow', 'cellar', 'filter', 'generator', 'well'];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- a seventh starter with no job: the one who goes out
  const ng0 = E.newGame;
  E.newGame = (...a) => {
    const S = ng0(...a);
    try {
      const used = new Set(S.people.map(p => p.sprite)), he = Math.random() < .5 ? 'he' : 'she';
      const pool = Object.keys(G.people).filter(n => !used.has(n) && !/_jr$/.test(n) && (G.people[n] === he));
      const sprite = pick(pool.length ? pool : Object.keys(G.people).filter(n => !used.has(n) && !/_jr$/.test(n)));
      if (sprite) {
        const p = E.newPerson(S, { sprite, cls: 'scavenger', level: 1, dmd: 8 });
        p.joined = 1; p.runner = 1; p.room = null; p.lastRoom = null; S.people.push(p);
        if (E.uniqueName) E.uniqueName(S, p);
        const bunks = S.rooms.find(r => r.type === 'bunks'); if (bunks && !bunks.tier) bunks.tier = 1; if (S.log[0] && /Six people/.test(S.log[0].t)) S.log[0].t = S.log[0].t.replace('Six people', 'Seven people');
        E.log(S, `${p.name} has no job yet. Somebody has to go out there, and ${p.he === 'he' ? 'he' : 'she'} said it first.`, '');
      }
    } catch (e) { }
    return S;
  };

  // --- who a run would take from a food, water or power room
  E.runCost = (S, ids) => {
    const out = [];
    S.rooms.filter(r => VITAL.includes(r.type)).forEach(r => {
      const ws = E.workers(S, r); if (!ws.length) return;
      const going = ws.filter(p => ids.includes(p.id));
      if (going.length && going.length === ws.length) out.push(`${going.map(p => p.name).join(' and ')} ${going.length > 1 ? 'are' : 'is'} the only ${going.length > 1 ? 'workers' : 'worker'} in the ${D.ROOMS[r.type].name}. ${r.type === 'generator' ? 'The power' : r.type === 'filter' || r.type === 'well' ? 'The water' : 'That food'} drops to about half while they are out.`);
    });
    return out;
  };

  // --- a card when a run has left a food, water or power room empty
  EV.runempty = {
    view: (S, p) => {
      const r = S.rooms.find(x => x.id === p.room); if (!r) return { title: 'Back to work', text: 'Somebody took over.', art: {}, choices: ['Good'] };
      const name = D.ROOMS[r.type].name, idle = home(S).filter(o => !o.room), best = idle[0];
      p.who = best && best.id;
      return { title: `Nobody is in the ${name}`, text: `${p.names} went out on a run, and nobody took over the ${name}. Until somebody does, it makes nothing.`, art: {}, choices: best ? [`Put ${best.name} in the ${name}`, 'Leave it empty'] : ['Understood'] };
    },
    pick: (S, p, i) => { if (i !== 0 || !p.who) return; const r = S.rooms.find(x => x.id === p.room), o = S.people.find(x => x.id === p.who); if (r && o && E.assign(S, o, r)) E.log(S, `${o.name} took over the ${D.ROOMS[r.type].name}.`); },
  };
  const emptyCheck = S => {
    S.rooms.filter(r => VITAL.includes(r.type)).forEach(r => {
      const away = S.people.filter(p => p.alive && p.away && p.lastRoom === r.id);
      if (!E.workers(S, r).length && away.length && !r.emptyTold) { r.emptyTold = 1; S.queue.push({ k: 'runempty', p: { room: r.id, names: away.map(p => p.name).join(' and ') } }); }
      if (E.workers(S, r).length) r.emptyTold = 0;
    });
  };

  // --- fuel: what you can do when the tank is dry
  EV.fuelout = {
    view: (S, p) => {
      const eng = home(S).slice().sort((a, b) => E.pool(b, 'engineering') - E.pool(a, 'engineering'))[0];
      p.eng = eng && eng.id;
      return { title: 'The fuel is gone', text: 'The generator coughed twice and stopped. Every powered room is running at half, and the lamps are out. There are still ways to keep it turning, none of them good.', art: {}, choices: [`${S.res.scrap < 10 ? '~' : ''}Burn scrap and broken furniture (10 scrap for 4 fuel)`, eng ? `Send ${eng.name} to siphon the dead cars on the street (Engineering ${Math.max(1, E.pool(eng, 'engineering'))} dice vs DR 6)` : '~Nobody can siphon', 'Go dark until a run finds fuel'] };
    },
    pick: (S, p, i) => {
      if (i === 0 && S.res.scrap >= 10) { S.res.scrap -= 10; S.res.fuel += 4; return E.log(S, 'Chairs, crates and a door went into the generator. 4 fuel.', ''); }
      if (i === 1) {
        const x = S.people.find(o => o.id === p.eng); if (!x) return;
        const r = E.rollSkill(x, 'engineering', 6), got = r.succ ? 3 + r.succ * 2 + (r.crit ? 4 : 0) : 0;
        S.res.fuel += got; S.noise = (S.noise || 0) + .04;
        if (!r.succ && E.expose) E.expose(S, x, 1, 4, 'black rain', null);
        return E.say(S, 'The dead cars', `(${x.name}, Engineering: ${r.dice.length} ${r.dice.length === 1 ? 'die' : 'dice'} vs DR 6, rolled ${r.dice.join(' ')}. ${r.succ} success${r.succ === 1 ? '' : 'es'}.)\n\n${got ? `${x.name} came back reeking of gasoline with ${got} fuel in a mop bucket. Something out there heard the hoses.` : `The tanks were dry or already drained. ${x.name} came back soaked and empty-handed.`}`);
      }
      E.log(S, 'The shelter went dark. People talk in whispers now, as if the dark can hear.', 'bad');
    },
  };
  const fuelCheck = S => {
    const burn = E.fuelBurn(S);
    if (burn && S.res.fuel < burn && S.day - (S.fuelTold ?? -99) >= 10) {
      S.fuelTold = S.day; S.queue.push({ k: 'fuelout', p: {} });
      const fresh = S.sites.some(s => s.visits < 3 && /gas|truck|auto|marina/i.test(s.place) && s.status > 0);
      if (!fresh && E.genSite) { const ns = E.genSite(S, pick(['Gas station', 'Truck stop', 'Auto shop / junkyard']), true); if (ns.status === 0) ns.status = 1; ns.known = true; S.sites.push(ns); E.log(S, `Somebody remembers ${ns.name} on ${ns.street}. There might still be fuel there.`); }
    }
  };

  // --- new arrivals go to work where the shelter is short
  const placeNew = S => {
    const fresh = home(S).filter(p => !p.room && !p.runner && (p.joined || 0) >= S.day - 1 && (p.joined || 0) > 1);
    fresh.forEach(p => {
      const need = E.needs(S), fc = E.forecast(S), short = k => (fc[k] || 0) - (need[k] || 0);
      const open = S.rooms.filter(r => D.ROOMS[r.type].cap && E.workers(S, r).length < E.capOf(r) && !r.broken);
      const score = r => { const res = D.ROOMS[r.type].res; return (res === 'water' ? -short('water') * 3 : res === 'food' ? -short('food') * 2 : r.type === 'generator' ? 4 : 0) + (E.workers(S, r).length ? 0 : 3); };
      const r = open.sort((a, b) => score(b) - score(a))[0];
      if (r && E.assign(S, p, r)) E.log(S, `${p.name} started in the ${D.ROOMS[r.type].name}.`);
    });
  };

  // --- fewer repeats: one card kind at most every 18 days, and one fight line a week
  const ev0 = E.evOk;
  E.evOk = (S, k) => { if (k !== 'gatecomer' && S.evLast && S.day - (S.evLast[k] ?? -99) < 18) return false; return ev0 ? ev0(S, k) : true; };
  const lo0 = E.logOk;
  E.logOk = (S, t) => { if (/came to blows/.test(String(t))) { if (S.day - (S.blowsDay ?? -99) < 7) return false; S.blowsDay = S.day; } return lo0 ? lo0(S, t) : true; };

  // --- surnames: more of them, and strangers don't share one
  const MORE = ['Okafor', 'Lindqvist', 'Brennan', 'Castillo', 'Nakamura', 'Haddad', 'Kowalczyk', 'Mbeki', 'Dubois', 'Petrov', 'Sandoval', 'Whitlock', 'Abernathy', 'Quinlan', 'Esposito', 'Halvorsen', 'Achebe', 'Moreau', 'Tran', 'Delgado', 'Rasmussen', 'Fairweather', 'Oyelaran', 'Szabo', 'Kincaid', 'Varga', 'Mendez', 'Holloway', 'Ibarra', 'Novak', 'Thibodeaux', 'Calloway', 'Aguilar', 'Lund', 'Batista', 'Greer', 'Yilmaz', 'Pruitt', 'Okonkwo', 'Salas'];
  if (D.SURNAMES) MORE.forEach(n => { if (!D.SURNAMES.includes(n)) D.SURNAMES.push(n); });
  const un0 = E.uniqueName;
  E.uniqueName = (S, p) => {
    if (un0) un0(S, p);
    const kin = o => o.id === p.mom || o.id === p.dad || p.id === o.mom || p.id === o.dad || (E.partnerOf && E.partnerOf(S, p) === o);
    const taken = new Set(S.people.filter(o => o !== p && o.alive && !kin(o)).map(o => o.last));
    if ((taken.has(p.last) || p.last === p.name) && !p.mom && !p.dad) { const free = D.SURNAMES.filter(n => !taken.has(n) && n !== p.name); if (free.length) p.last = pick(free); }
  };

  // --- place names: small words stay small
  const pn0 = E.placeName;
  E.placeName = n => pn0(n).replace(/ (Of|And|The|A|An|On|At|In|For) /g, (m, w) => ` ${w.toLowerCase()} `);

  const ed = E.endDay;
  E.endDay = S => {
    try { if (!S.over) placeNew(S); } catch (e) { }
    const r = ed(S);
    try { if (!S.over) { placeNew(S); emptyCheck(S); fuelCheck(S); } S.people.forEach(p => { if (p.alive && p.last === p.name && D.SURNAMES) p.last = pick(D.SURNAMES.filter(n => n !== p.name)); }); } catch (e) { }
    return r;
  };
})();

// ---------- Bug and polish pass (2026-11-22, round 8): clean real place names, cap how often a card can come up in one run.
(function () {
  const E = globalThis.ShelterEngine;
  // real public place names come with stray pipes, double spaces and trailing periods
  try {
    for (const t of Object.values(globalThis.TOWNS || {})) (t.pois || []).forEach(p => { if (p[1]) p[1] = String(p[1]).split(' | ')[0].replace(/\s+/g, ' ').replace(/\s*[.,;:]+\s*$/, '').trim(); });
  } catch (e) { }
  const pn = E.placeName; E.placeName = n => pn(String(n).replace(/\s+/g, ' ').replace(/\s*[.,;:]+\s*$/, '').trim());
  // no ordinary card more than 5 times a run (people at the hatch are exempt)
  const ok = E.evOk;
  E.evOk = (S, k) => { if (!['gatecomer', 'refugees', 'signal'].includes(k) && ((S.evN || {})[k] || 0) >= 5) return false; return ok ? ok(S, k) : true; };
  // a room that keeps stopping gets one card a week, the rest go to the log
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      S.stopTold = S.stopTold || {};
      S.queue = S.queue.filter(q => { if (q.k !== 'prodstop') return true; const last = S.stopTold[q.p.room] ?? -99, rm0 = S.rooms.find(x => x.id === q.p.room); if (S.day - last < 14 && !(rm0 && rm0.broken)) { const rm = rm0; if (rm) E.log(S, `The ${globalThis.SHELTER_DATA.ROOMS[rm.type].name} has stopped again.`, 'bad'); return false; } S.stopTold[q.p.room] = S.day; return true; });
    } catch (e) { }
    return r;
  };
})();

// ---------- Critic round 8 fixes (2026-11-22, invented for DB's review): a cheaper Cold Room from the rot card, quieter rot,
// a mid-sized raid near Day 40 before the Long Night, "Fight it out", a Quarantine hint when sickness spreads.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA, Q = E.Q;
  const DISC = 12; // scrap off a Cold Room built from the rot card: an old chest freezer from a run

  // --- the rot card always offers the Cold Room, cheaper
  EV.rotnote = {
    view: (S, p) => {
      const slot = S.slots.find(s => E.reachable(S, s.row, s.col) && !E.roomAt(S, s.row, s.col)), cost = D.ROOMS.cold.build - DISC, has = S.rooms.some(r => r.type === 'cold');
      p.can = !!slot && !has; p.cost = cost;
      return { title: 'The storeroom is rotting', text: `${p.lost} food went up the ladder in buckets this week. Anything past ${p.keep} food spoils fast without a Cold Room.\n\nSomebody remembers the chest freezer they passed on the last run. Stripped for parts and packed in insulation, it would make a Cold Room for ${cost} scrap instead of ${D.ROOMS.cold.build}.${slot ? '' : ' There is no free room to build it in. Dig a new level first.'}`, art: {}, choices: p.can ? [`${S.res.scrap < cost ? '~' : ''}Build the Cold Room (${cost} scrap)`, 'Not now'] : ['Understood'] };
    },
    pick: (S, p, i) => { if (!p.can || i !== 0 || S.res.scrap < p.cost) return; const slot = S.slots.find(s => E.reachable(S, s.row, s.col) && !E.roomAt(S, s.row, s.col)); S.res.scrap += DISC; if (slot && E.build(S, 'cold', slot)) E.log(S, 'Built a Cold Room out of an old chest freezer. The food will keep now.', 'good'); else S.res.scrap -= DISC; },
  };
  // the weekly rot line, at most every three weeks; a rot card can come every two weeks
  const lo = E.logOk;
  E.logOk = (S, t) => { if (/^Rot took /.test(String(t))) { if (S.day - (S.rotLogDay ?? -99) < 21) return false; S.rotLogDay = S.day; } return lo ? lo(S, t) : true; };

  // --- a mid-sized raid near Day 40, warned a day ahead: practice for the Long Night
  const pf = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf(groups, level, Math.round(budget * (E.raidMul || 1)), maxN);
  const probeText = ['Tracks around the hatch this morning, a lot of them, circling and circling. Something has been counting the ways in. It will try them tonight.', 'The watch saw them at dusk: more than any night so far, standing at the edge of the light, waiting for full dark.', 'The dogs, the rats and the birds all went quiet at the same moment. Whatever is coming tonight is big, and it is not alone.'];

  // --- sickness keeps spreading: point at Quarantine once
  EV.sickhint = {
    view: (S, p) => {
      const slot = S.slots.find(s => E.reachable(S, s.row, s.col) && !E.roomAt(S, s.row, s.col)), cost = D.ROOMS.quarantine.build;
      p.can = !!slot;
      return { title: 'It keeps going round', text: `${p.n} people are sick at once, and it is passing from bunk to bunk. The medic says the same thing every time: separate them, or it goes through everyone.\n\nA Quarantine room keeps the sick away from the bunks.`, art: {}, choices: p.can ? [`${S.res.scrap < cost ? '~' : ''}Build a Quarantine (${cost} scrap)`, 'Not now'] : ['Understood'] };
    },
    pick: (S, p, i) => { if (!p.can || i !== 0) return; const slot = S.slots.find(s => E.reachable(S, s.row, s.col) && !E.roomAt(S, s.row, s.col)); if (slot && E.build(S, 'quarantine', slot)) E.log(S, 'Built a Quarantine. The sick sleep apart now.', 'good'); },
  };

  // --- "Fight it out": everyone spends their actions on the nearest enemy, then the turn ends
  if (Q) Q.autoRound = S => {
    const q = S.quest, f = q && q.fight; if (!f) return;
    for (const id of Object.keys(f.acts).map(Number)) {
      for (let g = 0; g < 6 && f.acts[id] > 0; g++) {
        const i = f.foes.findIndex(x => x.hp > 0); if (i < 0) break;
        const before = f.acts[id]; Q.attack(S, id, i); if (!S.quest || !S.quest.fight || f.acts[id] >= before) break;
      }
      if (!S.quest || !S.quest.fight || !f.foes.some(x => x.hp > 0)) break;
    }
    if (S.quest && S.quest.fight === f && f.foes.some(x => x.hp > 0)) Q.endTurn(S);
  };

  // --- remember when Q.U.E.S.T. last spoke in a story beat
  const dc = E.decide;
  E.decide = (S, i) => { const k = S.queue[0] && S.queue[0].k; if (k && (/^q_/.test(k) || /^demo_/.test(k) || k === 'q_mid')) S.qBeat = S.day; return dc(S, i); };

  const ed = E.endDay;
  E.endDay = S => {
    const probeNow = S.threat && S.threat.probe;
    E.raidMul = probeNow ? 1.7 : 1;
    let r;
    try { r = ed(S); } finally { E.raidMul = 1; }
    try {
      if (!S.over && !S.probeDone && S.day >= 38 + (S.probeOff ?? (S.probeOff = Math.floor(Math.random() * 5))) && !S.threat && S.day - (S.raidDay ?? -99) > 2 && S.demo !== 'eve') {
        S.probeDone = 1; S.threat = { groups: Math.random() < .5 ? ['infected', 'animal'] : ['human'], known: true, probe: 1 };
        S.queue.push({ k: 'note', p: { title: 'Something big is coming', text: `${probeText[Math.floor(Math.random() * probeText.length)]}\n\nPut your best fighters on the Gate tonight. This is the biggest one yet.`, art: {} } });
      }
      const sick = E.home(S).filter(p => p.alive && p.ill).length;
      if (!S.over && sick >= 2 && !S.rooms.some(x => x.type === 'quarantine') && S.day - (S.sickHint ?? -99) >= 40) { S.sickHint = S.day; S.queue.push({ k: 'sickhint', p: { n: sick } }); }
    } catch (e) { }
    return r;
  };
})();

// ---------- Critic round 9 fixes (2026-11-25, invented for DB's review): the demo has teeth, Quarantine is easy to use,
// problems don't all land on one morning, and some loose story threads get their payoff.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- bigger raids are bigger in number, not just in budget
  const pf = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => {
    const out = pf(groups, level, budget, maxN);
    if ((E.raidMul || 1) > 1) for (let g = 0; g < 8 && out.length < 6; g++) { const add = pf(groups, Math.max(1, level - 1), 1, 1); if (!add.length) break; out.push(...add); }
    return out;
  };

  // --- full stores draw a crew that wants them (once, Days 45-55)
  EV.fullcrew = {
    view: (S, p) => {
      p.fee = Math.max(20, Math.round(S.res.food * .3));
      return { title: 'They know what you have', text: `A man in a butcher's apron stands in the rain with eleven people behind him, all armed, all thin. "We can smell your storeroom from the road," he says. "${p.fee} food. Tonight. Or we come and count it ourselves."`, art: {}, choices: [`${S.res.food < p.fee ? '~' : ''}Pay ${p.fee} food`, 'Tell them to come and get it', `${S.res.rounds < 15 ? '~' : ''}Offer rounds instead (15 rounds, Negotiation vs DR 7)`] };
    },
    pick: (S, p, i) => {
      if (i === 0 && S.res.food >= p.fee) { S.res.food -= p.fee; return E.log(S, `They took ${p.fee} food and left, and the man in the apron tipped his hat. "Same time next month," he said.`, 'bad'); }
      if (i === 2 && S.res.rounds >= 15) {
        S.res.rounds -= 15; const L = (E.leader && E.leader(S)) || home(S).slice().sort((a, b) => E.pool(b, 'negotiation') - E.pool(a, 'negotiation'))[0];
        const r = L ? E.rollSkill(L, 'negotiation', 7) : { succ: 0, dice: [] };
        if (r.succ) return E.say(S, 'A deal', `(${L.name}, Negotiation: ${r.dice.length} ${r.dice.length === 1 ? 'die' : 'dice'} vs DR 7, rolled ${r.dice.join(' ')}. ${r.succ} success${r.succ === 1 ? '' : 'es'}.)\n\nHe weighed the box of rounds in one hand and laughed. "You'd rather we were armed than fed. All right." They went.`);
        E.say(S, 'No deal', `(${L ? `${L.name}, Negotiation: ${r.dice.length} ${r.dice.length === 1 ? 'die' : 'dice'} vs DR 7, rolled ${r.dice.join(' ')}. No successes.` : 'Nobody could talk to them.'})\n\nHe took the rounds and said thank you. "We'll still come tonight," he said. "Now we're better armed."`);
      }
      S.threat = { groups: ['human'], known: true, probe: 1 }; S.raidDay = -99;
      E.log(S, 'The crew in the rain is coming tonight. Everyone to the Gate.', 'bad');
    },
  };

  // --- sickness: isolate everyone contagious in one go, release them when they are well
  EV.isoall = {
    view: (S, p) => {
      const sick = home(S).filter(o => o.ill && E.ILL && E.ILL[o.ill.k] && E.ILL[o.ill.k].spread), free = E.cells(S) - E.sealed(S).length;
      p.ids = sick.slice(0, Math.max(0, free)).map(o => o.id);
      if (!sick.length) return { title: 'It passed', text: 'Whatever was going round has burned itself out. Nobody needs the Quarantine today.', art: {}, choices: ['Good'] };
      if (free < 1) return { title: 'It is spreading', text: `${sick.map(o => o.name).join(', ')} ${sick.length > 1 ? 'are' : 'is'} sick with something that passes from bunk to bunk, and every Quarantine cell is taken.`, art: {}, choices: ['Understood'] };
      return { title: 'It is spreading', text: `${sick.map(o => o.name).join(', ')} ${sick.length > 1 ? 'are' : 'is'} sick with something that passes from bunk to bunk. There ${free === 1 ? 'is 1 free cell' : `are ${free} free cells`} in Quarantine. They will come out when they are well.`, art: {}, choices: p.ids.length ? [`Move ${p.ids.length > 1 ? `${p.ids.length} of them` : 'them'} to Quarantine`, 'Keep them working'] : ['Understood'] };
    },
    pick: (S, p, i) => { if (i !== 0 || !p.ids) return; p.ids.forEach(id => { const o = S.people.find(x => x.id === id); if (o && o.ill && E.seal(S, o)) o.isoIll = 1; }); E.log(S, 'The sick sleep in Quarantine now. The door stays shut.', ''); },
  };
  // the Rain Filter upgrade stops the bad water: say so after the second dysentery
  EV.filterhint = {
    view: (S, p) => {
      const f = S.rooms.find(r => r.type === 'filter'), cost = f ? E.upgradeCost(f) : null; p.can = !!(f && cost);
      return { title: 'It is the water', text: `Dysentery again. The medic holds a cup of filtered water up to the lamp and shows you the cloud in it. "The filter is letting the rain through. Upgrade it, or keep burying people for a cup of water."`, art: {}, choices: p.can ? [`${S.res.scrap < cost ? '~' : ''}Upgrade the Rain Filter (${cost} scrap)`, 'Not now'] : ['Understood'] };
    },
    pick: (S, p, i) => { if (i !== 0 || !p.can) return; const f = S.rooms.find(r => r.type === 'filter'); if (f && E.upgrade(S, f)) E.log(S, 'The Rain Filter is upgraded. The water comes out clear.', 'good'); },
  };

  // --- grey bread comes back
  EV.greydream = {
    view: (S, p) => {
      const who = (p.ids || []).map(id => S.people.find(o => o.id === id && o.alive)).filter(Boolean);
      return { title: 'Grey dreams', text: `${who.map(o => o.name).join(', ')} woke up at the same minute, all of them, and all of them hungry for the same thing. Nobody else in the shelter wants it. They stand under the vent where the stalks were and wait for the drip.`, art: {}, choices: ['Keep them away from the vent', 'Let them stand there'] };
    },
    pick: (S, p, i) => { const who = (p.ids || []).map(id => S.people.find(o => o.id === id && o.alive)).filter(Boolean); if (i === 0) { who.forEach(o => E.addStress(S, o, 2)); return E.log(S, 'They stayed away from the vent. They didn\'t sleep much.'); } who.forEach(o => { if (E.expose) E.expose(S, o, 1, 6, 'the drip'); }); E.log(S, 'They stood under the drip until morning, mouths open, and came back calm. Too calm.', 'bad'); },
  };

  // --- new conversations, so the same few don't turn up in every run
  const NEW = [
    [['A', 'You ever notice the rain stops for exactly one minute at midnight?'], ['B', 'No.'], ['A', 'Tonight. Count it with me.'], ['B', '...Sixty. It started again at sixty.']],
    [['A', 'I found a phone that still turns on. No signal. Just photos.'], ['B', 'Whose?'], ['A', 'A family at a beach. I keep looking at them. I don\'t know why.']],
    [['A', 'If we get out of here, what\'s the first thing you do?'], ['B', 'Lie in the grass.'], ['A', 'The grass is black now.'], ['B', 'I\'ll lie in it anyway.']],
    [['A', 'Do you think other shelters have a {A} and a {B}?'], ['B', 'Probably. Probably they argue about the bucket too.']],
    [['A', 'My knees hurt when it rains.'], ['B', 'It always rains.'], ['A', 'Yes. That is my point.']],
    [['A', 'Teach me to whistle.'], ['B', 'Down here? Everything out there would hear.'], ['A', 'Quietly, then. Teach me to whistle quietly.']],
    [['A', 'I counted the rivets in the hatch. Two hundred and twelve.'], ['B', 'Why?'], ['A', 'So I would know if one was missing.']],
    [['A', 'I miss being bored. Real bored. Waiting-room bored.'], ['B', 'You\'re bored now.'], ['A', 'This is scared. It just looks the same.']],
    [['A', 'You talk in your sleep.'], ['B', 'What do I say?'], ['A', 'Numbers. Always counting down.'], ['B', '...From what?']],
    [['A', 'Somebody wrote "DON\'T" on the inside of the hatch. In marker.'], ['B', 'Don\'t what?'], ['A', 'That\'s all it says.']],
    [['A', 'I saved a seed from the tomato.'], ['B', 'One?'], ['A', 'You only need one, {B}. That\'s the whole point of a seed.']],
    [['A', 'When this is over I\'m never eating beans again.'], ['B', 'When this is over there won\'t be any beans.'], ['A', 'Then I\'ll have won.']],
  ];
  const pt = E.pickTalk;
  E.pickTalk = (S, a, b) => {
    S.saidNew = S.saidNew || [];
    const left = NEW.map((c, i) => i).filter(i => !S.saidNew.includes(i));
    if (left.length && Math.random() < .3) { const i = pick(left); S.saidNew.push(i); return { k: 'small', lines: NEW[i].map(([w, t]) => ({ who: w === 'A' ? a : b, t: t.replace(/\{A\}/g, a.name).replace(/\{B\}/g, b.name) })) }; }
    return pt(S, a, b);
  };

  // remember the thing at the hatch and the grey bread
  const sy = E.say;
  E.say = (S, title, text, art) => { if (title === 'It was never a person') S.mimicDay = S.day; return sy(S, title, text, art); };
  const ev = EV.rainplants;
  if (ev && ev.pick) { const p0 = ev.pick; ev.pick = (S, p, i, e) => { if (i !== 1) { S.greyIds = home(S).slice(0, 4).map(o => o.id); S.greyDay = S.day; } return p0(S, p, i, e); }; }

  // --- spread problems: no more than four problem cards on one morning
  const LATER = ['prodstop', 'fuelout', 'sickhint', 'rotnote', 'filterhint', 'genfail', 'spoiled', 'quarrel', 'isoall', 'runempty'];

  const ed = E.endDay;
  E.endDay = S => {
    if (S.later && S.later.length) { S.queue.push(...S.later.splice(0, 2)); }
    const r = ed(S);
    try {
      if (S.over) return r;
      // release people from Quarantine once their illness is gone (not the ones waiting on a 32)
      S.people.forEach(p => { if (p.alive && p.sealed && p.isoIll && !p.ill && !p.wait && !p.damned) { p.isoIll = 0; E.unseal(S, p); if (p.lastRoom && S.rooms.some(x => x.id === p.lastRoom)) E.assign(S, p, S.rooms.find(x => x.id === p.lastRoom)); E.log(S, `${p.name} is well again and back at work.`, 'good'); } });
      const q = S.rooms.find(x => x.type === 'quarantine'), contagious = home(S).filter(o => o.ill && E.ILL && E.ILL[o.ill.k] && E.ILL[o.ill.k].spread);
      if (q && contagious.length && E.cells(S) > E.sealed(S).length && S.day - (S.isoAsk ?? -99) >= 5) { S.isoAsk = S.day; S.queue.push({ k: 'isoall', p: {} }); }
      const dys = S.people.filter(o => o.alive && o.ill && o.ill.k === 'dysentery').length;
      S.dysN = (S.dysN || 0) + (dys && !S.dysLast ? 1 : 0); S.dysLast = dys;
      const f = S.rooms.find(x => x.type === 'filter');
      if (S.dysN >= 2 && f && f.tier < 1 && !S.filterTold) { S.filterTold = 1; S.queue.push({ k: 'filterhint', p: {} }); }
      if (!S.crewDone && S.day >= 45 && S.day <= 55 && S.res.food >= 50 && Math.random() < .35 && S.demo !== 'eve') { S.crewDone = 1; S.queue.push({ k: 'fullcrew', p: {} }); }
      if (S.greyIds && S.day === S.greyDay + 4) S.queue.push({ k: 'greydream', p: { ids: S.greyIds } });
      if (S.mimicDay && S.day === S.mimicDay + 4) { const a = pick(home(S)); if (a) E.log(S, `${a.name}: "It said 'from where you came from'. Like it was practicing. I think about what it was practicing for."`); }
      // spread the morning's problems
      const probs = S.queue.filter(x => LATER.includes(x.k));
      if (S.queue.length > 4 && probs.length > 1) { const keep = probs[0]; S.later = S.later || []; probs.slice(1).forEach(x => { S.queue.splice(S.queue.indexOf(x), 1); S.later.push(x); }); void keep; }
    } catch (e) { }
    return r;
  };
})();

// ---------- Critic round 10 fixes (2026-11-26, invented for DB's review): the full game can't quietly bleed out.
// Cheaper repairs, scrap when there is none, warnings before the stores run dry, a last chance for water,
// and one scene when the last of them go together.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const VITAL = ['grow', 'cellar', 'filter', 'generator', 'well'];

  // --- repairs cost less
  E.repairCost = r => 2 + (r.tier || 0) * 2;

  // --- the "has stopped" card offers scrap when there is none
  const ps0 = EV.prodstop.view, pk0 = EV.prodstop.pick;
  EV.prodstop.view = (S, p) => {
    const v = ps0(S, p), r = S.rooms.find(x => x.id === p.room);
    p.strip = null;
    if (r && r.broken && S.res.scrap < E.repairCost(r)) {
      const spare = S.rooms.filter(x => !VITAL.includes(x.type) && !['gate', 'quarantine', 'bunks'].includes(x.type) && !x.broken).sort((a, b) => b.tier - a.tier)[0];
      p.strip = spare ? spare.id : 0;
      v.text += `\n\nThere is not enough scrap to fix it.`;
      v.choices = [spare ? `Strip the ${D.ROOMS[spare.type].name} for parts (+12 scrap, it stops working)` : '~Nothing left to strip', 'Tear out furniture and bed frames (+6 scrap, everyone +1 Stress)', 'Leave it broken'];
    }
    return v;
  };
  EV.prodstop.pick = (S, p, i) => {
    if (p.strip === null || p.strip === undefined) return pk0(S, p, i);
    const r = S.rooms.find(x => x.id === p.room);
    if (i === 0 && p.strip) { const sp = S.rooms.find(x => x.id === p.strip); if (sp) { sp.broken = true; S.res.scrap += 12; E.log(S, `The ${D.ROOMS[sp.type].name} was stripped for parts.`, 'bad'); } }
    else if (i === 1) { S.res.scrap += 6; home(S).forEach(o => E.addStress(S, o, 1)); E.log(S, 'Bed frames and shelves went into the repair. People sleep on the floor now.', 'bad'); }
    else return;
    if (r && r.broken && E.repair(S, r)) E.log(S, `Repaired the ${D.ROOMS[r.type].name}.`, 'good');
  };

  // --- warnings before food or water runs out
  const daysLeft = (S, k) => { const net = ((E.forecast(S)[k]) || 0) - (E.needs(S)[k] || 0); return net < 0 ? Math.floor((S.res[k] || 0) / -net) : 999; };
  EV.storewarn = {
    view: (S, p) => {
      const k = p.k, name = k === 'water' ? 'water' : 'food', d = daysLeft(S, k);
      const why = S.rooms.filter(r => (D.ROOMS[r.type] || {}).res === k).map(r => { const w = E.lowWhy(S, r); return w.length ? `${D.ROOMS[r.type].name}: ${w[0]}` : null; }).filter(Boolean);
      return { title: d < 1 ? `The ${name} is gone` : d <= 3 ? `${name[0].toUpperCase() + name.slice(1)}: ${d} day${d === 1 ? '' : 's'} left` : `The ${name} is running down`, text: `${d < 1 ? `There is no ${name} left in the stores.` : `At this rate the ${name} in the stores is gone in about ${d} day${d === 1 ? '' : 's'}.`}${why.length ? `\n\n${why.slice(0, 3).join('\n')}` : ''}\n\n${k === 'water' ? 'Without water, people die in three days, all of them together.' : 'Hungry people work at half pace, and then they start making terrible choices.'}`, art: {}, choices: ['Understood'] };
    },
  };

  // --- the last chance for water
  EV.waterout = {
    view: (S, p) => {
      const best = home(S).slice().sort((a, b) => E.pool(b, 'survival') - E.pool(a, 'survival'))[0]; p.who = best && best.id;
      return { title: 'The water is gone', text: 'The last jug is empty. Tongues are already thick. There are still things you can do, and every one of them costs something.', art: {}, choices: [`Everyone out with buckets into the black rain (+${home(S).length * 3} water, everyone risks DMD)`, best ? `${best.name} boils the rain through cloth and charcoal (Survival ${Math.max(1, E.pool(best, 'survival'))} dice vs DR 6)` : '~Nobody can do it', 'Drain the Rain Filter\'s sludge tank (+12 water, dysentery likely)'] };
    },
    pick: (S, p, i) => {
      if (i === 0) { const ps = home(S); S.res.water += ps.length * 3; ps.forEach(o => E.expose && E.expose(S, o, 1, 6, 'black rain')); return E.log(S, 'Everyone stood in the black rain with buckets and pots and their mouths open. Nobody talks about how it tasted.', 'bad'); }
      if (i === 1) { const x = S.people.find(o => o.id === p.who); if (!x) return; const r = E.rollSkill(x, 'survival', 6), got = 4 + r.succ * 4; S.res.water += got; return E.say(S, 'Charcoal and cloth', `(${x.name}, Survival: ${r.dice.length} ${r.dice.length === 1 ? 'die' : 'dice'} vs DR 6, rolled ${r.dice.join(' ')}. ${r.succ} success${r.succ === 1 ? '' : 'es'}.)\n\n${x.name} worked all night over a fire, pouring rain through cloth and crushed charcoal. ${got} water by morning, grey but drinkable.`); }
      S.res.water += 12; home(S).forEach(o => { if (Math.random() < .35 && E.sicken) E.sicken(S, o, 'dysentery'); }); E.log(S, 'The sludge tank gave up twelve gallons of something. Everyone drank it. Some of them will pay for it.', 'bad');
    },
  };

  // --- one scene when the last of them die together
  EV.lastnight = {
    view: (S, p) => {
      const left = home(S), names = p.names || [];
      return { title: left.length ? 'The worst night' : 'Nobody answers', text: left.length ? `${names.join(', ').replace(/, ([^,]*)$/, ' and $1')} died in one night. Nobody had the strength to move them, so they were left where they lay, and the ones still breathing sat together by the hatch.\n\n${left.map(o => o.name).join(' and ')} ${left.length > 1 ? 'are' : 'is'} all that is left. Somebody turned the radio on, just for the noise. For once, Q.U.E.S.T. did not say anything.` : `${names.join(', ').replace(/, ([^,]*)$/, ' and $1')}.\n\nThe radio kept counting for a while, to nobody.`, art: {}, choices: ['Remember them'] };
    },
  };

  const ed = E.endDay;
  E.endDay = S => {
    const before = new Set(E.humans(S).map(p => p.id));
    const r = ed(S);
    try {
      if (S.day < 3) return r;
      // mass death: one scene instead of a pile of cards
      const died = S.people.filter(p => before.has(p.id) && !p.alive && !p.left);
      if (died.length >= 3) {
        S.queue = S.queue.filter(q => !['body', 'losses', 'passing', 'appoint', 'succession', 'lawprompt'].includes(q.k));
        S.queue.unshift({ k: 'lastnight', p: { names: died.map(p => p.name) } });
      }
      if (S.over) return r;
      // store warnings at 7 and 3 days, Q.U.E.S.T. at 5
      S.warnT = S.warnT || {};
      ['water', 'food'].forEach(k => {
        const d = daysLeft(S, k), w = S.warnT[k] || {};
        if (d > 10) { S.warnT[k] = {}; return; }
        if (d <= 3 && !w.d3) { w.d3 = 1; w.d7 = 1; S.queue.push({ k: 'storewarn', p: { k } }); }
        else if (d <= 7 && !w.d7) { w.d7 = 1; S.queue.push({ k: 'storewarn', p: { k } }); }
        if (d <= 5 && !w.q && !S.qoff) { w.q = 1; E.log(S, `Q.U.E.S.T., unprompted: "${k === 'water' ? `${d} days of water. I am not guessing. Fix the filter, or find the rain a cleaner way in.` : `${d} days of food, by my count. Hunger is patient. You should not be.`}"`, 'bad'); }
        S.warnT[k] = w;
      });
      if (S.res.water < 1 && home(S).length && S.day - (S.waterOut ?? -99) >= 6) { S.waterOut = S.day; S.queue.unshift({ k: 'waterout', p: {} }); }
    } catch (e) { }
    return r;
  };
})();

// ---------- Critic round 11 fixes (2026-11-27, invented for DB's review): scrap comes in every day, upgraded rooms hold,
// an empty room still limps along while its worker is out, the seats can be an ending, and fewer repeats.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const VITAL = ['grow', 'cellar', 'filter', 'generator', 'well'];

  // --- scrap: a little every day from stripping what the shelter doesn't need, and a cheaper Workshop
  if (D.ROOMS.workshop) D.ROOMS.workshop.build = 20;

  // --- a room whose only worker is out on a run limps along at about half instead of stopping
  const oo = E.outputOf;
  E.outputOf = (S, r, bo) => {
    const v = oo(S, r, bo); if (v || r.broken) return v;
    const def = D.ROOMS[r.type]; if (!def || !def.res || E.workers(S, r).length) return v;
    if (!S.people.some(p => p.alive && p.away && p.lastRoom === r.id)) return v;
    return Math.round((def.base + def.perTier * r.tier) * .5 * E.dif(S).yield * 10) / 10;
  };

  // --- "The water is gone" can also try to patch the filter with what's on hand
  const wv = EV.waterout.view, wp = EV.waterout.pick;
  EV.waterout.view = (S, p) => {
    const v = wv(S, p), f = S.rooms.find(r => r.type === 'filter' && r.broken), eng = home(S).slice().sort((a, b) => E.pool(b, 'engineering') - E.pool(a, 'engineering'))[0];
    p.patch = f && eng ? { f: f.id, e: eng.id } : null;
    if (p.patch) v.choices.push(`${eng.name} patches the Rain Filter with wire and tape (Engineering ${Math.max(1, E.pool(eng, 'engineering'))} dice vs DR 7, no scrap)`);
    return v;
  };
  EV.waterout.pick = (S, p, i) => {
    if (i !== 3 || !p.patch) return wp(S, p, i);
    const f = S.rooms.find(r => r.id === p.patch.f), x = S.people.find(o => o.id === p.patch.e); if (!f || !x) return;
    const r = E.rollSkill(x, 'engineering', 7);
    if (r.succ) { f.broken = false; return E.say(S, 'Wire and tape', `(${x.name}, Engineering: ${r.dice.length} ${r.dice.length === 1 ? 'die' : 'dice'} vs DR 7, rolled ${r.dice.join(' ')}. ${r.succ} success${r.succ === 1 ? '' : 'es'}.)\n\nIt is ugly and it drips, but by midnight the Rain Filter was running again.`); }
    S.res.water += 3; E.say(S, 'Wire and tape', `(${x.name}, Engineering: ${r.dice.length} ${r.dice.length === 1 ? 'die' : 'dice'} vs DR 7, rolled ${r.dice.join(' ')}. No successes.)\n\nIt held for an hour and gave three gallons before it split again.`);
  };

  // --- the seats: when they would take the last of you, it is an ending
  E.END.seats = { t: 'The Youngest', s: 'bad', x: S => `The truck took the last of you before the sun came up: ${S.seatNames || 'the youngest'}. The shelter stood empty behind them with the lights still on, the stores still counted, the Wall still warm from the candle. Somewhere east, a door opened onto a white room, and her voice said "You are the first." They were not. There were thousands of white rooms, and in every one of them, the youngest of somebody, waiting to be told what they had been saved for.` };
  if (E.END_HINT) E.END_HINT.seats = 'Let Q.U.E.S.T. take the last of you.';
  const sv = EV.q_seats && EV.q_seats.view, sp = EV.q_seats && EV.q_seats.pick;
  if (sv) EV.q_seats.view = (S, p) => { const v = sv(S, p), q = S.qseats || {}, all = (q.ids || []).length >= E.humans(S).length && !(E.kids && E.kids(S).length); if (all) v.text += '\n\nThey are the last of you. If they go, nobody stays.'; return v; };
  if (sp) EV.q_seats.pick = (S, p, i) => { const q = S.qseats || {}; S.seatNames = (q.ids || []).map(id => (S.people.find(o => o.id === id) || {}).name).filter(Boolean).join(', '); const r = sp(S, p, i); if (i === 0 && !E.humans(S).length && !S.over) E.finish(S, 'seats'); return r; };

  // --- epitaphs: no two the same on one Wall
  const ep = E.epitaph;
  E.epitaph = (S, p) => { const used = new Set((S.memorial || []).map(m => m.ep)); let t = ep(S, p); for (let g = 0; g < 6 && used.has(t); g++) t = ep(S, p); if (used.has(t)) t = pick(['We kept a light on for them.', 'Somebody still sets their cup out.', `Day ${S.day}. We wrote it down so it would count.`, 'The bunk is still made the way they left it.', 'We said the name out loud. It helped, a little.']); return t; };

  const ed = E.endDay;
  E.endDay = S => {
    const was = new Set(S.rooms.filter(r => r.broken).map(r => r.id));
    const r = ed(S);
    try {
      if (S.over) return r;
      // salvage: 1 scrap a day, 2 with a staffed Workshop
      S.res.scrap = Math.round((S.res.scrap + 1 + (E.staffed && E.staffed(S, 'workshop') ? 1 : 0)) * 10) / 10;
      // upgraded rooms hold half the time
      S.rooms.forEach(x => { if (x.broken && !was.has(x.id) && x.tier >= 1 && VITAL.includes(x.type) && Math.random() < .5) { x.broken = false; S.queue = S.queue.filter(q => !(q.k === 'prodstop' && q.p.room === x.id)); E.log(S, `The ${D.ROOMS[x.type].name} took a hit, but the upgraded seals held.`, 'good'); } });
      // Hollow Creek at most every 20 days
      const rv = S.queue.filter(q => /^rv_/.test(q.k));
      if (rv.length) { if (S.day - (S.rvLast ?? -99) < 20) S.queue = S.queue.filter(q => !/^rv_/.test(q.k)); else S.rvLast = S.day; }
      // the same room stopping twice in a week: one card, not a stream
      const seen = new Set(); S.queue = S.queue.filter(q => { if (q.k !== 'prodstop') return true; const k = q.p.room; if (seen.has(k)) return false; seen.add(k); return true; });
    } catch (e) { }
    return r;
  };
})();

// ---------- Critic round 12 fixes (2026-11-30, invented for DB's review): the Gate gets staffed, breaches say why,
// late raids come less often but harder, a feeding Damned can be ended, the hatch guard learns, story beats wait a day.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const gate = S => S.rooms.find(r => r.type === 'gate');
  const want = S => { const g = S.rooms.find(r => r.type === 'gate'); return Math.min(g ? E.capOf(g) : 99, Math.max(2, Math.ceil(home(S).length / 5))); };

  // --- the Gate first: arrivals and idle people fill it when it is thin
  const staffGate = S => {
    const g = gate(S); if (!g) return;
    let n = E.workers(S, g).length;
    const idle = home(S).filter(p => !p.room && !p.runner && !p.away && (!E.kidStage || !p.mom || true)).sort((a, b) => (b.skills.ranged + b.skills.melee) - (a.skills.ranged + a.skills.melee));
    while (n < Math.min(want(S), E.capOf(g)) && idle.length) { const p = idle.shift(); if (E.assign(S, p, g)) { n++; E.log(S, `${p.name} took a post on the Gate.`); } }
    return n;
  };
  EV.gatethin = {
    view: (S, p) => {
      const g = gate(S), ws = g ? E.workers(S, g) : [], cand = home(S).filter(o => o.room !== (g && g.id) && !o.runner).sort((a, b) => (b.skills.ranged + b.skills.melee) - (a.skills.ranged + a.skills.melee)).slice(0, Math.max(0, want(S) - ws.length));
      p.ids = cand.map(o => o.id);
      return { title: 'The Gate was thin', text: `Something got past the Gate last night. ${ws.length ? `${ws.map(o => o.name).join(' and ')} ${ws.length > 1 ? 'were' : 'was'} on it` : 'Nobody was on it'}. A shelter of ${E.humans(S).filter(o => o.alive).length} needs at least ${want(S)} on the Gate, or whatever comes walks into the rooms.`, art: {}, choices: cand.length ? [`Move ${cand.map(o => o.name).join(' and ')} to the Gate`, 'Leave it'] : ['Understood'] };
    },
    pick: (S, p, i) => { if (i !== 0 || !p.ids) return; const g = gate(S); let n = 0; p.ids.forEach(id => { const o = S.people.find(x => x.id === id); if (o && g && E.assign(S, o, g)) n++; }); if (n) E.log(S, 'More people on the Gate tonight.', ''); },
  };

  // --- late raids: after Day 140, less often but bigger
  const df = E.dif;
  E.dif = S => { const d = df(S); if (!S || !S.day || S.day <= 140) return d; return Object.assign({}, d, { raid: d.raid * .72, raidB: d.raidB * 1.2 }); };

  // --- a Damned who feeds can be ended
  EV.damnedend = {
    view: (S, p) => { const x = S.people.find(o => o.id === p.id && o.alive && o.damned); if (!x) return { title: 'Over', text: 'It ended on its own.', art: {}, choices: ['Understood'] }; return { title: `${x.name} will feed again`, text: `Everyone saw what happened. ${x.name} sits apart now, shaking, and won't meet anyone's eye. ${x.he === 'she' ? 'She' : x.he === 'he' ? 'He' : 'They'} still answer${x.he === 'they' ? '' : 's'} to the name. It will happen again.`, art: { d: x.sprite }, choices: ['End it tonight, quietly', 'Send them out into the rain', 'Keep them. We need the strength'] }; },
    pick: (S, p, i) => { const x = S.people.find(o => o.id === p.id && o.alive && o.damned); if (!x || i === 2) return; E.kill(S, x, i === 0 ? 'Given mercy, after the feeding.' : 'Sent out into the rain, after the feeding.'); },
  };
  const sy = E.say;
  E.say = (S, title, text, art) => {
    const r = sy(S, title, text, art);
    try {
      const m = /^(.+) fed$/.exec(title || ''); if (m) { const x = S.people.find(o => o.alive && o.damned && o.name === m[1]); if (x && S.day - ((S.feedAsk || {})[x.id] ?? -99) >= 3) { (S.feedAsk = S.feedAsk || {})[x.id] = S.day; S.queue.push({ k: 'damnedend', p: { id: x.id } }); } }
      if (title === 'It was never a person') S.mimicSeen = (S.mimicSeen || 0) + 1;
    } catch (e) { }
    return r;
  };

  // --- the hatch guard remembers the last one
  const gv = EV.gatecomer.view;
  EV.gatecomer.view = (S, p) => {
    const v = gv(S, p);
    if (p && p.mimic && S.mimicSeen && v && v.text && !/seen one of these/.test(v.text)) v.text += `\n\n${(home(S)[0] || { name: 'The guard' }).name}, quietly: "I've seen one of these before. Same stillness. Don't open it."`;
    return v;
  };

  // --- succession: no more than one leadership card every 12 days; otherwise the most trusted steps up
  const ed = E.endDay;
  E.endDay = S => {
    staffGate(S);
    const r = ed(S);
    try {
      if (S.over) return r;
      staffGate(S);
      // a breach with a thin Gate gets a card
      const raid = S.queue.find(q => q.k === 'raid' && q.p && q.p.breached);
      const g = gate(S);
      if (raid && g && E.workers(S, g).length < want(S) && S.day - (S.thinAsk ?? -99) >= 5) { S.thinAsk = S.day; S.queue.push({ k: 'gatethin', p: {} }); }
      // hold the big story beats a day when people are arriving
      const arriving = S.queue.some(q => ['refugees', 'gatecomer', 'found_survivors'].includes(q.k));
      if (arriving) { const beats = S.queue.filter(q => q.k === 'truth' || q.k === 'q_mid' || /^q_(count|deep|take|rival|seats)$/.test(q.k)); if (beats.length) { S.later = S.later || []; beats.forEach(q => { S.queue.splice(S.queue.indexOf(q), 1); S.later.push(q); }); } }
      // successions
      const succ = S.queue.filter(q => q.k === 'succession' || q.k === 'appoint');
      if (succ.length && S.day - (S.succDay ?? -99) < 12) {
        S.queue = S.queue.filter(q => !succ.includes(q)); const L = home(S).slice().sort((a, b) => E.pool(b, 'politics') - E.pool(a, 'politics'))[0];
        if (L && E.setLeader) { E.setLeader(S, L); E.log(S, `Nobody wanted another vote. ${L.name} leads now, and nobody argued.`); }
      } else if (succ.length) S.succDay = S.day;
    } catch (e) { }
    return r;
  };
})();

// ---------- Critic round 13 fixes (2026-11-30, invented for DB's review from an outside harsh reviewer):
// choices you can't pay for are greyed out, every broken room asks to be fixed, food cards offer real fixes,
// the map keeps giving, the top bar tells the truth, and the dead stop talking.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const VITAL = ['grow', 'cellar', 'filter', 'generator', 'well'];
  const rname = r => (D.ROOMS[r.type] || {}).name || 'room';

  // --- 1. choices you can't pay for are greyed out, everywhere
  const RES = { round: 'rounds', rounds: 'rounds', scrap: 'scrap', fuel: 'fuel', food: 'food', water: 'water', 'med supplies': 'meds', 'med supply': 'meds', med: 'meds', meds: 'meds' };
  const RX = 'rounds?|scrap|fuel|food|water|med supplies|med supply|meds?';
  const costOf = c => {
    let m = c.match(new RegExp(`^(?:Sell|Trade|Pay|Spend|Give up|Hand over) (\\d+) (${RX})\\b`, 'i'));
    if (!m) m = c.match(new RegExp(`\\bfor (\\d+) (${RX})\\b`, 'i'));
    if (!m) m = c.match(new RegExp(`\\((\\d+) (${RX})\\)`, 'i'));
    if (m) return { k: RES[m[2].toLowerCase()], n: +m[1] };
    m = c.match(new RegExp(`(${RX}) \\((\\d+)\\)`, 'i'));
    if (m) return { k: RES[m[1].toLowerCase()], n: +m[2] };
    return null;
  };
  const can = (S, c) => {
    if (/^Antibiotics/.test(c)) return ((E.items && E.items(S).antibiotics) || 0) > 0;
    const k = costOf(c); if (!k || !k.k) return true;
    return (S.res[k.k] || 0) >= k.n;
  };
  const cur0 = E.current;
  E.current = S => {
    const c = cur0(S); if (!c || !Array.isArray(c.choices)) return c;
    try {
      let ch = c.choices.map(t => { t = String(t); if (t[0] === '~') return t; if (/^Antibiotics/.test(t)) t = t.replace(' (will not help a virus)', ' (will not help this one)'); return can(S, t) ? t : '~' + t; });
      if (ch.every(t => t[0] === '~')) ch[ch.length - 1] = ch[ch.length - 1].slice(1);
      c.choices = ch;
    } catch (e) { }
    return c;
  };
  const dec0 = E.decide;
  E.decide = (S, i) => {
    try { const c = E.current(S); if (c && c.choices && String(c.choices[i] || '')[0] === '~') { for (let j = c.choices.length - 1; j >= 0; j--) if (String(c.choices[j])[0] !== '~') { i = j; break; } } } catch (e) { }
    return dec0(S, i);
  };

  // --- 2. the caravan takes scrap and Med supplies for food
  if (EV.caravan) {
    const cv = EV.caravan.view, cp = EV.caravan.pick;
    EV.caravan.view = (S, p, E2) => { const r = cv(S, p, E2); if (p.refuse) return r; r.choices = ['Buy 10 food for 16 rounds', 'Trade 15 scrap for 8 food', 'Trade 5 Med supplies for 8 food', 'Sell 10 scrap for 18 rounds', 'Wave them on']; r.text = String(r.text).replace('Food for rounds, no questions.', 'Food for rounds, scrap or medicine, no questions.'); return r; };
    EV.caravan.pick = (S, p, i, E2) => {
      if (p.refuse) return;
      if (i === 0) return cp(S, p, 0, E2);
      if (i === 1 && S.res.scrap >= 15) { S.res.scrap -= 15; S.res.food += 8; return E.log(S, 'Fifteen scrap went up the ladder. Eight cans of food came down.', 'good'); }
      if (i === 2 && S.res.meds >= 5) { S.res.meds -= 5; S.res.food += 8; return E.log(S, 'The caravan took five Med supplies and left eight cans of food.', 'good'); }
      if (i === 3) return cp(S, p, 2, E2);
    };
  }

  // --- 3. every broken room asks to be fixed, and black mold gets its own card
  EV.roombroke = {
    view: (S, p) => {
      const r = S.rooms.find(x => x.id === p.room); if (!r || !r.broken) return { title: 'Fixed', text: 'Somebody got to it first.', art: {}, choices: ['Good'] };
      const cost = E.repairCost(r), name = rname(r);
      const what = r.type === 'generator' ? 'Every powered room runs at half until it is fixed: the Grow Beds, the Rain Filter, the lamps. It burns no fuel while it sits there dead.' : r.type === 'gate' ? 'The Gate will not hold the way it should until it is fixed.' : `The ${name} does nothing until it is fixed.`;
      return { title: `The ${name} is broken`, text: `${what}\n\nYou have ${Math.floor(S.res.scrap)} scrap. The repair costs ${cost}.`, art: {}, choices: [`Repair it now (${cost} scrap)`, 'Later'] };
    },
    pick: (S, p, i) => { if (i !== 0) return; const r = S.rooms.find(x => x.id === p.room); if (r && r.broken && E.repair(S, r)) E.log(S, `Repaired the ${rname(r)}.`, 'good'); },
  };
  EV.moldcard = {
    view: (S, p) => {
      const r = S.rooms.find(x => x.id === p.room); if (!r || !r.mold) return { title: 'The mold is gone', text: 'Somebody already scrubbed it out.', art: {}, choices: ['Good'] };
      const loss = Math.round((1 - E.moldPenalty(r)) * 100);
      return { title: `Black mold in the ${rname(r)}`, text: `It is in the corners and under the tubs, and it is eating ${loss}% of what the ${rname(r)} makes. It spreads to the rooms beside it if you leave it.\n\nBurning it out takes 2 fuel, and whoever works there breathes the spores.`, art: {}, choices: ['Burn it out (2 fuel)', 'Later'] };
    },
    pick: (S, p, i) => { if (i !== 0) return; const r = S.rooms.find(x => x.id === p.room); if (r && r.mold && E.burnMold(S, r)) E.log(S, `Burned the mold out of the ${rname(r)}.`, 'good'); },
  };

  // --- 4. the food and water warnings offer real fixes
  const daysLeft = (S, k) => { const net = ((E.forecast(S)[k]) || 0) - (E.needs(S)[k] || 0); return net < 0 ? Math.floor((S.res[k] || 0) / -net) : 999; };
  const freeSlots = S => (S.slots || []).filter(s => !E.roomAt(S, s.row, s.col) && E.reachable(S, s.row, s.col));
  const spare = (S, not) => { const ps = home(S).filter(o => !o.away && o.room !== not); const idle = ps.filter(o => !o.room); if (idle.length) return idle[0]; return ps.filter(o => { const r = E.roomOf(S, o.room); return r && !VITAL.includes(r.type) && !['gate', 'clinic', 'quarantine'].includes(r.type); }).sort((a, b) => E.pool(b, 'survival') - E.pool(a, 'survival'))[0]; };
  const fixes = (S, k) => {
    const acts = [], rs = S.rooms.filter(r => (D.ROOMS[r.type] || {}).res === k);
    const up = rs.filter(r => !r.broken && E.upgradeCost(r)).sort((a, b) => a.tier - b.tier)[0];
    if (up) acts.push({ a: 'up', room: up.id, t: `Upgrade the ${rname(up)} to Tier ${up.tier + 1} (${E.upgradeCost(up)} scrap)` });
    const short = rs.find(r => !r.broken && E.workers(S, r).length < E.capOf(r)), v = short && spare(S, short.id);
    if (short && v) acts.push({ a: 'move', room: short.id, pid: v.id, t: `Move ${v.name} to the ${rname(short)}` });
    const types = Object.keys(D.ROOMS).filter(t => D.ROOMS[t].res === k && !D.ROOMS[t].unique && E.buildable(S).some(([x]) => x === t)).sort((a, b) => D.ROOMS[a].build - D.ROOMS[b].build);
    const ty = types[0], slot = ty && freeSlots(S).find(s => !D.ROOMS[ty].minRow || s.row >= D.ROOMS[ty].minRow);
    if (ty && slot) acts.push({ a: 'build', type: ty, row: slot.row, col: slot.col, t: `Build a ${D.ROOMS[ty].name} (${D.ROOMS[ty].build} scrap)` });
    else if (ty) acts.push({ a: 'dig', t: `Dig a new level to build on (${E.digCost(S)} scrap)` });
    return acts.slice(0, 3);
  };
  const doAct = (S, a) => {
    if (!a) return;
    if (a.a === 'up') { const r = S.rooms.find(x => x.id === a.room); if (r && E.upgrade(S, r)) E.log(S, `Upgraded the ${rname(r)} to Tier ${r.tier}.`, 'good'); }
    if (a.a === 'move') { const r = S.rooms.find(x => x.id === a.room), v = S.people.find(o => o.id === a.pid && o.alive); if (r && v && E.assign(S, v, r)) E.log(S, `${v.name} moved to the ${rname(r)}.`, 'good'); }
    if (a.a === 'build') { const r = E.build(S, a.type, { row: a.row, col: a.col }); if (r) { E.log(S, `Built a ${D.ROOMS[a.type].name}.`, 'good'); const v = spare(S, r.id); if (v) E.assign(S, v, r); } }
    if (a.a === 'dig' && E.dig(S)) E.log(S, 'Everyone took a turn with the shovels. There is a new level at the bottom of the shelter, ready to build on.', 'good');
  };
  if (EV.storewarn) {
    const sv = EV.storewarn.view;
    EV.storewarn.view = (S, p) => { const r = sv(S, p); try { p.acts = fixes(S, p.k); if (p.acts.length) { r.choices = [...p.acts.map(a => a.t), 'Not now']; r.text += '\n\nYou can do something about it right now:'; } } catch (e) { } return r; };
    EV.storewarn.pick = (S, p, i) => { try { doAct(S, (p.acts || [])[i]); } catch (e) { } };
  }
  EV.digtip = {
    view: S => ({ title: 'No room left to build', text: `Every space in the shelter has a room in it, and ${Math.floor(S.res.scrap)} scrap is sitting in the store doing nothing.\n\nThe "Dig a new level" button under the bottom of the shelter opens a whole new row of spaces. Deeper levels are safer from the rain, and some rooms can only go down there.`, art: {}, choices: [`Dig a new level now (${E.digCost(S)} scrap)`, 'Not yet'] }),
    pick: (S, p, i) => { if (i === 0) doAct(S, { a: 'dig' }); },
  };

  // --- 5. the prodstop card says what fixing it buys
  if (EV.prodstop) {
    const pv = EV.prodstop.view;
    EV.prodstop.view = (S, p) => {
      const r0 = pv(S, p);
      try {
        const r = S.rooms.find(x => x.id === p.room), rk = r && (D.ROOMS[r.type] || {}).res;
        if (r && rk && r.broken) {
          r.broken = false; const fixed = daysLeft(S, rk); r.broken = true;
          r0.text = String(r0.text).replace(/At this rate the (\w+) in the stores lasts about (\d+) days?\./, (m, res, n) => `While it is down, the ${res} lasts about ${n} day${n === '1' ? '' : 's'}. ${fixed >= 999 ? 'Fixed, the stores stop going down.' : `Fixed, about ${fixed}.`}`);
        }
      } catch (e) { }
      return r0;
    };
  }

  // --- 6. the top bar shows the fuel actually burned
  E.fuelUse = S => { if (!E.blackout(S)) return E.fuelBurn(S); const w = E.powerReason(S); return w && w.k === 'over' ? E.fuelBurn(S) : 0; };

  // --- 7. Q.U.E.S.T. does not speak before she introduces herself; repeated lines are cut
  if (EV.q_first) { const qp = EV.q_first.pick; EV.q_first.pick = (S, p, i) => { S.qMet = 1; return qp(S, p, i); }; }
  const lg0 = E.log;
  E.log = (S, t, k) => {
    t = String(t);
    if (/^Q\.U\.E\.S\.T\., unprompted: /.test(t) && !S.qMet && S.day < 60) t = t.replace(/^Q\.U\.E\.S\.T\., unprompted: /, "A calm woman's voice came out of a dead phone in somebody's bag, then went quiet: ");
    return lg0(S, t, k);
  };

  // --- 8. a job written in someone's arrival note is the job they talk about
  const BIOJOB = { 0: 'a school bus driver', 2: 'a dental hygienist', 6: 'a night-shift nurse', 8: 'an insurance salesman', 11: 'a youth pastor', 13: 'a butcher', 16: 'a librarian', 18: 'a trucker', 20: 'a cook on an oil rig' };
  const lf0 = E.life;
  if (lf0) E.life = p => { const L = lf0(p); if (p && p.bio != null && BIOJOB[p.bio] && L) L.job = BIOJOB[p.bio]; return L; };

  // --- 9. after the night: right dates, no lines from the dead, every death shown, no empty vital rooms
  const EPI = ['Nobody has sat in that spot since.', 'We kept the bunk empty for a week.', 'Somebody still sets out an extra cup.', 'Gone before we learned the whole story.', 'Their boots are still by the ladder.', 'We say the name at dinner.'];
  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length, staffed = new Map(S.rooms.map(r => [r.id, E.workers(S, r).length])), siteN = S.sites.length;
    const r = ed(S);
    try {
      // memorial dates match the day the death shows up in the log
      const fresh = (S.memorial || []).slice(m0);
      fresh.forEach(m => {
        m.day = S.day; if (!m.cls) m.cls = 'Survivor'; if (!m.ep) m.ep = EPI[(S.memorial.indexOf(m)) % EPI.length];
        const first = String(m.name).split(' ')[0], p = S.people.find(o => !o.alive && `${o.name} ${o.last}` === m.name); if (p) p.diedDay = S.day;
        if (m.dog) return;
        // lines they said that same night read as their last words
        S.log.forEach(e => { if (e.t.startsWith(`${first}: "`)) e.t = e.t.replace(`${first}: "`, `${first}, before lights-out: "`); });
        if (!S.log.some(e => e.t.includes(first)) && !S.queue.some(q => JSON.stringify(q.p || {}).includes(first))) E.log(S, `${first} is dead. ${String(m.why || '').replace(/\.?$/, '.')}`, 'bad');
      });
      if (S.over) return r;
      // no vital room goes empty because someone died or left
      S.rooms.forEach(rm => {
        if (!VITAL.includes(rm.type) || rm.broken || !staffed.get(rm.id) || E.workers(S, rm).length) return;
        const v = spare(S, rm.id);
        if (v && E.assign(S, v, rm)) E.log(S, `Nobody was left in the ${rname(rm)}, so ${v.name} took it over.`, 'bad');
        else E.log(S, `Nobody is working the ${rname(rm)} now. Drag someone in.`, 'bad');
      });
      // broken rooms that make no food or water still get a card
      S.brokeTold = S.brokeTold || {};
      S.rooms.forEach(rm => {
        const def = D.ROOMS[rm.type] || {};
        if (!rm.broken || def.res === 'food' || def.res === 'water') return;
        if (S.day - (S.brokeTold[rm.id] ?? -99) < 6 || S.queue.some(q => q.k === 'roombroke' && q.p.room === rm.id)) return;
        S.brokeTold[rm.id] = S.day; S.queue.push({ k: 'roombroke', p: { room: rm.id } });
      });
      // black mold on a food or water room
      S.moldTold = S.moldTold || {};
      S.rooms.forEach(rm => {
        const def = D.ROOMS[rm.type] || {};
        if (!rm.mold || rm.mold < 2 || (def.res !== 'food' && def.res !== 'water') || S.day - (S.moldTold[rm.id] ?? -99) < 10) return;
        S.moldTold[rm.id] = S.day; S.queue.push({ k: 'moldcard', p: { room: rm.id } });
      });
      // a full shelter with scrap to spend
      if (!freeSlots(S).length && S.res.scrap >= E.digCost(S) + 10 && S.day - (S.digTold ?? -99) >= 25) { S.digTold = S.day; S.queue.push({ k: 'digtip', p: {} }); }
      // the map keeps giving: picked-clean places recover, and new ones turn up
      const dry = S.sites.filter(s => s.visits >= 3 && s.status === 0 && S.day - (s.lastDay ?? 0) >= 30);
      if (dry.length && Math.random() < .25) { const s = pick(dry); s.status = 1; s.visits = 1; E.log(S, `Word on the radio: another group camped at ${s.name} and left in a hurry. Some of what they dropped is still there.`, 'good'); }
      const open = S.sites.filter(s => s.visits < 3 && !(s.visits && s.status === 0)).length;
      if (open < 3 && E.genSite && S.sites.length === siteN && S.sites.length < 40 && S.day - (S.newSiteDay ?? -99) >= 8) {
        S.newSiteDay = S.day; const places = Object.keys(globalThis.TOFU_SCAV_DATA.places).filter(p => !/crashed convoy/i.test(p)), ns = E.genSite(S, pick(places), Math.random() < .5);
        if (ns.status === 0) ns.status = 1; ns.known = true; S.sites.push(ns); E.log(S, `Someone on the Gate saw smoke over ${ns.name} on ${ns.street}. It's on the map now.`, 'good');
      }
    } catch (e) { }
    return r;
  };
  const sr0 = E.startRun;
  E.startRun = (S, siteId, ...a) => { const ok = sr0(S, siteId, ...a); if (ok) { const s = S.sites.find(x => x.id === siteId); if (s) s.lastDay = S.day; } return ok; };
})();

// --- "Fight it out" plays a round the way the autoplay does: patch the dying, use items, keep an action back to Block or Dodge
(function () {
  const E = globalThis.ShelterEngine, Q = E.Q; if (!Q || !Q.autoRound) return;
  const ar0 = Q.autoRound;
  Q.autoRound = S => {
    const B = globalThis.ShelterBot, q = S.quest, f = q && q.fight; if (!f) return;
    if (!B || !B.questStep) return ar0(S);
    const r0 = f.round;
    for (let n = 0; n < 60; n++) { if (!S.quest || S.quest.fight !== f || f.round !== r0 || !f.foes.some(x => x.hp > 0)) break; B.questStep(S); }
  };
})();

// ---------- Critic round 14 fixes (2026-11-30, invented for DB's review from an outside harsh reviewer):
// the infection meter warns you, the year keeps pressing after Day 50, deaths get cards in the right order,
// laws hold, warnings are honest, and the end of the year lands harder.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const rname = r => (D.ROOMS[r.type] || {}).name || 'room';

  // --- 1. honest choices: useless antibiotics are greyed out, and a sealed hatch stays sealed
  const LETIN = /^(Let (them|him|her) in|Bring them home|Tell them to come|Take (them|him|her) in|Open the hatch)/;
  const LETK = ['signal', 'gatecomer', 'checkpoint', 'kept'];
  const cur0 = E.current;
  E.current = S => {
    const c = cur0(S); if (!c || !Array.isArray(c.choices)) return c;
    try {
      let ch = c.choices.map(t => { t = String(t); if (t[0] !== '~' && /will not help/.test(t)) return '~' + t; return t; });
      if (E.lawOn && E.lawOn(S, 'sealed') && LETK.includes(c.key)) ch = ch.map(t => (t[0] !== '~' && LETIN.test(t) ? `~${t} (the law says the hatch stays shut)` : t));
      if (ch.every(t => t[0] === '~')) ch[ch.length - 1] = ch[ch.length - 1].slice(1);
      c.choices = ch;
    } catch (e) { }
    return c;
  };

  // --- 2. the infection meter speaks up at 24 and 28
  EV.dmdwarn = {
    view: (S, p) => {
      const x = S.people.find(o => o.id === p.id && o.alive); if (!x) return { title: 'Too late', text: 'It does not matter now.', art: {}, choices: ['Understood'] };
      const q = S.rooms.find(r => r.type === 'quarantine'), can = q && E.seal && E.sealed(S).length < E.cells(S) && !x.sealed; p.can = !!can;
      return { title: `${x.name} is at ${x.dmd} of 32`, text: `The black in ${x.name}'s veins is past the wrists now. At 32, the roll is made, and nobody comes back from a bad roll.\n\nEvery soaking in the black rain, every bite and every strange meal adds to it. Keep ${x.name} off runs and out of the rain.${can ? ' A Quarantine cell keeps everyone else safe if it happens.' : ''}`, art: { p: x.sprite }, choices: can ? ['Keep watching', `Seal ${x.name} in Quarantine now`] : ['Keep watching'] };
    },
    pick: (S, p, i) => { if (i !== 1 || !p.can) return; const x = S.people.find(o => o.id === p.id && o.alive); if (x && E.seal(S, x)) E.log(S, `${x.name} walked into the Quarantine cell without being asked twice.`, 'bad'); },
  };
  const dmdCheck = S => {
    E.humans(S).filter(p => p.alive && !p.damned && !p.away).forEach(p => {
      const w = p.dmdW || 0;
      if (p.dmd >= 28 && w < 28) { p.dmdW = 28; S.queue.push({ k: 'dmdwarn', p: { id: p.id } }); }
      else if (p.dmd >= 24 && w < 24) { p.dmdW = 24; E.log(S, `${p.name}'s infection is at ${p.dmd} of 32. Keep ${p.he === 'he' ? 'him' : 'her'} out of the rain.`, 'bad'); }
      else if (p.dmd < 20 && w) p.dmdW = 0;
    });
  };

  // --- 3. the year keeps pressing: spoilage, the cold months, debris near the end
  const fb0 = E.fuelBurn;
  E.fuelBurn = S => { const b = fb0(S); return b && S.day >= 150 && S.day < 250 ? b + 1 : b; };
  const out0 = E.outputOf;
  E.outputOf = (S, r, bo) => {
    let v = out0(S, r, bo);
    if (S.day >= 150 && S.day < 250 && r.type === 'grow') v *= .85;
    if (S.tiredDay === S.day) v *= .8;
    return Math.round(v * 10) / 10;
  };
  const season = S => {
    if (S.day === 150) S.queue.push({ k: 'note', p: { title: 'The cold months', text: 'The rain turned to black sleet overnight. The Generator has to work harder to keep the lamps and the heaters going, and the Grow Beds slow down under the cold.\n\nFor the next hundred days, every powered shelter burns 1 more fuel a day, and the Grow Beds make less.', art: {} } });
    if (S.day === 250) S.queue.push({ k: 'note', p: { title: 'The thaw', text: 'The sleet went back to rain. Somebody cried about it, which made everybody else laugh, which made them cry harder. The heaters are off. The Grow Beds are back to full.', art: {} } });
    if (S.day === 300) S.queue.push({ k: 'note', p: { title: 'Things falling', text: 'The first piece of the 11th Hour came down last night: not the thing itself, just a shard of its shadow, a burning stone the size of a car two streets over. The whole shelter felt it.\n\nFrom now on, debris comes down. The top level takes it first.', art: {} } });
    const food = S.res.food, need = Math.max(1, E.needs(S).food), keep = Math.max(60, need * 30);
    if (food > keep) { const cold = S.rooms.some(r => r.type === 'cold'), lost = Math.round((food - keep) * (cold ? .02 : .05) * 10) / 10; S.res.food = Math.round((food - lost) * 10) / 10; S.rotWeek = (S.rotWeek || 0) + lost; }
    if (S.day % 7 === 0 && (S.rotWeek || 0) >= 5) { E.log(S, `${Math.round(S.rotWeek)} food spoiled in the stores this week. There is more than anyone can eat before it turns.${S.rooms.some(r => r.type === 'cold') ? '' : ' A Cold Room would slow it down.'}`, 'bad'); S.rotWeek = 0; }
    if (S.day >= 300 && S.day < 365 && Math.random() < .08) {
      const top = Math.min(...S.rooms.map(r => r.row)), rs = S.rooms.filter(r => r.row === top && r.type !== 'gate' && !r.broken);
      if (rs.length) {
        const r = pick(rs); r.broken = true; const ws = E.workers(S, r); let hurt = '';
        if (ws.length && Math.random() < .5) { const w = pick(ws); w.hp = Math.max(1, w.hp - 4); hurt = ` ${w.name} was under it when the ceiling came in, and got out bleeding.`; }
        E.log(S, `Debris hit the surface right over the ${rname(r)}. It is broken.${hurt}`, 'bad');
      }
    }
  };

  // --- 4. "Double the watch" costs a day of work
  if (EV.threat) {
    const tp = EV.threat.pick, tv = EV.threat.view;
    EV.threat.view = (S, p) => { const v = tv(S, p); try { v.choices = v.choices.map(t => (/^Double the watch/.test(t) ? 'Double the watch tonight. Everyone sleeps in their boots (tomorrow\'s work at 80%)' : t)); if (S.threat && S.threat.under) v.text += '\n\nThe dogs keep putting their noses to the floor of the lowest level.'; } catch (e) { } return v; };
    EV.threat.pick = (S, p, i) => { if (i === 0) S.tiredDay = S.day + 1; return tp(S, p, i); };
  }

  // --- 5. names: strangers and dogs never share a name with anyone, living or dead
  E.takenNames = S => { const t = new Set(); S.people.forEach(o => t.add(o.name)); (S.memorial || []).forEach(m => t.add(String(m.name).split(' ')[0])); if (E.dogs) E.dogs(S).forEach(d => t.add(d.name)); if (E.kids) E.kids(S).forEach(k => t.add(k.name)); return t; };

  // --- 6. after the night: deaths get cards, bodies come last, the murder case closes, the strike counts
  const SAFE = /Gate|holding|Lost at|Bled out|Killed by|meter filled|Turned|Shot at 32|Executed|Exiled|Went with Q\.U\.E\.S\.T/;
  const DOGWHY = ['Died between its person and the thing trying to kill them.', 'Stood its ground at the door. It did not move back an inch.', 'Went for the throat of something three times its size.', 'Took the bite meant for its person.', 'Never stopped barking. Not until the end.'];
  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length;
    const r = ed(S);
    try {
      const fresh = (S.memorial || []).slice(m0);
      // dogs don't all die the same way
      fresh.filter(m => m.dog && /^Died between its person/.test(m.why)).forEach(m => { S.dogWhy = (S.dogWhy || 0) + 1; m.why = DOGWHY[S.dogWhy % DOGWHY.length]; });
      // a quiet death still gets a card
      if (fresh.length && fresh.length < 3) {
        let n = 0;
        fresh.forEach(m => {
          if (m.dog || n >= 2 || SAFE.test(m.why || '')) return;
          const first = String(m.name).split(' ')[0];
          if (S.queue.some(q => JSON.stringify(q.p || {}).includes(first))) return;
          n++; S.queue.push({ k: 'note', p: { title: m.name, text: `${String(m.why || 'Gone.').replace(/\.?$/, '.')}\n\n${m.ep || ''}`.trim(), art: { p: m.sprite } } });
        });
      }
      // the body card comes after the card that explains the death
      const bodies = S.queue.filter(q => q.k === 'body'); if (bodies.length) { S.queue = S.queue.filter(q => q.k !== 'body').concat(bodies); }
      if (S.over) return r;
      // the killer is dead: the nights go quiet
      const c = S.murder;
      if (c && !c.done) { const k = S.people.find(o => o.id === c.id); if (k && !k.alive) { c.done = 1; S.murderDone = 1; S.queue.push({ k: 'note', p: { title: 'The nights went quiet', text: `Nobody has been hurt in the dark since ${k.name} died. Nobody says it out loud. Somebody took ${k.name}'s name off the wall of the dead and wrote it again, smaller, at the very bottom, apart from the others.`, art: {} } }); } }
      dmdCheck(S); season(S);
      if (S.threat && !S.threat.underTold && S.threat.groups && !S.threat.groups.includes('human') && !S.threat.groups.includes('machine') && S.rooms.some(x => x.row >= 2) && S.day > 25) { S.threat.underTold = 1; S.threat.under = Math.random() < .18 ? 1 : 0; }
    } catch (e) { }
    return r;
  };
  // Q.U.E.S.T. taking someone counts on the end screen
  ['q_take'].forEach(k => { const ev = EV[k]; if (!ev || !ev.pick) return; const p0 = ev.pick; ev.pick = (S, p, i, E2) => { const before = S.people.filter(o => o.alive).length; const res = p0(S, p, i, E2); if (S.people.filter(o => o.alive).length < before) S.stat.quest = (S.stat.quest || 0) + 1; return res; }; });
})();

// --- every ending closes with who was there at the end, and who wasn't
(function () {
  const E = globalThis.ShelterEngine; if (!E.END) return;
  const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');
  const epi = S => {
    const alive = E.humans(S).filter(p => p.alive), dead = (S.memorial || []).filter(m => !m.dog), first = dead[0], last = dead[dead.length - 1];
    const L = E.leader && E.leader(S), oldest = alive.slice().sort((a, b) => (a.joined || 0) - (b.joined || 0))[0];
    const parts = [];
    parts.push(`${alive.length} of you were still breathing on the last day. ${dead.length} names were on the wall.`);
    if (first) parts.push(`The first name on it was ${first.name.split(' ')[0]}, on Day ${first.day}. ${last && last !== first ? `The last was ${last.name.split(' ')[0]}, on Day ${last.day}.` : ''}`.trim());
    if (oldest) parts.push(`${oldest.name} had been there since Day ${oldest.joined || 1}, and was the one who turned the lamps off.`);
    if (L) parts.push(`${L.name} wrote the last line in the log: ${S.day >= 365 ? '"Day 365. We are still counting."' : `"Day ${S.day}. Nobody left to read this."`}`);
    return parts.join(' ');
  };
  const BODY = ['stay', 'creek', 'harvest', 'fleet', 'loop', 'seats'];
  Object.entries(E.END).forEach(([k, e]) => { const x0 = e.x; e.x = S => { const ep = epi(S); return `${x0(S)}\n\n${BODY.includes(k) ? ep : ep.split('. ').slice(0, 2).join('. ').replace(/\.?$/, '.')}`; }; });
})();

// ---------- Critic round 15 fixes (2026-12-01, invented for DB's review from an outside harsh reviewer):
// big raids are readable and counterable, repairs come as one card, stripping rooms is not free money,
// Quarantine lets people out, a silenced Q.U.E.S.T. stays silent, and strangers' names stay theirs.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA, G = globalThis.GEN || { people: {} };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const rname = r => (D.ROOMS[r.type] || {}).name || 'room';
  const VITAL = ['filter', 'grow', 'generator', 'cellar', 'well', 'gate'];

  // --- 1. the raid warning says how bad it looks, and offers a barricade and concrete
  let barricade = false;
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, barricade ? Math.max(2, Math.round(budget * .72)) : budget, maxN);
  if (EV.threat) {
    const tv = EV.threat.view, tp = EV.threat.pick;
    EV.threat.view = (S, p) => {
      const v = tv(S, p);
      try {
        const gate = S.rooms.find(r => r.type === 'gate'), n = gate ? E.workers(S, gate).length : 0, big = S.day >= 180 || (S.threat && S.threat.groups && S.threat.groups.includes('machine') && S.day >= 120);
        v.text += `\n\nYou have ${n} on the Gate tonight.${big ? ' This is the biggest thing anyone has seen on the road this year. If the Gate falls, they go room to room.' : ''}`;
        p.base = v.choices.length;
        v.choices = v.choices.concat([`Barricade the Gate with everything loose (8 scrap)`]);
        if (S.threat && S.threat.under) v.choices.push('Pour concrete over the lowest floor (10 scrap)');
      } catch (e) { }
      return v;
    };
    EV.threat.pick = (S, p, i) => {
      if (p.base != null && i === p.base) { if (S.res.scrap >= 8) { S.res.scrap -= 8; S.barricadeDay = S.day; return E.log(S, 'Bunks, shelves and the spare door went up against the Gate. Whatever comes tonight comes through less.', 'good'); } return; }
      if (p.base != null && i === p.base + 1) { if (S.res.scrap >= 10 && S.threat) { S.res.scrap -= 10; S.threat.under = 0; return E.log(S, 'Wet concrete over the lowest floor, still warm when the lights went out. Nothing will dig through that tonight.', 'good'); } return; }
      return tp(S, p, i);
    };
  }

  // --- 2. stripping a room for parts costs half a rebuild to undo
  const rc0 = E.repairCost;
  E.repairCost = r => (r.stripped ? Math.ceil(((D.ROOMS[r.type] || {}).build || 20) / 2) : rc0(r));
  const rp0 = E.repair;
  E.repair = (S, r) => { const ok = rp0(S, r); if (ok) r.stripped = 0; return ok; };
  const ll0 = E.log;
  E.log = (S, t, k) => {
    t = String(t);
    const m = t.match(/^The (.+) was stripped for parts\.$/); if (m) { const r = S.rooms.find(x => x.broken && rname(x) === m[1] && !x.stripped); if (r) r.stripped = 1; }
    if (S.qoff && /^Q\.U\.E\.S\.T\./.test(t)) return;
    return ll0(S, t, k);
  };

  // --- 3. one repair card, not a pile of them
  EV.repairall = {
    view: (S, p) => {
      const br = S.rooms.filter(r => r.broken), cost = br.reduce((a, r) => a + E.repairCost(r), 0);
      if (!br.length) return { title: 'Nothing broken', text: 'Somebody already got to it.', art: {}, choices: ['Good'] };
      const lines = br.map(r => `${rname(r)}: ${E.repairCost(r)} scrap${r.stripped ? ' (stripped for parts)' : ''}`);
      return { title: `${br.length} rooms are broken`, text: `${lines.join('\n')}\n\nYou have ${Math.floor(S.res.scrap)} scrap. Food, water, power and the Gate get fixed first.`, art: {}, choices: [`Repair everything (${cost} scrap)`, 'Repair what we can, most important first', 'Later'] };
    },
    pick: (S, p, i) => {
      if (i === 2) return;
      const br = S.rooms.filter(r => r.broken).sort((a, b) => (VITAL.includes(b.type) ? 1 : 0) - (VITAL.includes(a.type) ? 1 : 0)); let n = 0;
      br.forEach(r => { if (E.repair(S, r)) n++; });
      E.log(S, n ? `Repaired ${n} room${n === 1 ? '' : 's'}.${n < br.length ? ` ${br.length - n} still broken.` : ''}` : 'Not enough scrap to fix anything.', n ? 'good' : 'bad');
    },
  };

  // --- 4. names strangers used stay theirs
  const seen = S => (S.seenNames = S.seenNames || []);
  const gv = EV.gatecomer && EV.gatecomer.view;
  if (gv) EV.gatecomer.view = (S, p, E2) => { const v = gv(S, p, E2); try { if (p.who && p.who.name && !seen(S).includes(p.who.name)) seen(S).push(p.who.name); } catch (e) { } return v; };
  const tn0 = E.takenNames;
  E.takenNames = S => { const t = tn0 ? tn0(S) : new Set(); seen(S).forEach(n => t.add(n)); return t; };
  const un0 = E.uniqueName;
  E.uniqueName = (S, p) => {
    if (un0) un0(S, p);
    if (p.viewer || !S.seenNames || !S.seenNames.includes(p.name)) return;
    const t = E.takenNames(S);
    const opts = Object.keys(G.people).filter(k => G.people[k] === (p.he === 'he' ? 'he' : 'she')).map(k => k[0].toUpperCase() + k.slice(1)).filter(n => !t.has(n));
    if (opts.length) p.name = pick(opts);
  };

  // --- 5. a new face with no story gets their life instead of nothing
  const say0 = E.say;
  E.say = (S, title, text, art) => {
    try {
      if (title === 'New face' && /^[^.\n]+, [A-Za-z ]+\.$/.test(String(text))) { const full = String(text).split(',')[0], x = S.people.find(o => o.alive && `${o.name} ${o.last}` === full); if (x && E.lifeText) { const L = E.lifeText(x); text = `${text} ${L.line}${L.scar ? ` ${L.scar}` : ''}`; } }
    } catch (e) { }
    return say0(S, title, text, art);
  };

  // --- 6. after the night
  const ed = E.endDay;
  E.endDay = S => {
    barricade = S.barricadeDay === S.day;
    let r;
    try { r = ed(S); } finally { barricade = false; }
    try {
      if (S.over) return r;
      // a silenced Q.U.E.S.T. stays silent
      if (S.qoff) S.queue = S.queue.filter(q => !(['quest', 'questmsg'].includes(q.k) || (q.k === 'note' && /Q\.U\.E\.S\.T\./.test((q.p && q.p.title) || ''))));
      // Quarantine lets out people who were only being careful
      S.people.forEach(p => {
        if (!p.alive || !p.sealed || p.ill || p.wait || p.damned || p.dmd >= 32) { p.sealN = 0; return; }
        p.sealN = (p.sealN || 0) + 1;
        if (p.sealN >= 4 && E.unseal) { E.unseal(S, p); p.sealN = 0; E.log(S, `${p.name} was let out of Quarantine. Four days, and no sign of anything.`, 'good'); }
      });
      // repairs: one card when more than one room is down
      const bk = ['prodstop', 'roombroke'], rq = S.queue.filter(q => bk.includes(q.k) && (q.k !== 'prodstop' || (S.rooms.find(x => x.id === q.p.room) || {}).broken));
      if (rq.length >= 2 || (rq.length && S.rooms.filter(x => x.broken).length >= 3)) { S.queue = S.queue.filter(q => !rq.includes(q)); if (!S.queue.some(q => q.k === 'repairall')) S.queue.push({ k: 'repairall', p: {} }); }
    } catch (e) { }
    return r;
  };
})();

// ---------- Critic round 16 fixes (2026-12-01, invented for DB's review from an outside harsh reviewer):
// the last hundred days can be survived and climbed out of, the raid report counts every death,
// bodies only come home when there is a body, and repeated lines and laws stop repeating.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- 1. late raids grow slower, so a strong Gate can still hold in the autumn
  const d0 = E.dif;
  E.dif = S => { const d = d0(S); if (!S || !S.day || S.day <= 250) return d; return Object.assign({}, d, { raidB: d.raidB * .8 }); };

  // --- 2. a way back from a broken shelter: the street still has cars to strip
  EV.salvage = {
    view: S => ({ title: 'Nothing left to fix with', text: `${S.rooms.filter(r => r.broken).length} rooms are broken and the scrap bin is empty. Somebody points out the obvious: the street above is full of dead cars, and every one of them is a toolbox.\n\nIt means a day in the rain for whoever goes.`, art: {}, choices: ['Send two people to strip the cars (+20 scrap, both risk the rain)', 'Not yet'] }),
    pick: (S, p, i) => {
      if (i !== 0) return;
      const ps = home(S).filter(o => !o.away).sort((a, b) => a.dmd - b.dmd).slice(0, 2);
      S.res.scrap += 20; ps.forEach(o => { if (E.expose) E.expose(S, o, 1, 5, 'black rain'); });
      E.log(S, `${ps.map(o => o.name).join(' and ')} came back soaked, with a wheelbarrow of alternators, wire and bolts. +20 scrap.`, 'good');
    },
  };

  // --- 3. the Gate tells you early how many it needs
  const gateCheck = S => {
    if (S.day < 25 || S.day - (S.gateTold ?? -99) < 15) return;
    const g = S.rooms.find(r => r.type === 'gate'); if (!g) return;
    const want = Math.min(E.capOf(g), Math.max(2, Math.ceil(E.humans(S).filter(o => o.alive && !o.away).length * .15))), have = E.workers(S, g).length;
    if (have < want) { S.gateTold = S.day; E.log(S, `The Gate has ${have} on it. With ${(n => `${n} ${n === 1 ? 'person' : 'people'}`)(E.humans(S).filter(o => o.alive).length)} to protect, it needs at least ${want}, or whatever breaks through goes room to room.`, 'bad'); }
  };

  // --- 4. the "biggest yet" line only when it is, and law requests don't nag
  if (EV.threat) {
    const tv = EV.threat.view;
    EV.threat.view = (S, p) => {
      const v = tv(S, p);
      if (/biggest thing anyone has seen/.test(v.text)) {
        if (p.big == null) { p.big = S.day - (S.bigSaid ?? -99) >= 60 ? 1 : 0; if (p.big) S.bigSaid = S.day; }
        if (!p.big) v.text = v.text.replace(' This is the biggest thing anyone has seen on the road this year. If the Gate falls, they go room to room.', ' If the Gate falls, they go room to room.');
      }
      return v;
    };
  }
  const lawSeen = S => (S.lawSeen = S.lawSeen || {});

  // --- 5. the raid report counts everyone who died that night
  if (EV.raid) {
    const rv = EV.raid.view;
    EV.raid.view = (S, p) => {
      const v = rv(S, p);
      if (p.dn && p.dn.length && /Nobody died\./.test(v.text)) v.text = v.text.replace('Nobody died.', `${p.dn.join(', ').replace(/, ([^,]*)$/, ' and $1')} did not live to see the morning.`);
      return v;
    };
  }

  // --- 6. a Damned kept in Quarantine for weeks gets asked about
  EV.longcell = {
    view: (S, p) => { const x = S.people.find(o => o.id === p.id && o.alive); if (!x) return { title: 'The cell is empty', text: 'Nobody is in there now.', art: {}, choices: ['Understood'] }; return { title: `${x.name}, day ${p.n} in the cell`, text: `${x.name} has been behind the Quarantine wire for ${p.n} days. ${x.he === 'he' ? 'He' : 'She'} is still ${x.he === 'he' ? 'himself' : 'herself'}, mostly. ${x.he === 'he' ? 'He' : 'She'} asks every morning if today is the day.\n\nA cell is a bed somebody sick can't use.`, art: { p: x.sprite }, choices: ['Let them out to work', 'Keep the door shut'] }; },
    pick: (S, p, i) => { const x = S.people.find(o => o.id === p.id && o.alive); if (!x) return; if (i === 0 && E.unseal) { E.unseal(S, x); E.log(S, `${x.name} walked out of the cell. Some people moved their bunks.`, 'bad'); } else x.cellAsk = S.day; },
  };

  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length, q0 = S.queue.length;
    const r = ed(S);
    try {
      const fresh = (S.memorial || []).slice(m0).filter(m => !m.dog);
      // the raid card names every death of the night
      const raid = S.queue.find(q => q.k === 'raid');
      if (raid && fresh.length) raid.p.dn = fresh.filter(m => /Gate|holding|Bled out|Killed|Lost at|got in|tore/i.test(m.why || '')).map(m => m.name.split(' ')[0]);
      // no body card for someone who died out on the road
      S.queue.forEach(q => { if (q.k === 'body' && q.p && q.p.ids) q.p.ids = q.p.ids.filter(id => { const o = S.people.find(x => x.id === id); return !(o && /taken on the road|Left behind|road|went with|walked out|Lost at (?!the shelter|Gate|Generator|Rain|Grow|Mushroom|Workshop|Clinic|Common|Bunks|Radio|Lab|Quarantine|Nursery|Reloading|Guard|Training|Trade|Mess|Cold|Kennel|School|Vault|Well|Geo|Entry)/i.test(o.why || '')); }); });
      S.queue = S.queue.filter(q => q.k !== 'body' || !q.p || !q.p.ids || q.p.ids.length);
      // law requests: the same law is not asked about again for 40 days
      S.queue = S.queue.filter(q => { if (q.k !== 'lawprompt') return true; const k = q.p && q.p.k, ls = lawSeen(S); if (k && S.day - (ls[k] ?? -99) < 40 && S.queue.indexOf(q) >= q0) return false; if (k) ls[k] = S.day; return true; });
      if (S.over) return r;
      // only one repair card every four days
      if (S.queue.some(q => q.k === 'repairall')) { if (S.day - (S.repAsk ?? -99) < 4) S.queue = S.queue.filter(q => q.k !== 'repairall'); else S.repAsk = S.day; }
      // a way back when everything is broken
      if (S.rooms.filter(x => x.broken).length >= 3 && S.res.scrap < 6 && S.day - (S.salvAsk ?? -99) >= 12 && home(S).length >= 2) { S.salvAsk = S.day; S.queue.push({ k: 'salvage', p: {} }); }
      gateCheck(S);
      // a Damned kept sealed for a long time
      S.people.forEach(p => { if (!p.alive || !p.sealed || !p.damned) { p.cellN = 0; return; } p.cellN = (p.cellN || 0) + 1; if (p.cellN >= 20 && S.day - (p.cellAsk ?? -99) >= 20 && !S.queue.some(q => q.k === 'longcell')) { p.cellAsk = S.day; S.queue.push({ k: 'longcell', p: { id: p.id, n: p.cellN } }); } });
    } catch (e) { }
    return r;
  };

  // --- 7. a job in an arrival note never goes to a child
  const lf = E.life;
  if (lf) E.life = p => { const L = lf(p); if (L && L.age < 19 && p.bio != null && !L.kidFixed) { L.kidFixed = 1; L.job = pick(['a kid who hated school', 'a sixth grader', 'a paperboy for a week', 'a high school student']); } return L; };
  // a silenced Q.U.E.S.T. doesn't send notes either
  const sy = E.say;
  E.say = (S, title, text, art) => { if (S && S.qoff && /Q\.U\.E\.S\.T\./.test(String(title)) && !/^Silence/.test(String(title))) return; return sy(S, title, text, art); };
})();

// ---------- Critic round 17 fixes (2026-12-01, invented for DB's review from an outside harsh reviewer):
// the dead don't come home from runs, the Gate warning knows its own size, raids grow more evenly,
// the stores spoil sooner, the advice stops keeping every Damned, and payments say their odds.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- 1. an even danger curve: no extra raid growth after Day 140, a little less food instead
  const d0 = E.dif;
  E.dif = S => { const d = d0(S); if (!S || !S.day || S.day <= 140) return d; return Object.assign({}, d, { raidB: d.raidB / 1.2 * 1.06, yield: d.yield * .95 }); };

  // --- 2. payments and "Fight it out" say their odds
  if (EV.threat) {
    const tv = EV.threat.view;
    EV.threat.view = (S, p) => { const v = tv(S, p); v.choices = v.choices.map(t => (/Leave a payment on the hatch/.test(t) && !/in 10/.test(t) ? t.replace(/\)$/, '; about 6 times in 10 they take it and go)') : /Lights out, total silence/.test(t) && !/in 10/.test(t) ? `${t} (about 4 times in 10 it works)` : t)); return v; };
  }

  // --- 3. the autoplay advice doesn't keep a Damned when the shelter is big enough to grieve
  setTimeout(() => { const B = globalThis.ShelterBot;
  if (B && B.choose) { const ch0 = B.choose; B.choose = (S, c) => { if (c && c.key === 'kept') return home(S).length >= 6 ? 2 : 0; return ch0(S, c); }; } }, 0);

  // --- 4. tunnels say what would have stopped them
  if (EV.raid) {
    const rv = EV.raid.view;
    EV.raid.view = (S, p) => { const v = rv(S, p); if (/dug in from underneath/.test(p.kind || '') && !/concrete/.test(v.text)) v.text += '\n\nThe Gate never saw them. Concrete over the lowest floor, poured the day a warning comes, is the only thing that stops diggers.'; return v; };
  }

  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length;
    const r = ed(S);
    try {
      // the dead don't come back from runs in the same night's log
      const fresh = (S.memorial || []).slice(m0).filter(m => !m.dog).map(m => String(m.name).split(' ')[0]);
      if (fresh.length) S.log = S.log.filter(e => !fresh.some(n => new RegExp(`(^|[ ,])${n}( and [A-Z][a-z]+)? came back from`).test(e.t)));
      // stores past three weeks of eating spoil faster
      const need = Math.max(1, E.needs(S).food), keep = Math.max(50, need * 20);
      if (S.res.food > keep) { const cold = S.rooms.some(x => x.type === 'cold'); S.res.food = Math.round((S.res.food - (S.res.food - keep) * (cold ? .03 : .06)) * 10) / 10; }
      if (S.over) return r;
      // the Gate warning knows how many the Gate can hold
      const g = S.rooms.find(x => x.type === 'gate');
      if (g && S.day >= 25) {
        const cap = E.capOf(g), want = Math.max(2, Math.ceil(home(S).length / 5)), have = E.workers(S, g).length;
        if (want > cap && have >= cap && S.day - (S.gateFullTold ?? -99) >= 40) { S.gateFullTold = S.day; E.log(S, `The Gate is full at ${cap}. A shelter of ${home(S).length} needs more than one door can hold: upgrade the Gate, or build traps, a turret and a steel door onto it.`, 'bad'); }
      }
    } catch (e) { }
    return r;
  };
})();

// ---------- "Make it a better game" (2026-12-01, DB asked for all six, invented for DB's review):
// a hard back half (upkeep grows, raiders steal, one crisis a season), stories that don't repeat,
// cards that check who is alive and where, endings that are set up, and danger you can read.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const alive = (S, id) => S.people.some(o => o.id === id && o.alive);
  const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || 'nobody');

  // ===== 1. the second half stays hard
  // more mouths cost more as the year wears on: rations, repairs, heat
  const nd0 = E.needs;
  E.needs = S => { const n = nd0(S); const f = 1 + Math.max(0, (S.day || 0) - 150) / 900; n.food *= f; n.water *= f; return n; };
  // raiders who get past the Gate take a share of a fat storeroom
  const steal = (S, raid) => {
    const took = [];
    [['food', 60], ['rounds', 60], ['meds', 15], ['fuel', 30]].forEach(([k, keep]) => { const v = S.res[k] || 0; if (v > keep) { const n = Math.round((v - keep) * .25); if (n > 0) { S.res[k] = v - n; took.push(`${n} ${D.RES_NAME[k].toLowerCase()}`); } } });
    if (took.length) raid.p.stolen = took;
  };
  if (EV.raid) { const rv = EV.raid.view; EV.raid.view = (S, p) => { const v = rv(S, p); if (p.stolen && p.stolen.length && !/carried off/.test(v.text)) v.text += `\n\nOn the way out they carried off ${list(p.stolen)}. A full storeroom is a reason to come back.`; return v; }; }
  // a crisis every season
  const CRISIS = {
    130: 'blight', 200: 'siege', 270: 'deluge', 330: 'fever',
  };
  EV.blight = {
    view: S => ({ title: 'Grey blight', text: 'A grey fur is spreading across the Grow Beds, leaf by leaf. By tomorrow it will be in every tray. The old-timers say you burn it out or you live with it.', art: {}, choices: ['Burn the beds and replant (10 fuel, 10 scrap; no harvest for 5 days)', 'Live with it (the Grow Beds make half for 25 days)'] }),
    pick: (S, p, i) => { if (i === 0 && S.res.fuel >= 10 && S.res.scrap >= 10) { S.res.fuel -= 10; S.res.scrap -= 10; S.blight = { until: S.day + 5, mult: 0 }; return E.log(S, 'The Grow Beds burned all night. The smoke tasted like bread.', 'bad'); } S.blight = { until: S.day + 25, mult: .5 }; E.log(S, 'The blight stays. The Grow Beds limp along at half.', 'bad'); },
  };
  EV.siege = {
    view: S => { const fee = Math.round(S.res.food * .3 + 10), r = Math.round(S.res.rounds * .3 + 10); return { title: 'Camped on the road', text: `Trucks have been parked on the road since dawn, a dozen of them, with fires going. Nobody comes to the hatch. They are just waiting, and everyone knows what for.\n\nThey will come every night until they get what they want, or until there is nobody left to want it.`, art: {}, choices: [`${S.res.food < fee || S.res.rounds < r ? '~' : ''}Pay them to leave (${fee} food, ${r} rounds)`, 'Hold the Gate for three nights', 'Go dark and hope they lose interest (about 5 times in 10)'] }; },
    pick: (S, p, i) => {
      const fee = Math.round(S.res.food * .3 + 10), r = Math.round(S.res.rounds * .3 + 10);
      if (i === 0 && S.res.food >= fee && S.res.rounds >= r) { S.res.food -= fee; S.res.rounds -= r; return E.log(S, 'The trucks left at noon. Somebody spat in the dirt where they had been.', 'bad'); }
      if (i === 2 && Math.random() < .5) return E.log(S, 'Three days in the dark, whispering. On the fourth morning the road was empty.', 'good');
      S.siege = S.day + 3; E.log(S, 'Everyone to the Gate. Three nights.', 'bad');
    },
  };
  EV.deluge = {
    view: S => ({ title: 'The water is coming in', text: 'Three days of black rain and the ground is full. Water is pouring through the walls of the lowest level, and it is rising faster than buckets can move it.', art: {}, choices: [`${S.res.scrap < 20 || S.res.fuel < 5 ? '~' : ''}Run the pumps all night and seal the walls (20 scrap, 5 fuel)`, 'Pull everyone up and let it take the bottom floor'] }),
    pick: (S, p, i) => { if (i === 0 && S.res.scrap >= 20 && S.res.fuel >= 5) { S.res.scrap -= 20; S.res.fuel -= 5; return E.log(S, 'The pumps ran until the belts smoked. The floor held.', 'good'); } const low = Math.max(...S.rooms.map(r => r.row)); const rs = S.rooms.filter(r => r.row === low && r.type !== 'gate'); rs.forEach(r => { r.broken = true; }); E.log(S, `The lowest level is under black water. ${rs.length} room${rs.length === 1 ? ' is' : 's are'} broken.`, 'bad'); },
  };
  EV.fever = {
    view: S => ({ title: 'A fever with no name', text: 'It came in with the last run. Sweats, then a rash like black lace, then the coughing. Three people have it this morning. By tonight it will be everyone who shares a bunk with them.', art: {}, choices: [`${S.res.meds < 15 || S.res.fuel < 10 ? '~' : ''}Burn the bedding and boil everything (15 Med supplies, 10 fuel)`, 'Ride it out'] }),
    pick: (S, p, i) => { if (i === 0 && S.res.meds >= 15 && S.res.fuel >= 10) { S.res.meds -= 15; S.res.fuel -= 10; return E.log(S, 'Every blanket in the shelter went into the fire. It stopped at three.', 'good'); } home(S).forEach(o => { if (Math.random() < .4 && E.sicken) E.sicken(S, o, 'influenza'); }); E.log(S, 'The fever went through the bunks like a rumour.', 'bad'); },
  };
  const out0 = E.outputOf;
  E.outputOf = (S, r, bo) => { let v = out0(S, r, bo); if (S.blight && S.day < S.blight.until && r.type === 'grow') v = Math.round(v * S.blight.mult * 10) / 10; return v; };

  // ===== 2. stories don't repeat
  const FLAVOR = ['birthday', 'sprout', 'letters', 'rainstop', 'mercenary', 'headcount', 'wallname', 'sleepwalk', 'polaroid', 'hum', 'cult', 'leak', 'drone', 'goodnight', 'spoiled', 'genfail', 'bitten', 'streak', 'hoarder', 'rats', 'wedding', 'quarrel', 'flood', 'rotnote', 'questmsg'];
  const CAP = { found_survivors: 4, quarrel: 3, rotnote: 3, genfail: 3, questmsg: 3 };
  // new late-year scenes, each once
  const LATE = [
    [160, 'The last coffee', 'Somebody found a jar of instant coffee in the lining of a dead man\'s coat on a run. There are maybe twenty spoonfuls in it. The whole shelter stood in line for one sip each, and nobody cheated, and that was the strangest part.'],
    [190, 'A drawing on the wall', 'One of the kids drew the shelter on the wall of the Common Room in charcoal: every room, every person, stick figures with names under them. The dead are in it too, in a corner, holding hands. Nobody has had the heart to rub them out.'],
    [235, 'The census', 'Somebody started a book: every name, where they came from, what they did before. It is already half full of people who are not here any more. Everyone takes a turn writing their own page.'],
    [285, 'Snow', 'It snowed. Real snow, white for a whole hour before the black came back into it. People went up the ladder one at a time to stand in it and look up with their mouths open.'],
    [345, 'Last letters', 'With the sky the way it is, people started writing letters to nobody. They are stacked in a biscuit tin by the hatch. The plan is to leave it on the surface, at the end, for whoever comes next.'],
  ];

  // ===== 3. every card checks who is alive and where
  const DEATHK = ['body', 'passing', 'losses', 'lastnight', 'kept', 'note', 'raid', 'crime_mbody', 'crime_again', 'runreport', 'cleared', 'at32'];
  const ids = p => { if (!p) return []; const out = []; ['id', 'a', 'b', 'who2', 'pid'].forEach(k => { if (typeof p[k] === 'number') out.push(p[k]); }); return out; };
  const purge = S => { if (!S || !S.queue) return; S.queue = S.queue.filter(q => !(!DEATHK.includes(q.k) && EV[q.k] && ids(q.p).some(id => S.people.some(o => o.id === id) && !alive(S, id)))); };
  const dc0 = E.decide;
  E.decide = (S, i) => { const r = dc0(S, i); try { purge(S); } catch (e) { } return r; };
  E.purgeCards = purge;
  // family doesn't fall in love, and nobody does with a child
  E.kinOf = (S, a, b) => {
    if (!a || !b) return true;
    if (a.mom === b.id || a.dad === b.id || b.mom === a.id || b.dad === a.id) return true;
    if ((a.mom && a.mom === b.mom) || (a.dad && a.dad === b.dad)) return true;
    const la = E.life ? E.life(a) : null, lb = E.life ? E.life(b) : null;
    if ((la && la.age < 18) || (lb && lb.age < 18)) return true;
    if (a.cameWith === b.id || b.cameWith === a.id) return true;
    return false;
  };
  // dogs are introduced when they arrive
  const nd = E.newDog;
  if (nd) E.newDog = (S, o = {}) => { const d = nd(S, o); if (!o.born || o.born < S.day) E.log(S, `${d.name}, a ${d.breed}, has a place by the stove now.`, 'good'); return d; };

  // ===== 4. endings are set up, and the last night is a real night
  const OMEN = [
    [120, S => ({ title: 'Lights over the hills', text: 'Three lights crossed the sky last night, slow and in a line, then stopped dead and went out one by one. They were not planes. Nobody has seen a plane in a year. Somebody wrote the time on the wall, just in case it matters.' })],
    [215, S => (S.qoff ? { title: 'The dead radio hums', text: 'The radio you pulled apart hummed last night, with no batteries in it. Ten short tones, then nothing. Nobody wants to say what that sounded like.' } : { title: 'Ten', text: 'Q.U.E.S.T. counted out loud on the radio last night, slowly, from one to ten, and named a place after each number. Soa. Mergos. Aos. Osav. When somebody asked her why, she said "So you will know where you are, if it comes to that."' })],
    [305, S => ({ title: 'Somebody else is listening', text: 'There is a second signal under the static now, on a band nobody uses: a slow pulse, like a lighthouse, in a code nobody knows. It started the night the first debris came down. It is getting closer.' })],
  ];
  EV.lastnight2 = {
    view: S => { const h = home(S); return { title: 'The last night', text: `Tomorrow it lands. There are ${h.length} of you: ${list(h.map(o => o.name))}.\n\nNobody is working. The lamps are all on, because what is the fuel for now. Somebody is reading the census book out loud, every page, the living and the dead.\n\nWhere do you spend it?`, art: {}, choices: ['Together in the Common Room, telling the old stories', 'On the Gate, watching the sky until the end', 'Down in the deepest room, holding on'] }; },
    pick: (S, p, i) => { S.lastNight = i; E.log(S, ['Everybody told one story. Nobody told a sad one.', 'They watched it fill the sky. Nobody looked away.', 'They held hands in the deepest room and counted heartbeats.'][i], 'good'); },
  };
  if (E.END) Object.values(E.END).forEach(e => { const x0 = e.x; e.x = S => { let t = x0(S); if (S.qoff) t = t.replace('"Day 365. We are still counting."', '"Day 365. We are still here."'); if (S.lastNight != null) t += `\n\n${['They spent the last night in the Common Room, telling stories.', 'They spent the last night on the Gate, watching it come.', 'They spent the last night in the deepest room, holding on to each other.'][S.lastNight]}`; return t; }; });

  // ===== 5. danger you can read
  if (EV.threat) {
    const tv = EV.threat.view;
    EV.threat.view = (S, p) => {
      const v = tv(S, p);
      try {
        const g = S.rooms.find(r => r.type === 'gate'), guards = g ? E.workers(S, g).length : 0, hum = E.humans(S).length;
        const est = (Math.max(guards, 1) * 1.35 + Math.min(S.day, 220) * .018 + Math.max(0, Math.min(S.day, 200) - 60) * .008 + Math.max(0, hum - 12) * .3) * E.dif(S).raidB;
        const defs = g && E.hasDef ? ['alarm', 'traps', 'door', 'flood', 'turret'].filter(k => E.hasDef(g, k)).length : 0;
        const power = guards * 1.6 + defs * 1.2 + (S.barricadeDay === S.day ? 2 : 0);
        const word = est <= power ? 'The Gate should hold, if nobody makes a mistake.' : est <= power * 1.5 ? 'It will be close. One more on the Gate, or a barricade, would change it.' : 'They outnumber what you have on the Gate. Barricade it, or put more people on it.';
        if (!/should hold|will be close|outnumber what you have/.test(v.text)) v.text += `\n\nSizing them up: ${word}`;
      } catch (e) { }
      return v;
    };
  }

  // ===== the night
  const ed = E.endDay;
  E.endDay = S => {
    const q0 = S.queue.length;
    const r = ed(S);
    try {
      // raiders take a share when the Gate falls
      const raid = S.queue.find(q => q.k === 'raid' && q.p && q.p.breached && !q.p.stolen);
      if (raid && S.day > 60) steal(S, raid);
      if (S.over) return r;
      // flavor cards: once (or a few times) a game
      S.evN = S.evN || {};
      S.queue = S.queue.filter((q, i) => {
        if (i < q0 || !FLAVOR.includes(q.k)) return true;
        const n = S.evN[q.k] || 0; if (n >= (CAP[q.k] || 1)) return false; S.evN[q.k] = n + 1; return true;
      });
      // shakes: after two cards, the rest are a line in the log
      S.shakeN = S.shakeN || 0;
      S.queue = S.queue.filter((q, i) => { if (i < q0 || q.k !== 'shakes') return true; S.shakeN++; if (S.shakeN <= 2) return true; const x = S.people.find(o => o.id === q.p.id && o.alive); if (x) { x.exh += 1; E.addStress(S, x, 1); E.log(S, `${x.name} can't stop shaking now either.`, 'bad'); } return false; });
      // the seasonal crises
      if (CRISIS[S.day] && !S.queue.some(q => q.k === CRISIS[S.day])) S.queue.push({ k: CRISIS[S.day], p: {} });
      if (S.siege && S.day <= S.siege && home(S).length) S.threat = { groups: ['human'], known: true, siege: 1 };
      // late scenes and omens
      LATE.forEach(([d, t, x]) => { if (S.day === d) S.queue.push({ k: 'note', p: { title: t, text: x, art: {} } }); });
      OMEN.forEach(([d, f]) => { if (S.day === d) S.queue.push({ k: 'note', p: Object.assign({ art: {} }, f(S)) }); });
      if (S.day === 364 && home(S).length) S.queue.push({ k: 'lastnight2', p: {} });
      purge(S);
    } catch (e) { }
    return r;
  };
})();

// ---------- Critics x3, round 1 fixes (2026-12-01, invented for DB's review):
// every attack is warned, stores are capped tighter, death reports agree, staying below means something,
// names never double up, and the repeat cards cool down.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');

  // --- 1. tighter stores from the middle of the year
  const sc0 = E.storeCaps;
  E.storeCaps = S => { const c = sc0(S); if (!S || (S.day || 0) < 75) return c; return Object.assign({}, c, { food: Math.round(c.food * .7), water: Math.round(c.water * .75), meds: Math.round(c.meds * .7), rounds: Math.round((c.rounds || 500) * .6) }); };
  // the toll grows with the year, not with whatever you have stockpiled
  if (EV.toll && EV.toll.make) { const tm = EV.toll.make; EV.toll.make = (S, E2) => { const r = tm(S, E2); r.ask = Math.min(r.ask, 20 + Math.round(S.day / 4)); return r; }; }

  // --- 2. the raid report always matches the bodies
  if (EV.raid) {
    const rv = EV.raid.view;
    EV.raid.view = (S, p) => {
      const v = rv(S, p);
      if (/Nobody died\./.test(v.text)) {
        const dn = (S.memorial || []).filter(m => !m.dog && m.day >= S.day - 1 && /Gate|holding|Bled out|Killed|Lost at|got in|tore/i.test(m.why || '')).map(m => m.name.split(' ')[0]);
        if (dn.length) v.text = v.text.replace('Nobody died.', `${list(dn)} did not live to see the morning.`);
      }
      return v;
    };
  }

  // --- 3. staying below: a real last stand, no voice telling you where it falls
  const sm0 = E.strikeMercy;
  E.strikeMercy = S => (S.qoff || S.stayed ? false : sm0 ? sm0(S) : false);
  const say0 = E.say;
  E.say = (S, title, text, art) => {
    if (title === 'Below' && /switched her off for the last time/.test(String(text))) {
      const h = home(S);
      text = `You switched her off for the last time. The radio went dead in the middle of a word.\n\nThen you went down to the deepest room you have: ${list(h.map(o => o.name))}. Somebody brought the census book. Somebody brought the dog. Above you the sky started coming apart, piece by piece, and every piece found the ground.\n\nThree weeks. That is how long the old calculations said the worst of it would last. Nobody is telling you where it will fall now. You will have to live through it the hard way.`;
    }
    return say0(S, title, text, art);
  };

  // --- 4. names: a person never shares a name with a dog, and strangers are not "a woman" before you meet them
  const un0 = E.uniqueName;
  E.uniqueName = (S, p) => {
    if (un0) un0(S, p);
    if (p.viewer || !E.dogs || !E.dogs(S).some(d => d.name === p.name)) return;
    const t = E.takenNames ? E.takenNames(S) : new Set(), G = globalThis.GEN || { people: {} };
    const opts = Object.keys(G.people).filter(k => G.people[k] === (p.he === 'he' ? 'he' : 'she')).map(k => k[0].toUpperCase() + k.slice(1)).filter(n => !t.has(n));
    if (opts.length) p.name = pick(opts);
  };
  // pups are introduced too
  const nd = E.newDog;
  if (nd) E.newDog = (S, o = {}) => { const d = nd(S, o); if (o.born === S.day) E.log(S, `A pup was born in the Kennel. Somebody named it ${d.name}.`, 'good'); return d; };

  // --- 5. cooldowns on the cards that kept coming back
  const COOL = { theft: 30, still: 60, sickdog: 45, hungerstrike: 60, kitchenrevolt: 60, photo: 999, confession: 999, flare: 30, caravan: 10, toll: 20 };

  const ed = E.endDay;
  E.endDay = S => {
    const q0 = S.queue.length;
    const r = ed(S);
    try {
      if (S.over) return r;
      // every attack is warned the day before
      if (S.threat && !S.threat.known && home(S).length) {
        S.threat.known = true;
        if (!S.queue.some(q => q.k === 'threat')) S.queue.push({ k: 'threat', p: {} });
      }
      // diggers are sized up on the warning, so the concrete is on offer
      if (S.threat && !S.threat.underTold && S.threat.groups && !S.threat.groups.includes('human') && !S.threat.groups.includes('machine') && S.rooms.some(x => x.row >= 2) && S.day > 25) { S.threat.underTold = 1; S.threat.under = Math.random() < .18 ? 1 : 0; }
      // cooldowns
      S.coolT = S.coolT || {};
      S.queue = S.queue.filter((q, i) => { if (i < q0 || !COOL[q.k]) return true; if (S.day - (S.coolT[q.k] ?? -999) < COOL[q.k]) return false; S.coolT[q.k] = S.day; return true; });
      // after three weeks of falling sky, it is over
      if (S.stayed && !S.raidNow && (S.lastDone || (S.day >= S.stayed + 22 && !S.lastPend)) && E.humans(S).length && E.finish) E.finish(S, 'stay');
    } catch (e) { }
    return r;
  };
  // the last-night roll call counts everyone who will see the morning
  if (EV.lastnight2) {
    const lv = EV.lastnight2.view;
    EV.lastnight2.view = S => { const v = lv(S); const all = E.humans(S).filter(o => o.alive && !o.away); v.text = v.text.replace(/There are \d+ of you: [^.]*\./, `There are ${all.length} of you: ${list(all.map(o => o.name))}.`); return v; };
  }
})();

// ---------- Critics x3, round 2 fixes (2026-12-01, invented for DB's review):
// cards that count food count what is coming in too, the Gate warning learns from real nights,
// stockpiles spoil against what people actually eat, runners tire, and fewer cards repeat.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const net = (S, k) => ((E.forecast(S)[k]) || 0) - (E.needs(S)[k] || 0);
  const daysLeft = (S, k) => { const n = net(S, k); return n < 0 ? Math.floor((S.res[k] || 0) / -n) : 999; };

  // --- 1. the body card counts food the honest way
  if (EV.body) {
    const bv = EV.body.view;
    EV.body.view = (S, p, E2) => {
      const v = bv(S, p, E2);
      const d = daysLeft(S, 'food');
      v.text = String(v.text).replace(/There is food for \d+ more days?\. Everyone has done the same math\./, d >= 999 ? 'There is still food on the shelves, and more coming in. Nobody needs to say the obvious thing.' : d <= 3 ? `There is food for ${d} more day${d === 1 ? '' : 's'}, at the rate it is going. Everyone has done the same math.` : 'There is still food on the shelves. For now.');
      return v;
    };
  }
  // a store warning never fires while the stores are filling
  // (handled after the night below)

  // --- 2. the Gate warning learns from real nights
  if (EV.raid) {
    const rv = EV.raid.view;
    EV.raid.view = (S, p) => {
      const v = rv(S, p);
      if (!p.histed) { p.histed = 1; const g = S.rooms.find(r => r.type === 'gate'); (S.raidHist = S.raidHist || []).push({ d: S.day, g: g ? E.workers(S, g).length : 0, fell: !!p.breached }); S.raidHist = S.raidHist.slice(-6); }
      return v;
    };
  }
  if (EV.threat) {
    const tv = EV.threat.view;
    EV.threat.view = (S, p) => {
      const v = tv(S, p);
      const g = S.rooms.find(r => r.type === 'gate'), n = g ? E.workers(S, g).length : 0, h = (S.raidHist || []).slice(-4);
      let word;
      if (!h.length) word = 'Nobody here has seen a raid yet. Nobody knows.';
      else {
        const held = h.filter(x => !x.fell).length, lastFell = h.filter(x => x.fell).slice(-1)[0];
        word = `The last ${h.length} raid${h.length === 1 ? '' : 's'}: the Gate held ${held} time${held === 1 ? '' : 's'}.${lastFell ? ` The last time it fell, it had ${lastFell.g} on it. Tonight it has ${n}.` : ''}`;
      }
      v.text = String(v.text).replace(/\n\nSizing them up: [^\n]*/, `\n\nSizing them up: ${word}`);
      v.choices = v.choices.map(t => t.replace('about 6 times in 10 they take it and go', 'about half the time they take it and go'));
      return v;
    };
  }

  // --- 3. runners tire: the same legs two days running cost something
  const sr0 = E.startRun;
  E.startRun = (S, siteId, ids, ...a) => {
    const ok = sr0(S, siteId, ids, ...a);
    if (ok) (ids || []).forEach(id => { const p = S.people.find(o => o.id === id); if (!p) return; if (p.lastRun === S.day - 1) { p.exh = (p.exh || 0) + 1; if (!p.tiredTold || S.day - p.tiredTold > 10) { p.tiredTold = S.day; E.log(S, `${p.name} has been out two days running. ${p.he === 'he' ? 'His' : 'Her'} legs are going. Rest someone, or send someone fresh.`, 'bad'); } } p.lastRun = S.day; });
    return ok;
  };

  // --- 4. fewer repeats
  if (EV.gatecomer && EV.gatecomer.make) { const gm = EV.gatecomer.make; EV.gatecomer.make = (S, E2) => { const r = gm(S, E2); if (r.mimic && (S.mimicN || 0) >= 2) r.mimic = false; if (r.mimic) S.mimicN = (S.mimicN || 0) + 1; return r; }; }
  const AFTER = [' put half of what was in the bag on the table anyway, and said thank you twice.', ' set the bag down in the middle of the floor and stepped back from it, like it might bite.', ' emptied the bag onto the table without being asked, one can at a time, counting under their breath.', ' kept one thing from the bag, a photo, and handed over the rest.'];
  const say0 = E.say;
  E.say = (S, title, text, art) => {
    if (/ joins you$/.test(String(title)) && /put half of what was in the bag on the table anyway, and said thank you twice\./.test(String(text))) { S.bagN = (S.bagN || 0) + 1; text = String(text).replace(' put half of what was in the bag on the table anyway, and said thank you twice.', AFTER[S.bagN % AFTER.length]); }
    return say0(S, title, text, art);
  };
  const lg0 = E.log;
  E.log = (S, t, k) => { t = String(t); if (/^Let all \d+ in/.test(t)) t = t.replace(/^Let all (\d+) in/, (m, n) => (n === '2' ? 'Let both in' : m)); return lg0(S, t, k); };

  // --- 5. the "still themselves" card is quieter after the first few
  const ed = E.endDay;
  E.endDay = S => {
    const q0 = S.queue.length;
    const r = ed(S);
    try {
      // spoilage counts what people really eat, not the whole stock
      const need = Math.max(1, E.needs(S).food), keep = Math.max(50, need * 10);
      if (S.res.food > keep) { const cold = S.rooms.some(x => x.type === 'cold'); S.res.food = Math.round((S.res.food - (S.res.food - keep) * (cold ? .04 : .08)) * 10) / 10; }
      const wkeep = Math.max(60, E.needs(S).water * 12); if (S.res.water > wkeep) S.res.water = Math.round((S.res.water - (S.res.water - wkeep) * .05) * 10) / 10;
      if (S.over) return r;
      // no store warning while the stores are rising
      S.queue = S.queue.filter((q, i) => !(i >= q0 && q.k === 'storewarn' && net(S, q.p.k) >= 0));
      // after three "still themselves" cards, the rest are a line in the log
      S.clearN = S.clearN || 0;
      S.queue = S.queue.filter((q, i) => { if (i < q0 || q.k !== 'cleared') return true; S.clearN++; if (S.clearN <= 3) return true; const x = S.people.find(o => o.id === q.p.id); if (x) E.log(S, `${x.name} came through the wait, still ${x.name}. Somebody exhaled.`, 'good'); return false; });
      // no infection warning for someone who just came through the wait
      S.queue = S.queue.filter(q => { if (q.k !== 'dmdwarn') return true; const x = S.people.find(o => o.id === q.p.id); return x && x.alive && !x.wait && x.dmd < 32 && !x.sealedOk; });
    } catch (e) { }
    return r;
  };
})();

// ---------- Critics x3, round 3 fixes (2026-12-01, invented for DB's review):
// after the 11th Hour the surface is closed, sealed people stay sealed, bodies are named once,
// raids you fight yourself count in the history, and the mid-year stores are tighter.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const list = a => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');

  // --- 1. after the 11th Hour: nobody goes up, nobody comes in
  const sr0 = E.startRun;
  E.startRun = (S, siteId, ids, ...a) => {
    if (S.stayed || S.day > 365) return false;
    ids = (ids || []).filter(id => { const p = S.people.find(o => o.id === id); return p && p.alive && !p.sealed && !p.away; });
    if (!ids.length) return false;
    return sr0(S, siteId, ids, ...a);
  };
  if (E.Q && E.Q.available) { const qa = E.Q.available; E.Q.available = S => (S.stayed || S.day > 365 ? [] : qa(S)); }

  // the epilogue names the people who are really there at the end
  if (E.END) Object.values(E.END).forEach(e => {
    const x0 = e.x;
    e.x = S => String(x0(S)).replace(/"Day 365\. We are still (counting|here)\."/, m => `"Day ${S.day}. We are still here."`).replace(/(\d+) of you were still breathing on the last day\./, () => `${E.humans(S).filter(o => o.alive).length} of you were still breathing on the last day.`);
  });

  // --- 2. bodies are named once; nobody dead gets a 32 card
  const cur0 = E.current;
  E.current = S => {
    const q = S.queue[0];
    if (q && q.k === 'body' && q.p && q.p.ids) q.p.ids = [...new Set(q.p.ids)];
    if (q && q.k === 'at32' && q.p && q.p.id && !S.people.some(o => o.id === q.p.id && o.alive) && S.queue.length > 1) S.queue.shift();
    return cur0(S);
  };

  // --- 3. tighter stores from mid-year
  const sc0 = E.storeCaps;
  E.storeCaps = S => { const c = sc0(S); if (!S || (S.day || 0) < 90) return c; return Object.assign({}, c, { food: Math.round(c.food * .8), rounds: Math.round(c.rounds * .75) }); };

  // --- 4. raids you fight yourself count in the history
  if (E.Q && E.Q.back) {
    const qb = E.Q.back;
    E.Q.back = S => {
      const q = S.quest, defend = q && q.defend, before = (S.memorial || []).length;
      const r = qb(S);
      try {
        if (defend && !S.quest) {
          const dead = (S.memorial || []).slice(before).filter(m => !m.dog).length, g = S.rooms.find(x => x.type === 'gate');
          (S.raidHist = S.raidHist || []).push({ d: S.day, g: g ? E.workers(S, g).length : 0, fell: dead > 0 }); S.raidHist = S.raidHist.slice(-6);
        }
      } catch (e) { }
      return r;
    };
  }

  // --- 5. more Quarantine cells as the shelter grows
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      if (S.over) return r;
      if (S.stayed || S.day > 365) S.queue = S.queue.filter(q => !['found_survivors', 'signal', 'gatecomer', 'caravan', 'toll', 'knocks', 'mercenary'].includes(q.k));
      const cells = E.cells ? E.cells(S) : 0, want = Math.ceil(E.humans(S).length / 12);
      if (cells < want && S.day - (S.cellTold ?? -99) >= 30 && S.day > 30) { S.cellTold = S.day; E.log(S, `One Quarantine cell for ${E.humans(S).length} people. When two people hit 32 on the same night, one of them waits in the bunks. Build another Quarantine.`, 'bad'); }
    } catch (e) { }
    return r;
  };

  // --- 6. the autoplay advice only butchers when the food is really gone
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => { if (c && c.key === 'body') { const n = E.needs(S).food, f = (E.forecast(S).food || 0); return S.res.food < n * 1.5 && f < n ? 2 : 0; } return ch0(S, c); }; }, 0);
})();

// ---------- Critics x3, round 4 fixes (2026-12-01, invented for DB's review):
// threats raised by a card during the day still get a warning, the raid record counts what really happened,
// full storerooms say so, Quarantine and the last days at 30+ are real choices, quests don't repeat forever.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- 1. any threat raised during the day is announced before nightfall
  const dc0 = E.decide;
  E.decide = (S, i) => {
    const r = dc0(S, i);
    try { if (S.threat && !S.threat.known && !S.over && home(S).length) { S.threat.known = true; E.log(S, E.threatText(S.threat), 'bad'); if (!S.queue.some(q => q.k === 'threat')) S.queue.push({ k: 'threat', p: {} }); } } catch (e) { }
    return r;
  };
  // the raid record: a fight you play counts as held unless it was lost
  if (E.Q && E.Q.back) {
    const qb = E.Q.back;
    E.Q.back = S => {
      const q = S.quest, defend = q && q.defend, failed = q && q.rep && q.rep.failed;
      const n0 = (S.raidHist || []).length;
      const r = qb(S);
      try { if (defend && S.raidHist && S.raidHist.length > n0) S.raidHist[S.raidHist.length - 1].fell = !!failed; } catch (e) { }
      return r;
    };
  }

  // --- 2. a full storeroom says so
  const capCheck = S => {
    const caps = E.storeCaps(S); S.capTold = S.capTold || {};
    ['food', 'water', 'meds', 'rounds'].forEach(k => {
      if (caps[k] == null || (S.res[k] || 0) < caps[k] - .5 || S.day - (S.capTold[k] ?? -99) < 20) return;
      S.capTold[k] = S.day;
      E.log(S, `The ${D.RES_NAME[k].toLowerCase()} store is full at ${Math.round(caps[k])}. Anything more is left behind or spoils. Trade it at the caravan, or build storage.`, '');
    });
  };

  // --- 3. Quarantine as a card with a button, and a real choice at 30+
  EV.buildq = {
    view: S => { const slot = (S.slots || []).find(s => !E.roomAt(S, s.row, s.col) && E.reachable(S, s.row, s.col)), cost = D.ROOMS.quarantine ? D.ROOMS.quarantine.build : 20; return { title: 'One cell is not enough', text: `There ${E.cells(S) === 1 ? 'is one Quarantine cell' : `are ${E.cells(S)} Quarantine cells`} for ${E.humans(S).length} people. When two people reach 32 on the same night, one of them waits in the bunks, next to everyone else.`, art: {}, choices: slot ? [`${S.res.scrap < cost ? '~' : ''}Build another Quarantine (${cost} scrap)`, 'Not now'] : ['There is no room to build one. Not now'] }; },
    pick: (S, p, i) => { if (i !== 0) return; const slot = (S.slots || []).find(s => !E.roomAt(S, s.row, s.col) && E.reachable(S, s.row, s.col)); if (slot && E.build(S, 'quarantine', slot)) E.log(S, 'Another Quarantine cell, bolted and scrubbed.', 'good'); },
  };
  if (EV.dmdwarn) {
    const dv = EV.dmdwarn.view, dp = EV.dmdwarn.pick;
    EV.dmdwarn.view = (S, p) => { const v = dv(S, p); const x = S.people.find(o => o.id === p.id && o.alive); if (x && !v.choices.some(c => /road/.test(c))) { p.roadIdx = v.choices.length; v.choices = v.choices.concat([`Let ${x.name} take the road, before it happens`]); } return v; };
    EV.dmdwarn.pick = (S, p, i) => { if (p.roadIdx != null && i === p.roadIdx) { const x = S.people.find(o => o.id === p.id && o.alive); if (x) { E.kill(S, x, 'Walked out into the rain before the end. Nobody stopped them.'); E.log(S, `${x.name} hugged everyone at the hatch, took a pack and a lamp, and walked up the road without looking back.`, 'bad'); } return; } return dp(S, p, i); };
  }

  // --- 4. quests don't repeat forever
  if (E.Q && E.Q.available) { const qa = E.Q.available; E.Q.available = S => qa(S).filter(q => ((S.qcount || {})[q.k] || 0) < 5); }

  // --- 5. small honesty fixes
  if (EV.refugees && EV.refugees.make) { const rm = EV.refugees.make; EV.refugees.make = S => { const r = rm(S); if (r.n < 2) r.n = 2; return r; }; }

  const ed = E.endDay;
  E.endDay = S => {
    const q0 = S.queue.length;
    const r = ed(S);
    try {
      if (S.over) return r;
      capCheck(S);
      // a clue card past the third piece is not shown again
      S.queue = S.queue.filter((q, i) => { if (i < q0 || q.k !== 'note' || !/\(3 of 3 pieces\.\)/.test((q.p && q.p.text) || '')) return true; if (S.clue3) return false; S.clue3 = 1; return true; });
      // nobody dragged away on the road gets a body card
      S.queue.forEach(q => { if (q.k === 'body' && q.p && q.p.ids) q.p.ids = q.p.ids.filter(id => { const o = S.people.find(x => x.id === id); return !(o && /taken|dragged|road|carried off|left behind|walked out|went with/i.test(o.why || '')); }); });
      S.queue = S.queue.filter(q => q.k !== 'body' || !q.p || !q.p.ids || q.p.ids.length);
      // Quarantine nudge becomes a card every 40 days
      if (E.cells && E.cells(S) < Math.ceil(E.humans(S).length / 12) && S.day > 40 && S.day - (S.bqAsk ?? -99) >= 40) { S.bqAsk = S.day; S.queue.push({ k: 'buildq', p: {} }); }
    } catch (e) { }
    return r;
  };
})();

// ---------- Critics x3, round 5 fixes (2026-12-01, invented for DB's review):
// the raid record counts every raid, Quarantine counts its real cells, people near 32 stay home,
// antibiotics can be traded, temperament lines and barks don't loop, and Hollow Creek is foreshadowed.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- 1. the raid record: every raid counts, every breach counts
  const BREACH = /got past the Gate|Something got in|dug up through the floor|The Gate fell|tore through the shelter/;
  const lg0 = E.log;
  E.log = (S, t, k) => { try { if (S && BREACH.test(String(t)) && S.breachDay !== S.day) { S.breachDay = S.day; S.breachN = (S.breachN || 0) + 1; } } catch (e) { } return lg0(S, t, k); };
  if (EV.threat) {
    const tv = EV.threat.view;
    EV.threat.view = (S, p) => {
      const v = tv(S, p);
      const n = (S.stat && S.stat.raids) || 0, fell = Math.min(n, S.breachN || 0), g = S.rooms.find(r => r.type === 'gate'), on = g ? E.workers(S, g).length : 0;
      const word = n ? `${n} raid${n === 1 ? '' : 's'} so far: the Gate held ${n - fell} time${n - fell === 1 ? '' : 's'} and fell ${fell}. Tonight it has ${on} on it.` : `This is the first. Tonight the Gate has ${on} on it.`;
      v.text = String(v.text).replace(/\n\nSizing them up: [^\n]*/, `\n\nSizing them up: ${word}`);
      return v;
    };
  }

  // --- 2. Quarantine counts its real cells
  const lg1 = E.log;
  E.log = (S, t, k) => { t = String(t); if (/^One Quarantine cell for \d+ people\./.test(t)) { const c = E.cells ? E.cells(S) : 1; t = t.replace(/^One Quarantine cell for/, `${c === 1 ? 'One Quarantine cell' : `${c} Quarantine cells`} for`); } return lg1(S, t, k); };

  // --- 3. nobody at 26 or more goes out on a run, if someone else can
  const sr0 = E.startRun;
  E.startRun = (S, siteId, ids, ...a) => {
    const all = (ids || []).map(id => S.people.find(o => o.id === id)).filter(Boolean), ok = all.filter(p => p.dmd < 26);
    if (ok.length && ok.length < all.length) { all.filter(p => p.dmd >= 26).forEach(p => E.log(S, `${p.name} stayed behind. At ${p.dmd} of 32, one more soaking could be the last.`, '')); ids = ok.map(p => p.id); }
    return sr0(S, siteId, ids, ...a);
  };

  // --- 4. antibiotics have a use: the caravan takes them
  if (EV.caravan) {
    const cv = EV.caravan.view, cp = EV.caravan.pick;
    EV.caravan.view = (S, p, E2) => { const v = cv(S, p, E2); if (!p.refuse && Array.isArray(v.choices) && !v.choices.some(c => /antibiotic/.test(c))) { p.abIdx = v.choices.length - 1; v.choices.splice(p.abIdx, 0, `${((E.items(S).antibiotics) || 0) < 4 ? '~' : ''}Trade 4 antibiotic courses for 10 Med supplies`); } return v; };
    EV.caravan.pick = (S, p, i, E2) => { if (p.abIdx != null) { if (i === p.abIdx) { const it = E.items(S); if ((it.antibiotics || 0) >= 4) { it.antibiotics -= 4; S.res.meds += 10; E.log(S, 'Four courses of antibiotics went up the ladder. Ten Med supplies came down.', 'good'); } return; } if (i > p.abIdx) i--; } return cp(S, p, i, E2); };
  }

  // --- 5. temperament lines and barks cool down
  const ok0 = E.logOk;
  E.logOk = (S, t) => {
    t = String(t || '');
    if (/made them talk|said grace|beans came up|^[A-Z][a-z]+: "/.test(t)) {
      const key = t.replace(/\b[A-Z][a-z]+\b/g, 'X').slice(0, 80); S.lineSeen = S.lineSeen || {};
      const cd = /made them talk/.test(t) ? 15 : 35;
      if (S.day - (S.lineSeen[key] ?? -999) < cd) return false;
      S.lineSeen[key] = S.day;
    }
    return ok0 ? ok0(S, t) : true;
  };

  // --- 6. Hollow Creek is foreshadowed, and the dogs are introduced at the start
  const OMEN = [
    [150, 'Meat from Hollow Creek', 'The last trade from Hollow Creek came wrapped in newspaper: good meat, a lot of it, more than anyone has seen in months. Nobody asked what animal. Somebody found a ring in the stew and put it in a jar and did not say anything.'],
    [255, 'Fewer of them every time', 'Hollow Creek\'s traders were fewer this time, and fatter. Abe smiled with all his teeth and asked how many of you there are now, and wrote the number down.'],
  ];
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      if (S.over) return r;
      OMEN.forEach(([d, t, x]) => { if (S.day === d && S.rival) S.queue.push({ k: 'note', p: { title: t, text: x, art: {} } }); });
      if (S.day === 2 && E.dogs) { const ds = E.dogs(S).filter(d => d.alive); if (ds.length) E.log(S, `The dogs: ${ds.map(d => `${d.name} the ${d.breed}`).join(', ')}. They sleep by the stove and wake at every sound.`, 'good'); }
    } catch (e) { }
    return r;
  };
})();

// --- the autoplay advice pours concrete when the dogs smell diggers
setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => { if (c && c.key === 'threat' && Array.isArray(c.choices)) { const i = c.choices.findIndex(t => /^Pour concrete/.test(t)); if (i >= 0 && S.res.scrap >= 10) return i; } return ch0(S, c); }; }, 0);

// ---------- Critics x3, round 6 fixes (2026-12-01, invented for DB's review):
// every threat gets its card, runs with someone too close to 32 don't leave half-empty,
// lost Gate fights count as falls, storeroom shrinks are explained, and after the strike the world goes quiet.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- 2. a lost Gate fight counts as a fall
  if (E.Q && E.Q.back) {
    const qb = E.Q.back;
    E.Q.back = S => { const q = S.quest; const r = qb(S); try { if (q && q.defend && q.rep && q.rep.failed && S.breachDay !== S.day) { S.breachDay = S.day; S.breachN = (S.breachN || 0) + 1; } } catch (e) { } return r; };
  }

  // --- 3. bodies of people taken on the road never come home, checked again when the card shows
  const cur0 = E.current;
  E.current = S => {
    const q = S.queue[0];
    if (q && q.k === 'body' && q.p && q.p.ids) { q.p.ids = q.p.ids.filter(id => { const o = S.people.find(x => x.id === id); return !(o && /taken|dragged|road|carried off|left behind|walked out|went with/i.test(o.why || '')); }); if (!q.p.ids.length) { if (S.queue.length > 1) S.queue.shift(); else { q.k = 'note'; q.p = { title: 'Nothing to bring home', text: 'There was nothing left on the road to bring home. Somebody scratched a name on the Wall anyway.', art: {} }; } } }
    return cur0(S);
  };

  // --- 4. after the strike the world goes quiet, and the ending knows about Hollow Creek
  if (E.END && E.END.stay) {
    const sx = E.END.stay.x;
    E.END.stay.x = S => { let t = sx(S); if (S.rival) t = t.replace('You are the last people on Earth', 'Nobody has heard from Hollow Creek since the sky fell. You might be the last people on Earth'); return t; };
  }

  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      if (S.over) return r;
      // every known threat gets a warning card, every time
      if (S.threat && S.threat.known && (S.threat.under || S.day - (S.thrCard ?? -99) >= 4) && !S.queue.some(q => q.k === 'threat') && home(S).length) { S.thrCard = S.day; S.queue.push({ k: 'threat', p: {} }); }
      // the storeroom shrinks are explained
      if (S.day === 75 || S.day === 90) S.queue.push({ k: 'note', p: { title: 'The storeroom is failing', text: 'The shelves in the storeroom are bowing, the seals on the water drums are cracking, and the damp is in everything. It holds less than it did.\n\nAnything past what it can hold now is lost. A Cold Room and upgrades to the rooms that make things help.', art: {} } });
      // after the strike, nobody comes to the Gate but the things from below
      if (S.stayed || S.day > 365) {
        if (S.threat && S.threat.groups && S.threat.groups.includes('human')) S.threat = null;
        S.queue = S.queue.filter(q => !/^rv_/.test(q.k) && !['toll', 'threat'].includes(q.k) || (q.k === 'threat' && S.threat));
      }
    } catch (e) { }
    return r;
  };
})();

// ---------- Critics x3, round 7 fixes (2026-12-01, invented for DB's review):
// the back half bites (raids keep growing), a silenced Q.U.E.S.T. is silent everywhere, the butcher choice
// only shows when hunger is real, kids are kids, every fallen Gate counts, and the seal law covers runs.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const net = (S, k) => ((E.forecast(S)[k]) || 0) - (E.needs(S)[k] || 0);

  // --- 1. raids keep growing through the back half
  const d0 = E.dif;
  E.dif = S => { const d = d0(S); if (!S || !S.day || S.day <= 180) return d; return Object.assign({}, d, { raidB: d.raidB * (1 + (Math.min(S.day, 365) - 180) / 900) }); };

  // --- 2. every fallen Gate counts
  if (EV.raid) { const rv = EV.raid.view; EV.raid.view = (S, p) => { if (p.breached && !p.counted && S.breachDay !== S.day) { p.counted = 1; S.breachDay = S.day; S.breachN = (S.breachN || 0) + 1; } return rv(S, p); }; }

  // --- 3. the butcher choice only when the hunger is real
  if (EV.body) {
    const bv = EV.body.view;
    EV.body.view = (S, p, E2) => { const v = bv(S, p, E2); const n = Math.max(1, E.needs(S).food); if (!p.law && v.choices.length === 3 && (net(S, 'food') >= 0 || S.res.food >= n * 6)) v.choices = v.choices.slice(0, 2); return v; };
  }

  // --- 4. kids are kids: no adult keepsakes, no adult jobs
  const KIDKEEP = ['a stuffed rabbit with one ear', 'a plastic dinosaur', 'a school photo, creased down the middle', 'a friendship bracelet', 'a library card for a library that is gone'];
  const lf = E.life;
  if (lf) E.life = p => { const L = lf(p); if (L && L.age < 16 && !L.kidKeep) { L.kidKeep = 1; L.keep = pick(KIDKEEP); } return L; };

  // --- 5. a silenced Q.U.E.S.T. is silent everywhere
  const QKEYS = ['quest', 'questmsg', 'q_count', 'q_deep', 'q_take', 'q_rival', 'q_seats', 'q_mid', 'drone'];
  if (E.Q && E.Q.available) { const qa = E.Q.available; E.Q.available = S => qa(S).filter(q => !(S.qoff && /relay|quest|avatar|q\.u\.e\.s\.t/i.test(`${q.k} ${q.name || ''}`))); }

  // --- 6. the seal law covers people brought home from runs too
  const cur0 = E.current;
  E.current = S => {
    const c = cur0(S);
    try {
      if (false && c && c.key === 'found_survivors') c.choices = c.choices.map((t, i) => (i === 0 && t[0] !== '~' ? `~${t} (the law says the hatch stays shut)` : t));
    } catch (e) { }
    return c;
  };

  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      if (S.qoff) S.queue = S.queue.filter(q => !QKEYS.includes(q.k));
    } catch (e) { }
    return r;
  };
})();

// ---------- Critics x3, round 8 fixes (2026-12-01, invented for DB's review):
// the dead do nothing in the night's log, fix cards only offer what you can nearly afford,
// and the caravan takes spare fuel.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;

  // --- 1. the dead do nothing in the night they die
  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length;
    const r = ed(S);
    try {
      const dead = (S.memorial || []).slice(m0).filter(m => !m.dog).map(m => String(m.name).split(' ')[0]);
      if (dead.length) S.log = S.log.filter(e => e.k === 'bad' || !dead.some(n => new RegExp(`^${n} (spoke|reached|came back|snapped|took|moved|started|sat|is over|is well)`).test(e.t)));
    } catch (e) { }
    return r;
  };

  // --- 2. warning cards only offer fixes within reach
  if (EV.storewarn) {
    const sv = EV.storewarn.view;
    EV.storewarn.view = (S, p) => {
      const v = sv(S, p);
      try {
        if (p.acts && p.acts.length) {
          const cost = a => { const m = String(a.t).match(/\((\d+) scrap\)/); return m ? +m[1] : 0; };
          const keep = p.acts.filter(a => cost(a) <= S.res.scrap + 15);
          if (keep.length !== p.acts.length) { p.acts = keep; v.choices = keep.length ? [...keep.map(a => a.t), 'Not now'] : ['Understood']; if (!keep.length) v.text = String(v.text).replace('\n\nYou can do something about it right now:', '\n\nNothing you can afford fixes it today. A run for food, or a trade, might.'); }
        }
      } catch (e) { }
      return v;
    };
  }

  // --- 3. the caravan takes spare fuel too
  if (EV.caravan) {
    const cv = EV.caravan.view, cp = EV.caravan.pick;
    EV.caravan.view = (S, p, E2) => { const v = cv(S, p, E2); if (!p.refuse && Array.isArray(v.choices) && !v.choices.some(c => /fuel for/.test(c))) { p.fuelIdx = v.choices.length - 1; v.choices.splice(p.fuelIdx, 0, `${S.res.fuel < 15 ? '~' : ''}Trade 15 fuel for 8 food`); } return v; };
    EV.caravan.pick = (S, p, i, E2) => { if (p.fuelIdx != null) { if (i === p.fuelIdx) { if (S.res.fuel >= 15) { S.res.fuel -= 15; S.res.food += 8; E.log(S, 'Fifteen fuel in jerry cans went up the ladder. Eight cans of food came down.', 'good'); } return; } if (i > p.fuelIdx) i--; } return cp(S, p, i, E2); };
  }
})();

// ---------- Critics x3, round 9 fixes (2026-12-01, invented for DB's review):
// nobody runs alone because a partner was quietly held back, dogs get a card when they arrive,
// low fuel warns ahead, and the seal law stops the knock at the hatch too.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;

  // --- 1. if holding someone back would leave a runner alone, the run doesn't go
  const sr0 = E.startRun;
  E.startRun = (S, siteId, ids, ...a) => {
    const all = (ids || []).map(id => S.people.find(o => o.id === id)).filter(Boolean);
    const ok = all.filter(p => p.alive && !p.sealed && p.dmd < 26);
    if (all.length >= 2 && ok.length < 2) {
      const subs = E.home(S).filter(p => p.alive && !p.sealed && !p.damned && !p.away && p.dmd < 26 && !ok.includes(p) && !(S.runs || []).some(rr => (rr.team || []).includes(p.id))).sort((a, b) => a.dmd - b.dmd);
      while (ok.length < 2 && subs.length) { const s0 = subs.shift(); ok.push(s0); }
      if (ok.length >= 2) { const out = all.filter(p => !ok.includes(p)); if (out.length) E.log(S, `${out.map(p => p.name).join(' and ')} stayed home, too close to 32. ${ok.filter(p => !all.includes(p)).map(p => p.name).join(' and ')} went instead.`, ''); return sr0(S, siteId, ok.map(p => p.id), ...a); }
    }
    if (all.length >= 2 && ok.length < 2) { if (S.day - (S.loneTold ?? -99) >= 4) { S.loneTold = S.day; E.log(S, `The run was called off: ${all.filter(p => !ok.includes(p)).map(p => p.name).join(' and ')} can't go, and nobody goes out there alone.`, ''); } return false; }
    return sr0(S, siteId, ids, ...a);
  };

  // --- 2. dogs get a card when they arrive
  const nd = E.newDog;
  if (nd) E.newDog = (S, o = {}) => { const d = nd(S, o); if (!(o.born === S.day) && S.day > 1) S.queue.push({ k: 'note', p: { title: `A dog: ${d.name}`, text: `${d.name}, a ${d.breed}, came home with you. It sniffed every bunk, picked the warmest spot by the stove, and has not left it since.`, art: {} } }); return d; };

  // --- 3. fuel warns a week ahead
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      if (S.over) return r;
      const burn = E.fuelUse ? E.fuelUse(S) : E.fuelBurn(S);
      if (burn > 0 && S.res.fuel < burn * 7 && S.res.fuel >= burn && S.day - (S.fuelWarn ?? -99) >= 10) { S.fuelWarn = S.day; E.log(S, `About ${Math.floor(S.res.fuel / burn)} days of fuel left for the Generator. Gas stations and truck stops have more.`, 'bad'); }
    } catch (e) { }
    return r;
  };

  // --- 4. the seal law stops people knocking too
  const cur0 = E.current;
  E.current = S => {
    const c = cur0(S);
    try {
      if (c && E.lawOn && E.lawOn(S, 'sealed') && ['gatecomer', 'knocks', 'checkpoint'].includes(c.key) && Array.isArray(c.choices)) {
        c.choices = c.choices.map(t => (t[0] !== '~' && /^(Let|Open|Hire|Take|Bring|Wave them in)/.test(t) ? `~${t} (the law says the hatch stays shut)` : t));
        if (c.choices.every(t => t[0] === '~')) c.choices[c.choices.length - 1] = c.choices[c.choices.length - 1].slice(1);
      }
    } catch (e) { }
    return c;
  };
})();

// ---------- Critics x3, round 10 fixes (2026-12-01, invented for DB's review):
// every Quarantine room counts (only the first one did), stores obey their caps, the Gate stops nagging
// once it is fortified, the caravan advice buys what you lack, kids stay home, and some repeats cool down.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- 1. every Quarantine room counts
  const c0 = E.cells;
  const qrooms = S => S.rooms.filter(r => r.type === 'quarantine' && !r.broken);
  E.cells = S => qrooms(S).reduce((a, q) => a + c0({ rooms: [q] }), 0);
  E.seal = (S, p) => {
    const rs = qrooms(S); if (!rs.length) return false;
    for (const q of rs) { const used = S.people.filter(o => o.alive && o.sealed && o.room === q.id).length; if (used < c0({ rooms: [q] })) { p.sealed = true; p.room = q.id; return true; } }
    return false;
  };

  // --- 2. a fortified Gate stops saying it is not enough
  const lg0 = E.log;
  E.log = (S, t, k) => {
    t = String(t);
    if (/^The Gate is full at \d+\./.test(t)) { const g = S.rooms.find(r => r.type === 'gate'); const defs = g && E.hasDef ? ['alarm', 'traps', 'door', 'flood', 'turret'].filter(x => E.hasDef(g, x)).length : 0; if (defs >= 3) return; }
    if (/Quarantine cells? for \d+ people\./.test(t) && E.cells(S) >= Math.ceil(E.humans(S).length / 12)) return;
    return lg0(S, t, k);
  };

  // --- 3. kids under 14 don't go on runs
  const sr0 = E.startRun;
  E.startRun = (S, siteId, ids, ...a) => {
    const all = (ids || []).map(id => S.people.find(o => o.id === id)).filter(Boolean);
    const kids = all.filter(p => E.life && E.life(p).age < 14);
    if (kids.length && kids.length === all.length) return false;
    if (kids.length) ids = all.filter(p => !kids.includes(p)).map(p => p.id);
    return sr0(S, siteId, ids, ...a);
  };

  // --- 4. the caravan advice buys what you lack
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'caravan' && Array.isArray(c.choices)) {
      const idx = re => c.choices.findIndex(t => t[0] !== '~' && re.test(t)), n = Math.max(1, E.needs(S).food);
      if (S.res.meds < 6) { const i = idx(/antibiotic courses for/); if (i >= 0) return i; }
      if (S.res.food < n * 8) { for (const re of [/scrap for 8 food/, /fuel for 8 food/, /^Buy 10 food/]) { const i = idx(re); if (i >= 0) return i; } }
      return c.choices.length - 1;
    }
    return ch0(S, c);
  }; }, 0);

  // --- 5. stores obey their caps; repeat cards cool down
  const COOL = { radiosong: 999, rv_help: 60, rv_ask: 45, rv_trade: 30 };
  const ed = E.endDay;
  E.endDay = S => {
    const q0 = S.queue.length;
    const r = ed(S);
    try {
      const caps = E.storeCaps(S);
      ['food', 'water', 'meds', 'rounds'].forEach(k => { if (caps[k] != null && S.res[k] > caps[k]) S.res[k] = caps[k]; });
      if (S.over) return r;
      S.coolT2 = S.coolT2 || {};
      S.queue = S.queue.filter((q, i) => { if (i < q0 || !COOL[q.k]) return true; if (S.day - (S.coolT2[q.k] ?? -999) < COOL[q.k]) return false; S.coolT2[q.k] = S.day; return true; });
    } catch (e) { }
    return r;
  };
})();

// ---------- Critics x3, round 11 fixes (2026-12-01, invented for DB's review):
// the last months press harder (raids, debris, a smaller late storeroom), diggers are explained the first time
// anything threatens, the 28+ advice isolates, and a few lines stop contradicting themselves.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- 1. the last months press harder
  const d0 = E.dif;
  E.dif = S => { const d = d0(S); if (!S || !S.day || S.day <= 220) return d; return Object.assign({}, d, { raidB: d.raidB * (1 + (Math.min(S.day, 365) - 220) / 700) }); };
  const sc0 = E.storeCaps;
  E.storeCaps = S => { const c = sc0(S); if (!S || (S.day || 0) < 220) return c; return Object.assign({}, c, { food: Math.round(c.food * .8), water: Math.round(c.water * .8) }); };
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      if (S.over) return r;
      // debris that falls from Day 300 hits people as well as rooms
      if (S.day >= 300 && S.day < 365 && Math.random() < .07) {
        const top = Math.min(...S.rooms.map(x => x.row)), ws = S.rooms.filter(x => x.row === top).flatMap(x => E.workers(S, x));
        if (ws.length) { const w = pick(ws); w.hp = Math.max(0, w.hp - 6); if (w.hp <= 0 && E.kill) E.kill(S, w, 'Crushed when the debris came through the top level.'); else E.log(S, `A burning piece of the sky came through the top level. ${w.name} was under it, and is badly hurt.`, 'bad'); }
      }
    } catch (e) { }
    return r;
  };

  // --- 2. the first threat card explains diggers, once
  if (EV.threat) {
    const tv = EV.threat.view;
    EV.threat.view = (S, p) => { const v = tv(S, p); if (!S.digExplained && S.rooms.some(x => x.row >= 2)) { S.digExplained = 1; v.text += '\n\nNot everything comes to the Gate. Some things dig. Concrete poured over the lowest floor, the day a warning comes, is the only thing that stops them.'; } return v; };
  }

  // --- 3. the advice isolates anyone at 28+ when a cell is free
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => { if (c && c.key === 'dmdwarn' && Array.isArray(c.choices)) { const i = c.choices.findIndex(t => /^Seal .* in Quarantine/.test(t)); if (i >= 0) return i; } if (c && c.key === 'buildq' && Array.isArray(c.choices)) return c.choices[0][0] === '~' ? c.choices.length - 1 : 0; return ch0(S, c); }; }, 0);

  // --- 4. text that contradicts itself
  const fix = t => String(t).replace(/about 999 days?/g, 'for as long as anyone can tell').replace(/\b999 days?\b/g, 'a long time');
  const say0 = E.say; E.say = (S, title, text, art) => say0(S, title, fix(text), art);
  const lg0 = E.log; E.log = (S, t, k) => lg0(S, fix(t), k);
  const lf = E.life;
  if (lf) E.life = p => { const L = lf(p); if (L && L.age < 25 && /kids|children|grandchild|wedding ring|medal/i.test(L.keep || '')) L.keep = pick(['a cracked phone with no charge', 'a mixtape with no player', 'a concert wristband', 'a car key to a car that is gone']); return L; };
  // the Quarantine card offers a dig when there is no room
  if (EV.buildq) {
    const bv = EV.buildq.view, bp = EV.buildq.pick;
    EV.buildq.view = S => { const v = bv(S); if (v.choices.length === 1 && /no room/.test(v.choices[0])) v.choices = [`${S.res.scrap < E.digCost(S) ? '~' : ''}Dig a new level first (${E.digCost(S)} scrap)`, 'Not now']; return v; };
    EV.buildq.pick = (S, p, i) => { const slot = (S.slots || []).find(s => !E.roomAt(S, s.row, s.col) && E.reachable(S, s.row, s.col)); if (!slot && i === 0) { if (E.dig(S)) E.log(S, 'A new level, dug for a Quarantine that does not exist yet.', 'good'); return; } return bp(S, p, i); };
  }
})();

// ---------- The testers' top three (2026-12-01, DB said "yes", invented for DB's review):
// 1. the girl in the yellow raincoat is a stalker you can finally hunt, 2. three boss nights a year with
// scouting and a chosen counter, 3. Heat you can see, and a Signal Mast that turns surplus into a better ending.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const fighters = S => home(S).slice().sort((a, b) => Math.max(E.pool(b, 'melee'), E.pool(b, 'ranged')) - Math.max(E.pool(a, 'melee'), E.pool(a, 'ranged')));

  // ===== 1. the girl in the yellow raincoat
  const gr0 = E.girlRoad;
  if (gr0) E.girlRoad = (S, team, site, rep) => { if (S.girlDead) return; return gr0(S, team, site, rep); };
  const SIGNS = [
    'Small wet footprints on the ladder this morning, going up to the hatch and back down again. Nobody small lives here.',
    'Somebody found a yellow thread caught on the hatch bolt, on the inside.',
    'A child\'s drawing was pushed under the hatch in the night: the shelter, every room, and stick figures. Some of them are crossed out. The names are right.',
    'Humming in the vent shaft, the same four notes, for an hour before dawn.',
  ];
  EV.girlhunt = {
    view: S => { const t = fighters(S).slice(0, 3); return { title: 'You know where she sleeps', text: `She has taken ${S.girlTaken || 0} of yours. The last runners saw where she goes when the rain stops: a drainage tunnel under the old overpass, lined with coats. Some of them you recognise.\n\nThree fighters could go in at noon, when she sleeps. If they fail, she will know who sent them.`, art: {}, choices: t.length >= 3 ? [`Send ${t.map(o => o.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} to end her (Melee or Ranged, DR 8, need 4 successes)`, 'Leave her be. For now'] : ['Leave her be. There are not enough fighters'] }; },
    pick: (S, p, i) => {
      const t = fighters(S).slice(0, 3); if (i !== 0 || t.length < 3) { S.girlHuntAsk = S.day; return; }
      let succ = 0; const rolls = t.map(o => { const sk = E.pool(o, 'ranged') > E.pool(o, 'melee') ? 'ranged' : 'melee', r = E.rollSkill(o, sk, 8); succ += r.succ; return `${o.name} ${r.dice.join(' ')}`; });
      if (succ >= 4) { S.girlDead = 1; home(S).forEach(o => { o.stress = Math.max(0, o.stress - 2); }); return E.say(S, 'The tunnel under the overpass', `(${rolls.join('; ')}: ${succ} successes.)\n\nShe was asleep in a nest of coats, small and curled up like any child. She woke when they were close. It took all three of them, and it took a long time.\n\nThey burned the coats. They brought one back, a little yellow raincoat, and hung it on the Wall with the names. Nobody has heard humming in the vents since.`); }
      const v = t[t.length - 1]; E.kill(S, v, 'Taken by the girl in the yellow raincoat, in her own tunnel'); S.girlTaken = (S.girlTaken || 0) + 1; S.girlHuntAsk = S.day;
      t.filter(o => o !== v).forEach(o => E.addStress(S, o, 3));
      E.say(S, 'The tunnel under the overpass', `(${rolls.join('; ')}: ${succ} successes, 4 needed.)\n\nThe tunnel went further back than it should have. When the lamps went out, ${v.name} was at the back. The other two came home. They do not talk about what they heard.`);
    },
  };

  // ===== 2. boss nights
  const BOSS = [120, 220, 320];
  EV.bossintel = {
    view: (S, p) => {
      const kind = p.kind || (p.kind = pick(['human', 'human', 'machine', 'infected']));
      const what = kind === 'human' ? 'a war band: forty, maybe fifty, with trucks and a man who gives orders through a megaphone' : kind === 'machine' ? 'machines in a column, the big ones in front, moving in a straight line toward you' : 'a horde of the turned, hundreds, moving like one animal';
      const g = S.rooms.find(r => r.type === 'gate'), n = g ? E.workers(S, g).length : 0;
      return { title: 'Scouts are back: something big', text: `The scouts saw it two days out: ${what}. It will reach you the night after tomorrow. This is not a raid. This is a siege that wants to end you.\n\nThe Gate has ${n} on it. You have time to prepare one thing properly.`, art: {}, choices: [`${S.res.scrap < 15 ? '~' : ''}Trap the approach: pits, wire and spikes (15 scrap; fewer reach the Gate)`, `${S.res.rounds < 40 ? '~' : ''}Arm everyone and put every fighter on the Gate (40 rounds; no work that day)`, `${S.res.scrap < 20 ? '~' : ''}Reinforce the Gate with steel and concrete (20 scrap; the Gate holds longer)`, 'Hide and hope they pass (it might work)'] };
    },
    pick: (S, p, i) => {
      S.boss = { day: S.day + 2, kind: p.kind, prep: i };
      if (i === 0 && S.res.scrap >= 15) S.res.scrap -= 15;
      if (i === 1 && S.res.rounds >= 40) S.res.rounds -= 40;
      if (i === 2 && S.res.scrap >= 20) S.res.scrap -= 20;
      E.log(S, ['Everyone dug pits and strung wire along the road until their hands bled.', 'Every gun in the shelter was cleaned, loaded and given to somebody.', 'Steel plate went up behind the Gate, bolted into fresh concrete.', 'The plan is to be silent and small. Nobody likes the plan.'][i] || '', '');
    },
  };
  let bossMult = 1;
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, Math.max(2, Math.round(budget * bossMult)), bossMult > 1 ? Math.max(maxN || 10, 14) : maxN);

  // ===== 3. Heat you can see, and the Signal Mast
  const heatWord = S => { const l = E.lure ? E.lure(S) : 0; return l >= .66 ? 'high' : l >= .33 ? 'rising' : 'low'; };
  if (EV.threat) { const tv = EV.threat.view; EV.threat.view = (S, p) => { const v = tv(S, p); if (!/Heat:/.test(v.text)) v.text += `\n\nHeat: ${heatWord(S)}. The fuller the storeroom looks from outside, the more comes, and the bigger.`; return v; }; }
  const MAST = [
    { n: 'the base', cost: { scrap: 40, fuel: 20 }, t: 'A steel base sunk into the rubble above the hatch, wired to the Generator.' },
    { n: 'the tower', cost: { scrap: 50, food: 40 }, t: 'A tower of scaffold and car frames, thirty feet into the black rain. The people who built it ate double for a week.' },
    { n: 'the transmitter', cost: { scrap: 40, meds: 15, fuel: 20 }, t: 'A transmitter built from every radio, phone and baby monitor you own, pointed straight up.' },
  ];
  EV.mast = {
    view: (S, p) => {
      const st = S.mast || 0, m = MAST[st], can = Object.entries(m.cost).every(([k, v]) => (S.res[k] || 0) >= v);
      return { title: `The Signal Mast: ${m.n}`, text: `${st === 0 ? 'Somebody has a plan for everything piling up in the storeroom. Build a mast above the shelter, tall enough to reach whatever is answering the second signal in the sky.\n\n' : ''}${m.t}\n\nStage ${st + 1} of 3 costs ${Object.entries(m.cost).map(([k, v]) => `${v} ${D.RES_NAME[k].toLowerCase()}`).join(', ')}. A finished mast makes it far likelier that whoever is up there comes for you when the 11th Hour falls.`, art: {}, choices: [`${can ? '' : '~'}Build ${m.n}`, 'Not yet'] };
    },
    pick: (S, p, i) => {
      if (i !== 0) { S.mastAsk = S.day; return; }
      const st = S.mast || 0, m = MAST[st]; if (!Object.entries(m.cost).every(([k, v]) => (S.res[k] || 0) >= v)) return;
      Object.entries(m.cost).forEach(([k, v]) => { S.res[k] -= v; });
      S.mast = st + 1; S.mastAsk = S.day;
      if (S.mast >= 3) { S.mastDone = 1; E.say(S, 'The mast is finished', 'They switched it on at midnight. Every light in the shelter dimmed. For one second the static on every radio went silent, and then something very far away answered, on the same frequency, three times.'); }
      else E.log(S, `The Signal Mast: ${m.n} is done. ${3 - S.mast} stage${3 - S.mast === 1 ? '' : 's'} to go.`, 'good');
    },
  };

  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length;
    bossMult = 1;
    if (S.boss && S.boss.day === S.day + 1 && !S.boss.done) {
      bossMult = [1.35, 1.5, 1.4, 1.7][S.boss.prep ?? 3] * (S.boss.prep === 3 && Math.random() < .45 ? 0 : 1);
      if (bossMult === 0) { S.boss.done = 1; S.threat = null; E.log(S, 'They passed. All night the trucks went by on the road above, and in the morning the road was empty.', 'good'); bossMult = 1; }
      else { S.threat = { groups: S.boss.kind === 'machine' ? ['machine'] : S.boss.kind === 'infected' ? ['infected'] : ['human'], known: true, boss: 1, under: false, underTold: true }; if (S.boss.prep === 1) { const g = S.rooms.find(r => r.type === 'gate'); fighters(S).slice(0, 8).forEach(o => { if (g) E.assign(S, o, g); }); S.tiredDay = S.day + 1; } }
    }
    let r;
    try { r = ed(S); } finally { if (S.boss && bossMult > 1) S.boss.done = 1; bossMult = 1; }
    try {
      // girl: count who she has taken, and leave signs after
      const taken = (S.memorial || []).slice(m0).filter(m => /girl in the yellow raincoat/.test(m.why || '')).length;
      if (taken) { S.girlTaken = (S.girlTaken || 0) + taken; S.girlSignDay = S.day + 2 + Math.floor(Math.random() * 4); }
      if (S.over) return r;
      if (S.girlSignDay === S.day && !S.girlDead) E.log(S, SIGNS[(S.girlTaken || 1) % SIGNS.length], 'bad');
      if (!S.girlDead && (S.girlTaken || 0) >= 2 && S.day >= 150 && S.day - (S.girlHuntAsk ?? -99) >= 40 && !S.stayed) S.queue.push({ k: 'girlhunt', p: {} });
      // boss scouting two days out
      if (BOSS.includes(S.day + 2) && !S.stayed && home(S).length) S.queue.push({ k: 'bossintel', p: {} });
      // Heat warning once a fortnight when it is high
      if (E.lure && E.lure(S) >= .66 && S.day - (S.heatTold ?? -99) >= 14) { S.heatTold = S.day; E.log(S, 'Heat is high: the storeroom is so full the smell carries on the wind. More things will come, and bigger. Spend it, trade it, or put it into the mast.', 'bad'); }
      // the mast, offered when the stores are full enough
      if (!S.mastDone && S.day >= 120 && S.day < 360 && S.day - (S.mastAsk ?? -99) >= 12 && E.lure && E.lure(S) >= .4) S.queue.push({ k: 'mast', p: {} });
    } catch (e) { }
    return r;
  };

  // the autoplay advice: hunt when strong, build the mast when it can, prep for bosses sensibly
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'mast') return c.choices[0][0] === '~' ? 1 : 0;
    if (c && c.key === 'girlhunt') return c.choices.length > 1 && fighters(S).slice(0, 3).every(o => o.level >= 6) ? 0 : c.choices.length - 1;
    if (c && c.key === 'bossintel') { const i = [0, 2, 1].find(j => c.choices[j] && c.choices[j][0] !== '~'); return i == null ? 3 : i; }
    return ch0(S, c);
  }; }, 0);
})();

// ---------- Testers' second play fixes (2026-12-02, DB said "fix", invented for DB's review):
// the raincoat hunt unlocks after two encounters, each boss night has its own named enemy and an aftermath,
// the Mast takes any surplus and the ending remembers it, and Heat can be lowered by hiding the stores.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);

  // --- 1. the hunt unlocks after two encounters with her, taken or not
  const ed1 = E.endDay;
  E.endDay = S => {
    const r = ed1(S);
    try { if (!S.over && !S.girlDead && (S.girlN || 0) >= 2 && S.day >= 150 && S.day - (S.girlHuntAsk ?? -99) >= 40 && !S.stayed && !S.queue.some(q => q.k === 'girlhunt')) { S.girlHuntAsk = S.day; S.queue.push({ k: 'girlhunt', p: {} }); } } catch (e) { }
    return r;
  };
  if (EV.girlhunt) { const gv = EV.girlhunt.view; EV.girlhunt.view = S => { const v = gv(S); v.text = String(v.text).replace(/^She has taken \d+ of yours\./, `She has come for you ${S.girlN || 2} times${S.girlTaken ? ` and taken ${S.girlTaken}` : ''}.`); return v; }; }

  // --- 2. three named boss nights
  const BOSSES = {
    120: { kind: 'human', name: 'The Butcher', scout: 'a war band of forty or fifty, with trucks. Their leader wears a butcher\'s apron and gives orders through a megaphone. He has been to other shelters. The scouts saw what is left of them.', held: 'The Butcher\'s trucks pulled back at dawn. His megaphone was found in the mud by the Gate, still switched on, crackling.', fell: 'The Butcher got in. He walked the corridors with his apron on, choosing. When his people finally fell back, they took the storeroom with them.' },
    220: { kind: 'machine', name: 'The Iron Column', scout: 'machines in a column a mile long, the big walkers in front, moving in a perfectly straight line. Q.U.E.S.T. calls them a clean-up crew. They do not stop for anything in their path.', held: 'The Iron Column broke against the Gate and moved on, in its straight line, leaving two walkers smoking in the road. Somebody stripped them for parts before noon.', fell: 'The Iron Column went through the Gate as if it was not there, and on through two rooms, and out the other side. It never stopped walking.' },
    320: { kind: 'infected', name: 'The Tide', scout: 'every turned thing for twenty miles, moving together like one animal, drawn by the debris fires. The scouts stopped counting at four hundred. The ground shakes when they run.', held: 'The Tide broke on the Gate all night. In the morning the road was a wall of bodies, and the Gate was still standing behind it.', fell: 'The Tide came through. By the time it drained away, there were rooms nobody could go into for a week.' },
  };
  if (EV.bossintel) {
    const bv = EV.bossintel.view;
    EV.bossintel.view = (S, p) => {
      const b = BOSSES[S.day + 2] || BOSSES[120]; p.kind = b.kind; p.boss = b.name;
      const v = bv(S, p);
      v.title = `Scouts are back: ${b.name}`;
      { const t = String(v.text), k = t.indexOf('It will reach you'); v.text = `The scouts saw it two days out: ${b.scout}

${k >= 0 ? t.slice(k) : t}`; }
      return v;
    };
    const bp = EV.bossintel.pick;
    EV.bossintel.pick = (S, p, i) => { bp(S, p, i); if (S.boss) { S.boss.name = p.boss; S.boss.key = S.day + 2; } };
  }
  EV.bossafter = {
    view: (S, p) => { const b = BOSSES[p.key] || BOSSES[120]; return { title: p.fell ? `${b.name} got in` : `${b.name} broke on the Gate`, text: `${p.fell ? b.fell : b.held}${p.dead && p.dead.length ? `\n\nThe names: ${p.dead.join(', ')}.` : '\n\nNobody died.'}`, art: {}, choices: ['Understood'] }; },
    pick: (S, p) => { if (!p.fell) { home(S).forEach(o => { o.stress = Math.max(0, o.stress - 2); }); S.res.scrap += 15; E.log(S, 'Whatever they left behind on the road was worth 15 scrap. Everyone slept better.', 'good'); } },
  };

  // --- 3. the Mast takes any surplus, and the ending remembers it
  const SURPLUS = S => { const c = E.storeCaps(S), n = Math.max(1, E.needs(S).food), w = Math.max(1, E.needs(S).water); return { food: Math.max(0, S.res.food - n * 10), water: Math.max(0, S.res.water - w * 10), fuel: Math.max(0, S.res.fuel - 20), scrap: Math.max(0, S.res.scrap - 20), meds: Math.max(0, S.res.meds - 6), antibiotics: Math.max(0, ((E.items(S).antibiotics) || 0) - 4) * 3 }; };
  const NEED = [60, 90, 90];
  EV.mast = {
    view: (S, p) => {
      const st = S.mast || 0, need = NEED[st], have = Object.values(SURPLUS(S)).reduce((a, v) => a + v, 0), got = Math.min(need, Math.floor(have));
      const prog = S.mastProg || 0;
      return { title: `The Signal Mast: stage ${st + 1} of 3 (${prog}/${need})`, text: `${st === 0 && !prog ? 'Somebody has a plan for everything piling up in the storeroom: a mast above the shelter, tall enough to reach whatever is answering the second signal in the sky.\n\n' : ''}Anything the shelter can spare goes into it: food, water, fuel, scrap, medicine, even the antibiotics nobody can use. Right now you can spare about ${got}.\n\nA finished mast makes it far likelier that whoever is up there comes for you when the 11th Hour falls.`, art: {}, choices: [got > 0 ? `Put ${got} into the mast` : '~Nothing to spare yet', 'Not yet'] };
    },
    pick: (S, p, i) => {
      S.mastAsk = S.day; if (i !== 0) return;
      const st = S.mast || 0, need = NEED[st]; let left = need - (S.mastProg || 0);
      const sp = SURPLUS(S); const order = Object.entries(sp).sort((a, b) => b[1] - a[1]);
      for (const [k, v] of order) { if (left <= 0) break; const take = Math.min(left, Math.floor(v)); if (take <= 0) continue; if (k === 'antibiotics') { const c = Math.ceil(take / 3); E.items(S).antibiotics -= c; } else S.res[k] -= take; left -= take; }
      S.mastProg = need - Math.max(0, left);
      if (S.mastProg >= need) { S.mast = st + 1; S.mastProg = 0; if (S.mast >= 3) { S.mastDone = 1; E.say(S, 'The mast is finished', 'They switched it on at midnight. Every light in the shelter dimmed. For one second the static on every radio went silent, and then something very far away answered, on the same frequency, three times.'); } else E.log(S, `The Signal Mast: stage ${S.mast} of 3 is done.`, 'good'); }
      else E.log(S, `The Signal Mast: ${S.mastProg} of ${need} for stage ${st + 1}.`, 'good');
    },
  };
  if (E.END) Object.values(E.END).forEach(e => { const x0 = e.x; e.x = S => { let t = x0(S); if (S.mastDone) t += '\n\nAbove the shelter, the Signal Mast was still sending when the sky fell.'; else if (S.mast) t += `\n\nThe Signal Mast stood ${S.mast === 1 ? 'a third' : 'two thirds'} finished, a steel skeleton in the rain.`; return t; }; });

  // --- 4. Heat can be lowered: bury the surplus, dig it up when it's needed
  EV.hidestores = {
    view: S => ({ title: 'The smell carries', text: 'Heat is high. Every raider for miles can smell the storeroom. Somebody suggests burying part of it under the floor of the lowest level, where nothing can smell it. Some of it will rot down there.', art: {}, choices: ['Bury a third of the food, water and rounds (a tenth of it spoils; Heat drops)', 'Leave it'] }),
    pick: (S, p, i) => {
      if (i !== 0) return; S.stash = S.stash || { food: 0, water: 0, rounds: 0 };
      ['food', 'water', 'rounds'].forEach(k => { const t = Math.floor(S.res[k] / 3); S.res[k] -= t; S.stash[k] += Math.floor(t * .9); });
      E.log(S, 'Everyone dug all night. Half the storeroom is under the floor now, wrapped in plastic.', 'good');
    },
  };
  const ed2 = E.endDay;
  E.endDay = S => {
    const r = ed2(S);
    try {
      if (S.over) return r;
      // aftermath of a boss night
      if (S.boss && S.boss.done && !S.boss.told && S.boss.key) { S.boss.told = 1; const dead = (S.memorial || []).filter(m => !m.dog && m.day >= S.day - 1 && /Gate|holding|Killed|Lost at|Bled out/i.test(m.why || '')).map(m => m.name.split(' ')[0]); S.queue.push({ k: 'bossafter', p: { key: S.boss.key, fell: S.breachDay === S.day || S.breachDay === S.day - 1, dead } }); }
      // hide the stores when Heat is high
      if (E.lure && E.lure(S) >= .66 && S.day - (S.hideAsk ?? -99) >= 20) { S.hideAsk = S.day; S.queue.push({ k: 'hidestores', p: {} }); }
      // dig the stash up when it is needed
      if (S.stash && (S.res.food < Math.max(1, E.needs(S).food) * 5 || S.res.water < Math.max(1, E.needs(S).water) * 5 || S.day >= 364) && (S.stash.food + S.stash.water + S.stash.rounds) > 0) { ['food', 'water', 'rounds'].forEach(k => { S.res[k] += S.stash[k]; S.stash[k] = 0; }); E.log(S, 'They dug up the stash under the floor. Most of it was still good.', 'good'); }
    } catch (e) { }
    return r;
  };
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => { if (c && c.key === 'hidestores') return 0; if (c && c.key === 'mast') return c.choices[0][0] === '~' ? 1 : 0; return ch0(S, c); }; }, 0);
})();

// ---------- Boss aftermath tells the truth (2026-12-02): when the boss fight is played in the morning,
// the aftermath card waits for the result; the Heat line stops pointing at a finished mast.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  // hold back the early aftermath card when the fight hasn't happened yet
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      const i = S.queue.findIndex(q => q.k === 'bossafter');
      if (i >= 0 && S.raidNow) { S.bossAfterPending = S.queue[i].p; S.queue.splice(i, 1); }
    } catch (e) { }
    return r;
  };
  if (E.Q && E.Q.back) {
    const qb = E.Q.back;
    E.Q.back = S => {
      const q = S.quest, pend = S.bossAfterPending;
      const m0 = (S.memorial || []).length;
      const r = qb(S);
      try {
        if (pend && q && q.defend) {
          S.bossAfterPending = null;
          const dead = [...new Set([...(q.rep && q.rep.dead || []), ...(S.memorial || []).slice(m0).filter(m => !m.dog).map(m => m.name.split(' ')[0])])];
          S.queue.push({ k: 'bossafter', p: { key: pend.key, fell: !!(q.rep && q.rep.failed), dead } });
        }
      } catch (e) { }
      return r;
    };
  }
  // an auto-resolved boss night: read the night's real result
  if (EV.bossafter) {
    const bv = EV.bossafter.view;
    EV.bossafter.view = (S, p) => {
      if (!p.checked) {
        p.checked = 1;
        const dead = (S.memorial || []).filter(m => !m.dog && m.day >= S.day - 1 && /Gate|holding|Killed|Lost at|Bled out|got in|tore/i.test(m.why || '')).map(m => m.name.split(' ')[0]);
        p.dead = [...new Set([...(p.dead || []), ...dead])];
        if (p.dead.length && S.breachDay >= S.day - 1) p.fell = true;
      }
      return bv(S, p);
    };
  }
  const lg0 = E.log;
  E.log = (S, t, k) => { t = String(t); if (S && S.mastDone) t = t.replace(' Spend it, trade it, or put it into the mast.', ' Spend it, trade it, or bury some of it.'); return lg0(S, t, k); };
})();

// ---------- The testers' third-round ideas (2026-12-02, DB said "do them", invented for DB's review):
// a named boss you fight at the Gate with a real reward, a finished-Mast scene, farewell cards for
// long-timers when the shelter falls, a Last Stand when only a few are left, and chat decides the big calls.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const home = S => E.home(S).filter(p => p.alive && !p.sealed && !p.damned);
  const NAMES = { 120: 'The Butcher', 220: 'The Iron Column', 320: 'The Tide' };

  // --- 1. the boss walks in front: the toughest foe on a boss night gets the boss's name and more health
  const ed1 = E.endDay;
  E.endDay = S => {
    const r = ed1(S);
    try {
      if (S.raidNow && S.boss && S.boss.done && !S.boss.named && S.boss.key) {
        S.boss.named = 1;
        const f = S.raidNow.foes.slice().sort((a, b) => (b.max || b.hp || 0) - (a.max || a.hp || 0))[0];
        if (f) { f.n = NAMES[S.boss.key] || f.n; f.hp = Math.min(80, Math.max(28, Math.round((f.hp || 5) * 3))); f.max = f.hp; f.ar = (f.ar || 0) + 1; f.boss = 1; }
        S.raidNow.kind = `${NAMES[S.boss.key] || 'Something big'} is at the Gate.`;
      }
    } catch (e) { }
    return r;
  };
  // holding against a boss pays: rounds, scrap and experience for everyone who stood there
  if (EV.bossafter) {
    const bp = EV.bossafter.pick, bv = EV.bossafter.view;
    EV.bossafter.view = (S, p) => { const v = bv(S, p); if (!p.fell) v.text += '\n\nThey left everything on the road: weapons, fuel, a truck with half a tank. And the people who held the Gate are not the same people who went up to it.'; return v; };
    EV.bossafter.pick = (S, p, i) => {
      if (!p.fell) { S.res.rounds += 40; S.res.scrap += 25; S.res.fuel += 15; const g = S.rooms.find(r => r.type === 'gate'); (g ? E.workers(S, g) : []).forEach(o => { o.xp = (o.xp || 0) + 6; }); E.log(S, 'Spoils of the boss night: 40 rounds, 25 scrap and 15 fuel, plus a step up for everyone who held the Gate.', 'good'); }
      return bp(S, p, i);
    };
  }

  // --- 2. the finished Mast gets a scene, and the last day hears its answer
  const say0 = E.say;
  E.say = (S, title, text, art) => {
    if (title === 'The mast is finished') text = `${text}\n\nEveryone went up the ladder to look at it: thirty feet of scrap and wire in the black rain, with a red light blinking at the top. Somebody started clapping, and then everyone was clapping, standing in the rain in the dark, for a radio tower.\n\nFor the rest of the year, whenever the light blinked, somebody looked up.`;
    return say0(S, title, text, art);
  };

  // --- 3. farewell cards for long-timers when the shelter is falling
  // --- 4. the Last Stand
  EV.laststand = {
    view: S => { const h = E.humans(S).filter(o => o.alive); return { title: 'The last of you', text: `There are ${h.length} of you left: ${h.map(o => o.name).join(', ').replace(/, ([^,]*)$/, ' and $1')}. The rooms are too big now. Every sound in the corridors is somebody who isn't there.\n\nYou can't run this place the way it was run. Decide what you are now.`, art: {}, choices: ['Dig in. Seal the upper rooms, no more runs, and make every night cost them (raids are smaller)', 'Keep going as you were', S.rival ? `Walk to ${S.rival.name} and ask to be taken in` : 'Walk to the coast and take your chances'] }; },
    pick: (S, p, i) => {
      if (i === 0) { S.lastStand = 1; E.log(S, 'They welded the upper hatches shut and moved into three rooms. Nobody goes out any more. Let them come.', 'bad'); return; }
      if (i === 2) { if (S.rival && E.END && E.END.creek) return E.finish(S, 'creek'); E.humans(S).filter(o => o.alive).forEach(o => E.kill(S, o, 'Left for the coast. Nobody heard from them again.')); S.over = true; }
    },
  };
  let standMult = 1;
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, Math.max(1, Math.round(budget * standMult)), maxN);
  const sr0 = E.startRun;
  E.startRun = (S, ...a) => (S.lastStand ? false : sr0(S, ...a));
  const ed2 = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length;
    standMult = S.lastStand ? .55 : 1;
    let r; try { r = ed2(S); } finally { standMult = 1; }
    try {
      const h = E.humans(S).filter(o => o.alive), peak = S.peakPop = Math.max(S.peakPop || 0, h.length + ((S.memorial || []).length - m0));
      const fresh = (S.memorial || []).slice(m0).filter(m => !m.dog);
      // farewells: when the shelter is down to its last few, each long-timer who dies gets a card
      if (false && h.length <= 5 && peak >= 10) fresh.forEach(m => {
        const p = S.people.find(o => `${o.name} ${o.last}` === m.name); if (!p || S.day - (p.joined || 1) < 120) return;
        const L = E.lifeText ? E.lifeText(p) : null;
        S.queue.push({ k: 'note', p: { title: `${p.name}, ${S.day - (p.joined || 1)} days`, text: `${p.name} ${p.last} was here since Day ${p.joined || 1}. ${L ? L.line : ''}\n\n${m.why}\n\nThe ones left put ${p.he === 'he' ? 'his' : 'her'} name on the Wall in big letters, and did not say anything for a long time.${m.ep ? `\n\n"${m.ep}"` : ''}`, art: { p: p.sprite } } });
      });
      if (S.over) return r;
      if (!S.standAsked && h.length <= 4 && h.length >= 1 && peak >= 10 && S.day >= 60 && S.day < 362) { S.standAsked = 1; S.queue.push({ k: 'laststand', p: {} }); }
      if (S.day === 364 && S.mastDone) S.queue.push({ k: 'note', p: { title: 'The light on the mast', text: 'On the last night the light on top of the mast stopped blinking and stayed on, steady and red. Something up there had locked onto it. Nobody knows if that is good.', art: {} } });
    } catch (e) { }
    return r;
  };

  // --- 5. chat decides the big calls: a banner and a longer vote on moral cards
  const BIG = ['body', 'kept', 'at32', 'crime_accuse', 'crime_minv', 'laststand', 'girlhunt', 'bossintel', 'q_take', 'q_end', 'lots', 'dmdwarn', 'exodus', 'faction', 'lawprompt'];
  E.bigCall = c => !!c && BIG.includes(c.key);
  const cur0 = E.current;
  E.current = S => { const c = cur0(S); try { if (c && E.bigCall(c) && globalThis.ShelterTwitch && globalThis.ShelterTwitch.connected && globalThis.ShelterTwitch.connected()) c.title = `CHAT DECIDES: ${c.title}`; } catch (e) { } return c; };
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => { if (c && c.key === 'laststand') return 0; return ch0(S, c); }; }, 0);
})();

// --- the boss aftermath also fires when the morning fight ends some other way
(function () {
  const E = globalThis.ShelterEngine;
  const ed = E.endDay;
  E.endDay = S => {
    const pend = S.bossAfterPending, d0 = S.day;
    const r = ed(S);
    try {
      if (pend && S.bossAfterPending === pend && !S.raidNow) {
        S.bossAfterPending = null;
        const dead = (S.memorial || []).filter(m => !m.dog && m.day >= d0 - 1 && /Gate|holding|Killed|Lost at|Bled out|got in|tore/i.test(m.why || '')).map(m => m.name.split(' ')[0]);
        S.queue.unshift({ k: 'bossafter', p: { key: pend.key, fell: S.breachDay >= d0 - 1, dead, checked: 1 } });
      }
    } catch (e) { }
    return r;
  };
})();

// ---------- The testers' fourth-round ideas (2026-12-02, DB said "yes", invented for DB's review):
// boss trophies on the Wall, bosses that grow with a strong rich shelter, a score sheet with a best-run line,
// and a farewell card for any long-timer, whenever they die.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const TROPHY = { 'The Butcher': "the Butcher's apron, nailed up by the strings", 'The Iron Column': 'the eye of a walker, still faintly glowing', 'The Tide': 'a jar of black teeth, one from every body on the road' };
  const NAMES = { 120: 'The Butcher', 220: 'The Iron Column', 320: 'The Tide' };

  // --- 1. a held boss night hangs a trophy on the Wall
  if (EV.bossafter) {
    const bp = EV.bossafter.pick, bv = EV.bossafter.view;
    EV.bossafter.view = (S, p) => { const v = bv(S, p); const n = NAMES[p.key]; if (!p.fell && n) v.text += `\n\nOn the Wall, beside the names, somebody hung ${TROPHY[n]}.`; return v; };
    EV.bossafter.pick = (S, p, i) => { const n = NAMES[p.key]; if (!p.fell && n) { S.trophies = S.trophies || []; if (!S.trophies.includes(n)) S.trophies.push(n); S.score += 500; } return bp(S, p, i); };
  }

  // --- 2. a strong, rich shelter draws a bigger boss
  let grow = 1;
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, Math.max(2, Math.round(budget * grow)), maxN);
  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length;
    grow = 1;
    if (S.boss && S.boss.day === S.day + 1 && !S.boss.done) {
      const lure = E.lure ? E.lure(S) : 0, n = E.humans(S).filter(o => o.alive).length;
      grow = 1 + lure * .35 + Math.max(0, n - 18) / 40; S.boss.grow = grow;
      if (grow > 1.15) E.log(S, 'Word of a fat, well-armed shelter has spread. Whatever is coming tonight has brought more of itself.', 'bad');
    }
    let r; try { r = ed(S); } finally { grow = 1; }
    try {
      // --- 4. a farewell card for any long-timer, whenever they die (one a day)
      if (false && !S.over) {
        const fresh = (S.memorial || []).slice(m0).filter(m => !m.dog);
        let n = 0;
        fresh.forEach(m => {
          const p = S.people.find(o => `${o.name} ${o.last}` === m.name); if (!p || S.day - (p.joined || 1) < 150 || n >= 1) return;
          const title = `${p.name}, ${S.day - (p.joined || 1)} days`; if (S.queue.some(q => q.k === 'note' && q.p && q.p.title === title)) return;
          n++; const L = E.lifeText ? E.lifeText(p) : null;
          S.queue.push({ k: 'note', p: { title, text: `${p.name} ${p.last} was here since Day ${p.joined || 1}. ${L ? L.line : ''}\n\n${m.why}\n\nSomebody went through ${p.he === 'he' ? 'his' : 'her'} things that night and found a list of everyone in the shelter, with a small mark next to each name. Nobody knows what the marks meant.${m.ep ? `\n\n"${m.ep}"` : ''}`, art: { p: p.sprite } } });
        });
      }
    } catch (e) { }
    return r;
  };

  // --- 3. the score sheet, with a best-run line
  const best = () => { try { return JSON.parse(localStorage.getItem('tofu.shelter.best') || '{}'); } catch (e) { return {}; } };
  if (false && E.END) Object.values(E.END).forEach(e => {
    const x0 = e.x;
    e.x = S => {
      const t = x0(S), st = S.stat || {}, alive = E.humans(S).filter(o => o.alive).length, b = best();
      const rows = [`Days survived: ${S.day}`, `Alive at the end: ${alive}`, `Rescued: ${st.rescued || 0}`, `Foes beaten: ${st.foes || 0}`, `Boss nights held: ${(S.trophies || []).length} of 3${(S.trophies || []).length ? ` (${S.trophies.join(', ')})` : ''}`, `Signal Mast: ${S.mastDone ? 'finished' : `${S.mast || 0} of 3`}`, `The girl in the yellow raincoat: ${S.girlDead ? 'hunted down' : 'still out there'}`];
      const beat = b.score && S.score > b.score ? `A new best run (the old best was ${b.score.toLocaleString()}).` : b.score ? `Best run so far: ${b.score.toLocaleString()} points, ${b.day} days.` : 'Your first full run.';
      return `${t}\n\n— ${rows.join('\n— ')}\n${beat}`;
    };
  });
})();

// ---------- The testers' fifth-round ideas (2026-12-02, DB said "yes", invented for DB's review):
// boss fights told round by round with what the prep did, farewell cards for every long-timer,
// points on the score sheet, and a boss forecast that reacts to what the shelter holds.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const NAMES = { 120: 'The Butcher', 220: 'The Iron Column', 320: 'The Tide' };
  const PREP = ['The traps on the road took the front of them before they ever reached the Gate.', 'Every gun in the shelter was on the Gate, and the noise of it carried for miles.', 'The steel and concrete behind the Gate held longer than wood ever could.', 'They tried to hide. It was never going to work twice.'];

  // --- 1. record the boss fight round by round
  if (E.Q && E.Q.back) {
    const qb = E.Q.back;
    E.Q.back = S => {
      const q = S.quest;
      try {
        if (q && q.defend && S.bossAfterPending) {
          const boss = NAMES[S.bossAfterPending.key] || ''; const rounds = []; let cur = { n: 1, lines: [] };
          (q.log || []).forEach(l => {
            const t = String(l.t || '');
            if (l.k === 'round' || /^Round \d+$/.test(t)) { if (cur.lines.length) rounds.push(cur); cur = { n: rounds.length + 2, lines: [] }; return; }
            if ((boss && t.includes(boss)) || /falls\.|goes down|is back up|drives the needle|treats [A-Z]\w+: \+|bled out|COSMIC CRIT/i.test(t)) cur.lines.push(t);
          });
          if (cur.lines.length) rounds.push(cur);
          S.bossFightLog = rounds.slice(0, 8).map((r, i) => `Round ${i + 1}: ${r.lines.slice(0, 3).join(' ')}`);
        }
      } catch (e) { }
      return qb(S);
    };
  }
  if (EV.bossafter) {
    const bv = EV.bossafter.view;
    EV.bossafter.view = (S, p) => {
      const v = bv(S, p);
      if (!p.told) { p.told = 1; p.fight = S.bossFightLog || null; p.prep = S.boss && S.boss.prep; S.bossFightLog = null; }
      const parts = [];
      if (p.prep != null && PREP[p.prep]) parts.push(PREP[p.prep]);
      if (p.fight && p.fight.length) parts.push(`How the night went:\n${p.fight.join('\n')}`);
      if (parts.length && !v.text.includes('How the night went')) v.text = `${parts.join('\n\n')}\n\n${v.text}`;
      return v;
    };
  }

  // --- 2. every long-timer gets a farewell card (up to six in one night)
  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length;
    const r = ed(S);
    try {
      if (S.over) return r;
      const fresh = (S.memorial || []).slice(m0).filter(m => !m.dog);
      if (true) return r; let n = S.queue.filter(q => q.k === 'note' && q.p && / days$/.test(q.p.title || '')).length;
      fresh.forEach(m => {
        const p = S.people.find(o => `${o.name} ${o.last}` === m.name); if (!p || S.day - (p.joined || 1) < 150 || n >= 6) return;
        const title = `${p.name}, ${S.day - (p.joined || 1)} days`; if (S.queue.some(q => q.k === 'note' && q.p && q.p.title === title)) return;
        n++; const L = E.lifeText ? E.lifeText(p) : null;
        S.queue.push({ k: 'note', p: { title, text: `${p.name} ${p.last} was here since Day ${p.joined || 1}. ${L ? L.line : ''}\n\n${m.why}${m.ep ? `\n\n"${m.ep}"` : ''}`, art: { p: p.sprite } } });
      });
    } catch (e) { }
    return r;
  };

  // --- 3. a boss forecast that reacts to what you hold
  if (EV.bossintel) {
    const bv = EV.bossintel.view;
    EV.bossintel.view = (S, p) => {
      const v = bv(S, p);
      const lure = E.lure ? E.lure(S) : 0, n = E.humans(S).filter(o => o.alive).length, grow = 1 + lure * .35 + Math.max(0, n - 18) / 40, pct = Math.round((grow - 1) * 100);
      if (!/stronger because/.test(v.text)) v.text += pct >= 5 ? `\n\nThey are coming ${pct}% stronger because of what you hold: ${lure < .4 && n <= 18 ? 'a shelter that looks worth taking' : ''}${lure >= .4 ? 'a storeroom you can smell from the road' : ''}${lure >= .4 && n > 18 ? ' and ' : ''}${n > 18 ? `${n} mouths behind one Gate` : ''}.` : '\n\nThe shelter looks lean from outside. They are not coming any stronger than they have to.';
      return v;
    };
  }

  // --- 4. points on the score sheet
  if (false && E.END) Object.entries(E.END).forEach(([k, e]) => {
    const x0 = e.x;
    e.x = S => {
      const t = String(x0(S)), st = S.stat || {};
      const bonus = { best: 3000, good: 2000, mixed: 1200, bad: 600, worst: 300 }[e.s] || 0;
      const rows = [['Foes beaten', (st.foes || 0) * 3], ['Boss nights held', (S.trophies || []).length * 500], ['Waits survived', (st.survivedWait || 0) * 40], ['Ending', bonus]];
      const known = rows.reduce((a, r) => a + r[1], 0), other = Math.max(0, (S.score || 0) - known);
      const sheet = `\n\nScore: ${(S.score || 0).toLocaleString()}\n${rows.map(([n, v]) => `  ${n}: ${v.toLocaleString()}`).join('\n')}\n  Days, people, levels and everything else: ${other.toLocaleString()}`;
      return t.replace(/(\n(A new best run|Best run so far|Your first full run)[^\n]*)$/, `${sheet}$1`) + (/(A new best run|Best run so far|Your first full run)/.test(t) ? '' : sheet);
    };
  });
})();

// ---------- Fix (2026-12-02): the boss night's round-by-round log never showed, because Q.finish
// clears S.quest before Q.back runs. Read the fight in Q.finish instead, while it still exists.
(function () {
  const E = globalThis.ShelterEngine;
  const NAMES = { 120: 'The Butcher', 220: 'The Iron Column', 320: 'The Tide' };
  if (!E.Q || !E.Q.finish) return;
  const fin0 = E.Q.finish;
  E.Q.finish = S => {
    const q = S.quest, pend = S.bossAfterPending, m0 = (S.memorial || []).length;
    if (q && q.defend && pend) {
      try {
        // round42: every round, with its real number, the boss's health, and who went down
        const boss = (E.bossName && E.bossName(S, pend.key)) || NAMES[pend.key] || '';
        S.bossFightLog = E.roundLines ? E.roundLines(S, q, boss) : [];
      } catch (e) { }
    }
    const r = fin0(S);
    try {
      if (q && q.defend && pend && S.bossAfterPending === pend) {
        S.bossAfterPending = null;
        const dead = [...new Set([...(q.rep && q.rep.dead || []), ...(S.memorial || []).slice(m0).filter(m => !m.dog).map(m => m.name.split(' ')[0])])];
        S.queue.push({ k: 'bossafter', p: { key: pend.key, fell: !!(q.rep && q.rep.failed), dead } });
      }
    } catch (e) { }
    return r;
  };
})();

// ---------- The testers' sixth-round ideas (2026-12-02, DB said "yes", invented for DB's review):
// boss prep told differently each night with numbers, a farewell for every long-timer however they died,
// one score sheet with points on every line, and a warning with real choices when the shelter is failing.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const alive = S => E.humans(S).filter(o => o.alive);
  const OLD_PREP = ['The traps on the road took the front of them before they ever reached the Gate.', 'Every gun in the shelter was on the Gate, and the noise of it carried for miles.', 'The steel and concrete behind the Gate held longer than wood ever could.', 'They tried to hide. It was never going to work twice.'];
  const MULT = [1.35, 1.5, 1.4, 1.7];

  // --- 1. boss prep: different words each night, with what it actually did
  const PREP = [
    [K => `The pits on the road filled up before the Gate ever saw them. About ${K} of them never made it past the wire.`, K => `The road was all spikes and wire by dusk. It cost them about ${K} before the first one touched the Gate.`, K => `They knew the traps were there this time and came anyway. The pits still took about ${K}.`],
    [K => `Every gun in the shelter was on the Gate: eight people, forty rounds, and the noise carried for miles. It turned about ${K} of them back before they ever got close.`, K => `Forty rounds went out in the first minute. About ${K} of them turned and ran from the sound alone.`, K => `Eight rifles on the Gate, all firing at once. About ${K} of them decided this shelter was not worth it.`],
    [K => `The steel plate behind the Gate rang like a bell all night and did not bend. Without it, about ${K} more would have come through.`, K => `The concrete was still wet when they hit it. It held, and kept about ${K} of them outside.`, K => `Steel, bolted into concrete. They threw themselves at it until about ${K} gave up.`],
    [() => 'They tried to hide, and it did not work. Silence only told them how few you are.', () => 'Lights off, doors shut, everyone in the deepest room. They came in anyway.', () => 'Hiding had worked once. It was never going to work twice.'],
  ];
  if (EV.bossafter) {
    const bv = EV.bossafter.view;
    EV.bossafter.view = (S, p) => {
      const v = bv(S, p);
      try {
        const old = p.prep != null ? OLD_PREP[p.prep] : null;
        if (old && v.text.includes(old)) {
          const n = p.foesN || (S.boss && S.boss.foesN) || 0, night = ({ 120: 0, 220: 1, 320: 2 })[p.key] || 0;
          if (p.foesN == null) p.foesN = n;
          const K = Math.max(1, Math.round(n * (1.7 / MULT[p.prep] - 1) * (p.kr || (p.kr = .55 + Math.random() * 1.1)) * ((S.boss && S.boss.grow) || 1)));
          v.text = v.text.replace(old, PREP[p.prep][night](K));
        }
      } catch (e) { }
      return v;
    };
  }

  // --- 2. a farewell for every long-timer, however they died (Gate, boss, run or illness)
  const shelterJob = p => { const r = p.lastRoom && E.roomOf ? E.roomOf(S0, p.lastRoom) : null; const D = globalThis.SHELTER_DATA; return r ? ((D && D.ROOMS && D.ROOMS[r.type] && D.ROOMS[r.type].name) || r.name || r.type) : null; };
  let S0 = null;
  const LINES = [
    p => `${p.he === 'he' ? 'His' : 'Her'} bunk was made. It was always made.`,
    p => `Somebody found ${p.he === 'he' ? 'his' : 'her'} boots by the door, laced, ready for a run that is not coming.`,
    p => `${p.he === 'he' ? 'He' : 'She'} owed three people a favour and was owed by nine. Nobody is going to collect.`,
    p => `The kids asked where ${p.he === 'he' ? 'he' : 'she'} went. Nobody had a good answer.`,
    p => `There was half a cup of tea on the table, still warm.`,
    p => `${p.he === 'he' ? 'His' : 'Her'} name was the first one anybody learned, back at the start.`,
  ];
  const farewells = S => {
    if (E.fwNew) return E.fwNew(S);
    try {
      S0 = S; S.fwAt = S.fwAt ?? (S.memorial || []).length;
      const fresh = (S.memorial || []).slice(S.fwAt); S.fwAt = (S.memorial || []).length;
      if (S.over) return;
      fresh.filter(m => !m.dog).forEach(m => {
        const p = S.people.find(o => `${o.name} ${o.last}` === m.name && !o.alive); if (!p) return;
        const days = (m.day || S.day) - (p.joined || 1); if (days < 120) return;
        const title = `${p.name}, ${days} days`; if (S.queue.some(q => q.k === 'note' && q.p && q.p.title === title)) return;
        const L = E.lifeText ? E.lifeText(p) : null, job = shelterJob(p);
        const kin = E.kinOf ? alive(S).filter(o => { try { return E.kinOf(S, o, p); } catch (e) { return false; } }).map(o => o.name) : [];
        const facts = [`${m.cls || 'Survivor'}, level ${m.level || p.level}.`, p.joined <= 1 ? 'Here since the first day.' : `Came in on Day ${p.joined}.`, job ? `Worked the ${job}.` : ''].filter(Boolean).join(' ');
        const text = `${facts}\n\n${L ? `${L.line}\n\n` : ''}${m.why}\n\n${pick(LINES)(p)}${kin.length ? ` ${kin.join(' and ')} sat up all night with ${p.he === 'he' ? 'his' : 'her'} things.` : ''}${m.ep ? `\n\n"${m.ep}"` : ''}`;
        S.queue.push({ k: 'note', p: { title, text, art: { p: p.sprite } } });
      });
    } catch (e) { }
  };

  // --- 3. one score sheet: track where points came from
  const sc = S => (S.sc = S.sc || { days: 0, foesED: 0 });

  // --- 4. the shelter is failing: a warning with real levers
  let failMult = 1;
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, Math.max(1, Math.round(budget * failMult)), maxN);
  EV.failing = {
    view: S => {
      const n = alive(S).length, peak = S.peakPop || n, owed = S.rival && S.rival.mood === 2 && !S.rival.called;
      return { title: 'The shelter is failing', text: `${peak} people lived here once. There are ${n} now. ${((k) => k === 0 ? 'The Gate has held this month, but' : k === 1 ? 'The Gate fell once this month, and' : `The Gate has fallen ${k} times this month, and`)(S.gateFalls.filter(d => d > S.day - 30).length)} every raid finds fewer of you to stop it.\n\nIf nothing changes, this place is a grave by spring. Something has to give.`, art: {},
        choices: [
          `Pull back: seal the outer rooms and stop the runs for ten days (raids smaller for twenty days)`,
          `${S.res.rounds < 30 || S.res.scrap < 20 ? '~' : ''}Fortify the Gate with everything left (30 rounds and 20 scrap; raids smaller for fifteen days)`,
          owed ? `Call in the debt: ask ${S.rival.name} to send fighters ("We owe you")` : '~Nobody out there owes you anything',
          'Hold on and hope',
        ] };
    },
    pick: (S, p, i) => {
      if (i === 0) { S.failPull = S.day + 10; S.failUntil = S.day + 20; S.failCut = .7; E.log(S, 'They sealed the outer rooms and pulled everyone in close. No runs for ten days.', 'bad'); }
      if (i === 1) { S.res.rounds -= 30; S.res.scrap -= 20; S.failUntil = S.day + 15; S.failCut = .75; E.log(S, 'Every last round and scrap of steel went to the Gate. It will have to be enough.', ''); }
      if (i === 2 && S.rival) {
        S.rival.called = 1; S.rival.mood = 1; const lv = Math.max(...alive(S).map(o => o.level), 3);
        const got = [0, 1, 2].map(() => E.addSurvivor(S, { level: Math.max(3, lv - 1), cls: pick(['bruiser', 'sharpshooter', 'survivor']) }));
        E.say(S, S.rival.name, `Abe came himself, with ${got.map(o => o.name).join(', ').replace(/, ([^,]*)$/, ' and $1')}. "We said we would not forget," he said. "Now we are even." He left the three of them at the Gate and walked home alone.`);
      }
    },
  };
  const sr0 = E.startRun;
  E.startRun = (S, ...a) => (S.failPull && S.day < S.failPull ? false : sr0(S, ...a));
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'failing') { const i = [2, 1, 0].find(j => c.choices[j] && c.choices[j][0] !== '~'); return i == null ? 3 : i; }
    return ch0(S, c);
  }; }, 0);

  // --- the day wrapper: prep numbers, farewells, score tracking, the failing warning
  const ed = E.endDay;
  E.endDay = S => {
    const s0 = S.score, f0 = (S.stat || {}).foes || 0, w0 = (S.stat || {}).survivedWait || 0;
    farewells(S);
    failMult = S.failUntil && S.day < S.failUntil ? (S.failCut || .75) : 1;
    let r; try { r = ed(S); } finally { failMult = 1; }
    try {
      const c = sc(S), df = ((S.stat || {}).foes || 0) - f0, dw = ((S.stat || {}).survivedWait || 0) - w0;
      c.foesED += df; c.days += (S.score - s0) - df * 3 - dw * 40;
      if (S.raidNow && S.boss && S.boss.named && S.boss.foesN == null) S.boss.foesN = (S.raidNow.foes || []).length;
      farewells(S);
      if (!S.over) {
        S.gateFalls = S.gateFalls || [];
        const n = alive(S).length, peak = S.peakPop || n, recent = S.gateFalls.filter(d => d > S.day - 30).length;
        if (n >= 4 && S.day >= 90 && S.day < 355 && (!S.failAsked || S.day - S.failAsked >= 60) && ((peak >= 12 && n <= peak * .6) || recent >= 3)) { S.failAsked = S.day; S.queue.push({ k: 'failing', p: {} }); }
      }
    } catch (e) { }
    return r;
  };
  if (E.Q && E.Q.finish) {
    const fin0 = E.Q.finish;
    E.Q.finish = S => {
      const q = S.quest; const r = fin0(S);
      try { if (q && q.defend && q.rep && q.rep.failed) { S.gateFalls = S.gateFalls || []; S.gateFalls.push(S.day); } farewells(S); } catch (e) { }
      return r;
    };
  }
  const dec0 = E.decide;
  E.decide = (S, i) => { const r = dec0(S, i); farewells(S); return r; };

  // --- one score sheet, written after the ending bonus so there is only one total
  const fn0 = E.finish;
  E.finish = (S, k) => {
    if (S.mastDone && !S.mastScored) { S.mastScored = 1; S.score += 1000; }
    if (S.girlDead && !S.girlScored) { S.girlScored = 1; S.score += 750; }
    const before = S.score; const r = fn0(S, k);
    try {
      const st = S.stat || {}, c = sc(S), bonus = S.score - before, foes = st.foes || 0, tro = (S.trophies || []).length;
      const rows = [
        ['Days survived', S.day, Math.max(0, c.days)],
        ['Foes beaten', foes, c.foesED * 3 + Math.max(0, foes - c.foesED) * 5],
        ['Boss nights held', `${tro} of 3${tro ? ` (${S.trophies.join(', ')})` : ''}`, tro * 500],
        ['Signal Mast', S.mastDone ? 'finished' : `${S.mast || 0} of 3`, S.mastDone ? 1000 : 0],
        ['The girl in the yellow raincoat', S.girlDead ? 'hunted down' : 'still out there', S.girlDead ? 750 : 0],
        ['Waits survived', st.survivedWait || 0, (st.survivedWait || 0) * 40],
        ['Ending', S.ending ? S.ending.t : '', bonus],
      ];
      const known = rows.reduce((a, x) => a + x[2], 0);
      rows.push(['Rescues, levels, trips and choices', `${st.rescued || 0} rescued`, Math.max(0, S.score - known)]);
      rows.push(['Alive at the end', alive(S).length, 0]);
    for (let ri = rows.length - 1; ri >= 0; ri--) if ((rows[ri][1] === '—' || rows[ri][1] === 0 || rows[ri][1] === 'never met' || rows[ri][1] === 'no') && !rows[ri][2] && rows[ri][0] !== 'Alive at the end') rows.splice(ri, 1);
      S.scoreSheet = Object.fromEntries(rows.map(x => [x[0], x[2]]));
      let b = {}; try { b = JSON.parse(localStorage.getItem('tofu.shelter.best') || '{}'); } catch (e) { }
      let line;
      if (!b.score) line = 'Your first full run.';
      else if (S.score > b.score) line = `A new best run, ${(S.score - b.score).toLocaleString()} points over the old best of ${b.score.toLocaleString()}.`;
      else {
        const gap = b.score - S.score; let why = '';
        if (b.sheet) { const worst = rows.map(x => [x[0], x[2] - (b.sheet[x[0]] || 0)]).sort((a, z) => a[1] - z[1])[0]; if (worst && worst[1] < 0) why = ` Most of it was ${worst[0].toLowerCase()} (${worst[1].toLocaleString()} against that run).`; }
        line = `${gap.toLocaleString()} points short of your best (${b.score.toLocaleString()}, ${b.day} days).${why}`;
      }
      const sheet = `\n\nScore: ${S.score.toLocaleString()}\n${rows.map(x => `— ${x[0]}: ${x[1]}${x[2] ? `  (+${x[2].toLocaleString()})` : ''}`).join('\n')}\n${line}`;
      if (S.ending) S.ending.x = String(S.ending.x).replace(/\n\n— Days survived:[\s\S]*$/, '') + sheet;
    } catch (e) { }
    return r;
  };
})();

// ---------- The testers' seventh-round ideas (2026-12-03, DB said "yes", invented for DB's review):
// a score sheet on every ending (wipes too) with boss nights scored, the boss card first with a short
// fight and a clear last round, farewells built from each person's own year with a roll call on big nights,
// Hollow Creek's debt callable whenever it is owed, and a plain digger warning.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const alive = S => E.humans(S).filter(o => o.alive);
  const NAMES = { 120: 'The Butcher', 220: 'The Iron Column', 320: 'The Tide' };
  const his = p => (p.he === 'he' ? 'his' : 'her'), He = p => (p.he === 'he' ? 'He' : 'She');
  const list = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');

  // ===== a. per-person records, so a farewell can say something true
  const fightRecord = (S, q) => {
    try {
      (q.team || []).forEach(id => { const p = S.people.find(o => o.id === id); if (p) { p.rec = p.rec || {}; if (q.defend) p.rec.gate = (p.rec.gate || 0) + 1; else p.rec.trips = (p.rec.trips || 0) + 1; } });
      (q.log || []).forEach(l => {
        const m = /^(?:COSMIC CRIT! )?([A-Z][a-z]+) (?:shoots|hits|stabs|strikes|slashes) (.+?) for (\d+)/.exec(String(l.t || '')); if (!m) return;
        const p = S.people.find(o => o.name === m[1] && (q.team || []).includes(o.id)); if (!p) return;
        p.rec = p.rec || {}; const d = +m[3];
        if (!p.rec.best || d > p.rec.best.d) p.rec.best = { d, foe: m[2], day: S.day };
      });
      (q.log || []).forEach(l => { const m = /^(.+?) falls\.$/.exec(String(l.t || '')); if (m && NAMES[S.boss && S.boss.key] === m[1]) (q.team || []).forEach(id => { const p = S.people.find(o => o.id === id); if (p) { p.rec = p.rec || {}; p.rec.boss = m[1]; } }); });
    } catch (e) { }
  };
  const sr0 = E.startRun;
  E.startRun = (S, ...a) => { const r = sr0(S, ...a); try { if (r !== false) { const run = (S.runs || [])[S.runs.length - 1]; (run && run.team || []).forEach(id => { const p = S.people.find(o => o.id === id); if (p) { p.rec = p.rec || {}; p.rec.runs = (p.rec.runs || 0) + 1; } }); } } catch (e) { } return r; };

  // ===== b. farewells from their own year, and a roll call on big nights
  const family = (S, p) => alive(S).filter(o => o.id !== p.id && (o.mom === p.id || o.dad === p.id || p.mom === o.id || p.dad === o.id || (o.mom && o.mom === p.mom) || (o.dad && o.dad === p.dad) || o.cameWith === p.id || p.cameWith === o.id));
  const detail = (S, p, days) => {
    const r = p.rec || {}, out = [];
    if (r.boss) out.push(`${He(p)} was on the Gate the night ${r.boss} came, and lived to tell it.`);
    if (r.best && r.best.d >= 6) out.push(`${His(p)} best day: ${r.best.d} damage in one hit, on ${r.best.foe}, Day ${r.best.day}.`);
    if (r.gate >= 3) out.push(`Stood on the Gate ${r.gate} times.`);
    if (r.runs >= 4) out.push(`Went out on ${r.runs} runs, and came back from all but the last.`);
    const dog = E.dogs ? E.dogs(S).find(d => d.owner === p.id && d.alive) : null;
    if (dog) out.push(`${dog.name} waited by ${his(p)} bunk all night, and would not eat.`);
    if (p.joined <= 1) out.push(`${He(p)} was one of the first, here before the rain.`);
    if (!out.length) out.push(pick([`${His(p)} bunk was made. It was always made.`, `Somebody found ${his(p)} boots by the door, laced, ready for a run that is not coming.`, `There was half a cup of tea on the table, still warm.`]));
    return out.slice(0, 2).join(' ');
  };
  function His(p) { return p.he === 'he' ? 'His' : 'Her'; }
  E.fwNew = S => {
    try {
      S.fwAt = S.fwAt ?? (S.memorial || []).length;
      const fresh = (S.memorial || []).slice(S.fwAt); S.fwAt = (S.memorial || []).length;
      if (S.over) return;
      const lost = [];
      fresh.filter(m => !m.dog).forEach(m => {
        const p = S.people.find(o => `${o.name} ${o.last}` === m.name && !o.alive); if (!p) return;
        const days = (m.day || S.day) - (p.joined || 1); if (days < 120) return;
        lost.push({ m, p, days });
      });
      if (!lost.length) return;
      lost.sort((a, b) => b.days - a.days);
      const full = lost.length >= 4 ? lost.slice(0, 2) : lost;
      if (lost.length >= 4) S.queue.push({ k: 'note', p: { title: `Roll call: ${lost.length} long-timers`, text: `They read the names out in the Common Room, the way they did on the first night.\n\n${lost.map(({ m, p, days }) => `${p.name} ${p.last}, ${days} days. ${m.why}`).join('\n')}\n\nNobody said anything after the last one.`, art: {} } });
      full.forEach(({ m, p, days }) => {
        const title = `${p.name}, ${days} days`; if (S.queue.some(q => q.k === 'note' && q.p && q.p.title === title)) return;
        const L = E.lifeText ? E.lifeText(p) : null, fam = family(S, p).slice(0, 3).map(o => o.name);
        const facts = `${m.cls || 'Survivor'}, level ${m.level || p.level}. ${p.joined <= 1 ? 'Here since the first day.' : `Came in on Day ${p.joined}.`}`;
        const text = `${facts}\n\n${L ? `${L.line}\n\n` : ''}${m.why}\n\n${detail(S, p, days)}${fam.length ? ` ${list(fam)} sat up all night with ${his(p)} things.` : ''}${m.ep ? `\n\n"${m.ep}"` : ''}`;
        S.queue.push({ k: 'note', p: { title, text, art: { p: p.sprite } } });
      });
    } catch (e) { }
  };

  // ===== c. the boss night: card first, a short fight with a clear end, numbers on the scout card
  const front = S => { try { const i = S.queue.findIndex(q => q.k === 'bossafter'); if (i > 0) S.queue.unshift(S.queue.splice(i, 1)[0]); } catch (e) { } };
  if (E.Q && E.Q.finish) {
    const fin0 = E.Q.finish;
    E.Q.finish = S => {
      const q = S.quest, boss = q && q.defend && S.bossAfterPending ? NAMES[S.bossAfterPending.key] : null;
      if (q) fightRecord(S, q);
      const r = fin0(S);
      try {
        if (boss && S.bossFightLog && S.bossFightLog.length) {
          let rounds = S.bossFightLog.map(l => { const seen = new Set(); const [h, ...rest] = l.split(': '); const s = rest.join(': ').split(/(?<=[a-z0-9)\]][.!])\s+/).filter(x => x && !seen.has(x) && seen.add(x)); return s.length ? `${h}: ${s.join(' ')}` : null; }).filter(Boolean);
          if (rounds.length > 18) rounds = [...rounds.slice(0, 14), '…', ...rounds.slice(-3)];
          rounds.push(q.rep && q.rep.failed ? (S.bossFightLog.some(l => String(l).includes(`${boss} falls`)) ? `The end: ${boss} went down at the Gate, but the rest of them broke through over the ones who held it.` : `The end: the Gate broke, and ${boss} walked in over the ones who held it.`) : `The end: ${boss} went down at the Gate, and the rest of them broke and ran.`);
          S.bossFightLog = rounds;
        }
      } catch (e) { }
      front(S);
      return r;
    };
  }
  if (EV.bossintel) {
    const bv = EV.bossintel.view;
    EV.bossintel.view = (S, p) => {
      const v = bv(S, p);
      if (!/What each choice is worth/.test(v.text)) v.text += '\n\nWhat each choice is worth: traps stop about one in five before the Gate. Guns turn back about one in eight. Steel keeps out about one in six. Hiding works about four times in ten, and when it fails, it fails badly.';
      return v;
    };
  }

  // ===== d. scoring: boss nights count both ways, and every ending gets the sheet
  if (EV.bossafter) {
    const bp = EV.bossafter.pick;
    EV.bossafter.pick = (S, p, i) => { if (p.fell && !p.scored) { p.scored = 1; S.score = Math.max(0, S.score - 750); S.bossLost = (S.bossLost || 0) + 1; } return bp(S, p, i); };
  }
  const cause = S => {
    const c = S.causes || {}; const k = Object.keys(c).sort((a, b) => c[b] - c[a])[0];
    if (!k || !c[k]) return '';
    const name = { dig: 'diggers coming up through the floor', gate: 'the Gate falling', boss: 'the boss nights', other: 'sickness, runs and the dark' }[k];
    return `${alive(S).length ? 'Most of the names on the Wall came from' : 'What killed you'}: ${name} (${c[k]} dead).`;
  };
  const sheet = (S, bonus) => {
    const st = S.stat || {}, c = S.sc || { days: 0, foesED: 0 }, foes = st.foes || 0, tro = (S.trophies || []).length, lostB = S.bossLost || 0;
    const rows = [
      S.dayN ? ['Days survived', `${S.dayN} days × 10, plus ${(S.pd || 0).toLocaleString()} person-days × 2`, S.dayN * 10 + (S.pd || 0) * 2] : ['Days survived', `${S.day} (10 a day, plus 2 for each person each day)`, Math.max(0, c.days)],
      ['Levels gained', S.lvGain || 0, (S.lvGain || 0) * 15],
      ['Sky strikes lived through', st.strikes || 0, S.strikePts || 0],
      ['The Thing in the Ash', S.lastOut ? { killed: 'killed', off: 'driven off', in: 'got in' }[S.lastOut] : S.stayed ? 'not yet' : 'never met', S.thingPts || 0],
      ['Stayed below', S.stayed ? 'yes' : (S.leaveK === 'shutdown' || S.leaveK === 'council') ? 'yes, your own way' : 'no', S.stayed ? 2000 : 0],
      [S.leaveK === 'shutdown' ? 'Went below on your own' : S.leaveK === 'council' ? 'Waited it out for the Council' : S.leaveK === 'fleet' ? 'Left as the sky fell' : 'Left before the sky fell', S.leaveBonus ? (S.leaveK === 'shutdown' ? `${S.leaveN} of you, below without her (the weeks below told, not played)` : S.leaveK === 'council' ? `${S.leaveN} of you, below until the sky stopped falling (told, not played)` : `${S.leaveN} of you left ${S.leaveK === 'fleet' ? 'on the ships, as it fell' : 'before the sky fell'}`) : '—', S.leaveBonus || 0],
      ['Foes beaten', foes, c.foesED * 3 + Math.max(0, foes - c.foesED) * 5],
      ['Boss nights held', `${tro} of 3${tro ? ` (${S.trophies.join(', ')})` : ''}`, tro * 2000],
      ['Boss nights lost', lostB, -lostB * 750],
      ['Signal Mast', S.mastDone ? 'finished' : `${S.mast || 0} of 3`, S.mastDone ? 1000 : 0],
      ['The girl in the yellow raincoat', S.girlDead ? 'hunted down' : 'still out there', S.girlDead ? 750 : 0],
      ['Waits survived', st.survivedWait || 0, (st.survivedWait || 0) * 40],
      ['Ending', S.ending ? S.ending.t : 'nobody left', bonus],
    ];
    if (S.erasedPen) rows.push(['Erased by The Correction', 'everyone you saved', -S.erasedPen]);
    const known = rows.reduce((a, x) => a + x[2], 0) + (S.aliveBonus || 0);
    const lump = S.dayN ? S.score - known : Math.max(0, S.score - known), qn = Object.values(S.qcount || {}).reduce((a, v) => a + v, 0);
    const qs = Math.max(0, Math.min(lump, Math.round(S.scQ || 0))), cs = Math.max(0, Math.min(lump - qs, Math.round(S.scC || 0)));
    rows.push(['Quests and runs', `${qn} quest${qn === 1 ? '' : 's'} finished`, qs]);
    rows.push(['Rescues and good calls on cards', `${st.rescued || 0} rescued`, cs]);
    rows.push(['Story choices, births, finds and small wins', 'everything else on the cards', lump - qs - cs]);
    rows.push(['Alive at the end', S.ending && S.ending.t === 'The Correction' ? '0 (all of them came apart with it)' : `${alive(S).length}${S.aliveBonus ? ' × 400' : ''}`, S.aliveBonus || 0]); for (let ri = rows.length - 1; ri >= 0; ri--) if ((rows[ri][1] === '—' || rows[ri][1] === 0 || rows[ri][1] === 'never met' || rows[ri][1] === 'no') && !rows[ri][2] && rows[ri][0] !== 'Alive at the end') rows.splice(ri, 1);
    S.scoreSheet = Object.fromEntries(rows.map(x => [x[0], x[2]]));
    let b = {}; try { b = JSON.parse(localStorage.getItem('tofu.shelter.best') || '{}'); } catch (e) { }
    let line;
    if (!b.score) line = 'Your first full run.';
    else if (S.score > b.score) line = `A new best run, ${(S.score - b.score).toLocaleString()} points over the old best of ${b.score.toLocaleString()}.`;
    else {
      let why = '';
      if (b.sheet) { const w = rows.filter(x => !/below/i.test(x[0])).map(x => [x[0], x[2] - (b.sheet[x[0]] || 0)]).sort((a, z) => a[1] - z[1])[0]; if (w && w[1] < 0) why = ` The biggest gap: ${w[0] === 'Days survived' ? 'people kept alive, day after day' : w[0].toLowerCase()} (${w[1].toLocaleString()}).`; }
      else if (b.day && S.day < b.day) why = ` The biggest gap: ${b.day - S.day} fewer days.`;
      line = `${(b.score - S.score).toLocaleString()} points short of your best (${b.score.toLocaleString()}, ${b.day} days).${why}`;
    }
    const cz = (E.causeLine && E.causeLine(S)) || cause(S);
    return `Score: ${S.score.toLocaleString()}\n${rows.map(x => `— ${x[0]}: ${x[1]}${x[2] ? `  (${x[2] > 0 ? '+' : ''}${x[2].toLocaleString()})` : ''}`).join('\n')}\n${line}${cz ? `\n${cz}` : ''}`;
  };
  const fn0 = E.finish;
  E.finish = (S, k) => {
    const r = fn0(S, k);   // the inner wrapper adds the Mast, girl and ending bonus and writes the old sheet
    try {
      const bonus = { best: 3000, good: 2000, mixed: 1200, bad: 600, worst: 300 }[S.ending && S.ending.s] || 0;
      if (S.ending) S.ending.x = String(S.ending.x).replace(/\n\nScore: [\s\S]*$/, '') + `\n\n${sheet(S, bonus)}`;
    } catch (e) { }
    return r;
  };
  E.sheetText = sheet;
  E.wipeSheet = S => { try { if (S.mastDone && !S.mastScored) { S.mastScored = 1; S.score += 1000; } if (S.girlDead && !S.girlScored) { S.girlScored = 1; S.score += 750; } return sheet(S, 0); } catch (e) { return ''; } };

  // ===== e. causes of death by night, a plain digger warning, Hollow Creek's debt whenever it is owed
  if (EV.threat) {
    const tv = EV.threat.view;
    EV.threat.view = (S, p) => { const v = tv(S, p); try { if (S.threat && S.threat.under && !/DIGGERS/.test(v.text)) v.text += '\n\nDIGGERS: something is tunnelling under the lowest level. The Gate will not see them. Concrete over the lowest floor stops them.'; } catch (e) { } return v; };
  }
  EV.calldebt = {
    view: S => ({ title: `${S.rival.name} owes you`, text: `Abe said "We owe you," and he meant it. There are ${alive(S).length} of you now. A few fighters from ${S.rival.name} would change the next month.\n\nYou can only ask once.`, art: {}, choices: [`Call in the debt: ask for fighters`, 'Not yet. Save it for worse'] }),
    pick: (S, p, i) => { if (i === 0 && EV.failing) EV.failing.pick(S, {}, 2); },
  };
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'calldebt') return 0;
    if (c && c.key === 'threat' && c.choices) { const i = c.choices.findIndex(t => /^Pour concrete/.test(t)); if (i >= 0 && S.res.scrap >= 10) return i; }
    return ch0(S, c);
  }; }, 0);
  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length, l0 = (S.log || []).length;
    const r = ed(S);
    try {
      const deadL = (S.memorial || []).slice(m0).filter(m => !m.dog);
      if (deadL.length) {
        const txt = (S.log || []).slice(l0).map(l => l.t || '').join(' '), dig = /dug up through the floor/.test(txt), bossN = S.boss && S.boss.day === S.day;
        S.causes = S.causes || {};
        deadL.forEach(m => { const raid = /holding|Lost at|got in|Gate|Killed by/i.test(m.why || ''); const k = raid ? (dig ? 'dig' : bossN ? 'boss' : 'gate') : 'other'; S.causes[k] = (S.causes[k] || 0) + 1; });
      }
      if (/dug up through the floor/.test((S.log || []).slice(l0).map(l => l.t || '').join(' '))) E.log(S, 'Concrete over the lowest floor would have stopped them.', 'bad');
      if (!S.over && S.rival && S.rival.mood === 2 && !S.rival.called && !S.debtAsked) {
        const n = alive(S).length, peak = S.peakPop || n;
        if (n >= 3 && n <= peak * .75 && S.day < 355) { S.debtAsked = 1; S.queue.push({ k: 'calldebt', p: {} }); }
      }
      front(S);
    } catch (e) { }
    return r;
  };
  if (E.Q && E.Q.finish) {
    const fin1 = E.Q.finish;
    E.Q.finish = S => {
      const q = S.quest, m0 = (S.memorial || []).length; const r = fin1(S);
      try { if (q && q.defend) { const dead = (S.memorial || []).slice(m0).filter(m => !m.dog).length; if (dead) { const k = S.boss && S.boss.named && S.boss.day >= S.day - 1 ? 'boss' : 'gate'; S.causes = S.causes || {}; S.causes[k] = (S.causes[k] || 0) + dead; } } } catch (e) { }
      return r;
    };
  }
})();

// ---------- The testers' eighth-round ideas (2026-12-03, DB said "yes", invented for DB's review):
// boss nights that matter (big points, live prep odds, no surprise diggers), a stand-or-fall-back choice
// before the boss fight with an MVP line, farewells that only say true things and a full roll call,
// and a finale after Day 365: what each choice demands, nights under the falling sky, and a last raid.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const alive = S => E.humans(S).filter(o => o.alive);
  const NAMES = { 120: 'The Butcher', 220: 'The Iron Column', 320: 'The Tide' };
  const his = p => (p.he === 'he' ? 'his' : 'her'), His = p => (p.he === 'he' ? 'His' : 'Her'), He = p => (p.he === 'he' ? 'He' : 'She');
  const list = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const roomName = (S, id) => { const r = id && E.roomOf ? E.roomOf(S, id) : null; return r ? ((D && D.ROOMS && D.ROOMS[r.type] && D.ROOMS[r.type].name) || r.type) : null; };

  // ===== 1. bosses matter: a held night is worth 2,000, a lost one costs 750 (the rest is in the sheet)
  if (EV.bossafter) {
    const bp = EV.bossafter.pick;
    EV.bossafter.pick = (S, p, i) => { if (!p.fell && !p.bonus) { p.bonus = 1; S.score += 1500; } return bp(S, p, i); };
    const bv = EV.bossafter.view;
    EV.bossafter.view = (S, p) => { const v = bv(S, p); if (!/points\)/.test(v.text)) v.text += p.fell ? '\n\n(Boss night lost: −750 points.)' : '\n\n(Boss night held: +2,000 points.)'; return v; };
  }
  // live odds on the scout card, worked out from tonight's forecast
  if (EV.bossintel) {
    const bv = EV.bossintel.view;
    EV.bossintel.view = (S, p) => {
      const v = bv(S, p);
      try {
        const lure = E.lure ? E.lure(S) : 0, n = alive(S).length, grow = 1 + lure * .35 + Math.max(0, n - 18) / 40;
        const est = Math.min(14, Math.round(9 * grow)), g = S.rooms.find(r => r.type === 'gate'), on = g ? E.workers(S, g).length : 0;
        const k = m => Math.max(1, Math.round(est * (1.7 / m - 1)));
        const odds = `Tonight's numbers: expect about ${est} at the Gate, with ${on} of yours on it.\n— Traps: about ${k(1.35)} of them never reach the Gate.\n— Guns: about ${k(1.5)} turn back, and eight fighters spend the day on the Gate.\n— Steel: keeps about ${k(1.4)} outside.\n— Hide: they pass by about four times in ten. When they don't, all ${Math.round(est * 1.7 / 1.35)} come in.`;
        v.text = v.text.replace(/\n\nWhat each choice is worth:[^\n]*/, '') + `\n\n${odds}`;
      } catch (e) { }
      return v;
    };
  }

  // ===== 2. the boss morning: stand at the Gate, fall back, or spend a volley; then an MVP line
  EV.bossstand = {
    view: S => {
      const b = (S.raidNow && S.raidNow.foes || []).find(f => f.boss), name = b ? b.n : 'It';
      return { title: `${name} is at the Gate`, text: `First light. ${name} is standing in the road with ${(S.raidNow.foes.length || 1) - 1} behind it. Everyone is looking at you.\n\nThe fight is yours to play. How do you meet it?`, art: {}, choices: [
        'Hold the Gate with everything',
        `${S.res.scrap < 15 ? '~' : ''}Fall back: let them into the corridor and close the doors behind them (15 scrap of repairs; ${name} starts the fight hurt)`,
        `${S.res.rounds < 25 ? '~' : ''}One volley before they reach the Gate (25 rounds; every one of them starts the fight hurt)`,
      ] };
    },
    pick: (S, p, i) => {
      const foes = S.raidNow && S.raidNow.foes || [];
      if (i === 1) { S.res.scrap -= 15; foes.filter(f => f.boss).forEach(f => { f.hp = Math.max(8, Math.round(f.hp * .6)); }); E.home(S).forEach(o => E.addStress(S, o, 1)); E.log(S, 'They gave up the Gate and fought in the corridor, where the big one could not swing.', ''); S.bossStand = 'corridor'; }
      if (i === 2) { S.res.rounds -= 25; foes.forEach(f => { f.hp = f.boss ? Math.max(10, Math.round(Math.min(f.hp, (f.max || f.hp) * .75))) : Math.max(1, f.hp - 3); }); E.log(S, 'Every gun fired at once. The road lit up white.', ''); S.bossStand = 'volley'; }
      if (i === 0) S.bossStand = 'gate';
    },
  };
  // the MVP: whoever did the most damage in the boss fight
  if (E.Q && E.Q.finish) {
    const fin0 = E.Q.finish;
    E.Q.finish = S => {
      const q = S.quest, boss = q && q.defend && S.bossAfterPending ? NAMES[S.bossAfterPending.key] : null, dmg = {};
      const bd = {}, bname = boss && E.bossName ? E.bossName(S, S.bossAfterPending.key) : boss;
      if (boss) (q.log || []).forEach(l => { const m = /^(?:COSMIC CRIT! )?([A-Z][a-z]+) (?:shoots|hits|stabs|strikes|slashes) (.+?) for (\d+)/.exec(String(l.t || '')); if (m && S.people.some(o => o.name === m[1])) { dmg[m[1]] = (dmg[m[1]] || 0) + +m[3]; if (m[2] === bname) bd[m[1]] = (bd[m[1]] || 0) + +m[3]; } });
      const m0 = (S.memorial || []).length;
      const r = fin0(S);
      try {
        track(S, m0, boss);
        const top = Object.entries(dmg).sort((a, b) => b[1] - a[1])[0];
        if (boss && S.bossFightLog && top) S.bossFightLog.push(`MVP: ${top[0]}, ${top[1]} damage in all${bd[top[0]] ? `, ${bd[top[0]]} of it on ${bname}` : ''}${S.bossStand === 'corridor' ? ', in the corridor' : S.bossStand === 'volley' ? ', after the volley' : ', on the Gate'}.`); if (boss && S.bossFightLog && top) S.bossFightLog.push(`Damage over the whole fight: ${Object.entries(dmg).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, v]) => `${n} ${v}`).join(', ')}.`);
        sweep(S);
      } catch (e) { }
      return r;
    };
  }

  // ===== 3. true farewells, a full roll call, and no "Relay Tower" killers
  const sweep = S => { (S.memorial || []).forEach(m => { if (m.why && /Q\.U\.E\.S\.T\. Relay Tower/.test(m.why)) m.why = m.why.replace(/,? by Q\.U\.E\.S\.T\. Relay Tower|Killed by Q\.U\.E\.S\.T\. Relay Tower/, s => (s.startsWith('Killed') ? 'Killed by one of the walkers' : ', by one of the walkers')); }); };
  const RUN_DEATH = /on a run|Left behind|did not come back|never came back|on the road|out on a run|at the (?!Gate)[A-Z][a-z]+ (?:station|store|mall|Bunker|Hardware)/i;
  const family = (S, p) => alive(S).filter(o => o.id !== p.id && (o.mom === p.id || o.dad === p.id || p.mom === o.id || p.dad === o.id || (o.mom && o.mom === p.mom) || (o.dad && o.dad === p.dad) || o.cameWith === p.id || p.cameWith === o.id));
  const friend = (S, p) => { const room = p.lastRoom || p.room; return alive(S).filter(o => room && (o.room === room || o.lastRoom === room)).sort((a, b) => (a.joined || 1) - (b.joined || 1))[0] || null; };
  const detail = (S, p, m) => {
    const r = p.rec || {}, out = [], runDeath = RUN_DEATH.test(m.why || '');
    if (r.led >= 10) out.push(`Led the shelter for ${r.led} days${r.laws && r.laws.length ? `, and passed ${list([...new Set(r.laws)].slice(0, 3).map(x => `"${x}"`))}` : ''}.`);
    if (r.boss) out.push(`${He(p)} was on the Gate the night ${r.boss} came, and lived to tell it.`);
    if (r.best && r.best.d >= 6) out.push(`${His(p)} best day: ${r.best.d} damage in one hit, on ${r.best.foe}, Day ${r.best.day}.`);
    if (r.gate >= 3) out.push(`Stood on the Gate ${r.gate} times.`);
    if (r.runs >= 4) out.push(runDeath ? `Went out on ${r.runs} runs, and came back from all but the last.` : `Went out on ${r.runs} runs.`);
    const dog = E.dogs ? E.dogs(S).find(d => d.owner === p.id && d.alive) : null;
    if (dog) out.push(`${dog.name} waited by ${his(p)} bunk all night, and would not eat.`);
    if (p.joined <= 1) out.push(`${He(p)} was one of the first, here before the rain.`);
    const job = roomName(S, p.lastRoom || p.room); if (!out.length && job) out.push(`${He(p)} had worked the ${job} for longer than anyone.`);
    return out.slice(0, 2).join(' ');
  };
  E.fwNew = S => {
    try {
      sweep(S);
      S.fwAt = S.fwAt ?? (S.memorial || []).length;
      const fresh = (S.memorial || []).slice(S.fwAt).filter(m => !m.dog); S.fwAt = (S.memorial || []).length;
      if (S.over || !fresh.length) return;
      const all = fresh.map(m => ({ m, p: S.people.find(o => `${o.name} ${o.last}` === m.name && !o.alive) })).map(x => ({ ...x, days: x.p ? (x.m.day || S.day) - (x.p.joined || 1) : 0 }));
      const long = all.filter(x => x.p && (x.days >= 120 || ((x.p.rec || {}).led || 0) >= 30));
      if (all.length >= 5 || long.length >= 4) {
        const top = all.slice().sort((a, b) => b.days - a.days)[0];
        const sayer = top && top.p ? (family(S, top.p)[0] || friend(S, top.p)) : null;
        S.queue.push({ k: 'note', p: { title: `Roll call: ${all.length} names`, text: `They read the names out in the Common Room, the way they did on the first night.\n\n${all.map(({ m, days }) => { let w = String(m.why || '').replace(/\s+/g, ' ').trim(); if (!/[a-z]{3}/i.test(w)) w = 'Died the same night.'; if (!/[.!?]$/.test(w)) w += '.'; return `${m.name}${days ? `, ${days} days` : ''}. ${w}`; }).join('\n')}\n\n${sayer && top ? `${sayer.name} said one thing about ${top.p.name}: "${pick([`${He(top.p)} never once complained about the cold.`, `${He(top.p)} always saved the last of the coffee for whoever came off the Gate.`, `${He(top.p)} taught me how to tie the wire on the bunks.`, `${He(top.p)} knew every one of our names by the second day.`])}" Nobody said anything after that.` : 'Nobody said anything after the last one.'}`, art: {} } });
        return;
      }
      long.forEach(({ m, p, days }) => {
        const title = `${p.name}, ${days} days`; if (S.queue.some(q => q.k === 'note' && q.p && q.p.title === title)) return;
        const L = E.lifeText ? E.lifeText(p) : null, fam = family(S, p).slice(0, 3).map(o => o.name), fr = !fam.length ? friend(S, p) : null;
        const facts = `${m.cls || 'Survivor'}, level ${m.level || p.level}. ${p.joined <= 1 ? 'Here since the first day.' : `Came in on Day ${p.joined}.`}`;
        const sat = fam.length ? ` ${list(fam)} sat up all night with ${his(p)} things.` : fr ? ` ${fr.name}, who worked beside ${p.he === 'he' ? 'him' : 'her'}, sat up all night with ${his(p)} things.` : '';
        S.queue.push({ k: 'note', p: { title, text: `${facts}\n\n${L ? `${L.line}\n\n` : ''}${m.why || 'Died in the night.'}\n\n${detail(S, p, m)}${sat}${m.ep ? `\n\n"${m.ep}"` : ''}`, art: { p: p.sprite } } });
      });
    } catch (e) { }
  };

  // ===== 4. the finale: what each choice demands, nights under the falling sky, and a last raid
  if (EV.q_end) {
    const qv = EV.q_end.view;
    EV.q_end.view = (S, p) => {
      const v = qv(S, p);
      try {
        const n = alive(S).length, eat = Math.max(1, n), food = Math.floor((S.res.food || 0) / eat), water = Math.floor((S.res.water || 0) / eat);
        v.choices = v.choices.map(c => {
          if (/^Refuse her/.test(c)) return `${c} (three weeks below with no runs: you have about ${food} days of food and ${water} of water)`;
          if (/Hollow Creek/.test(c)) return `${c} (thirty miles on foot; ends the year now)`;
          if (/simulations|fold the worlds/.test(c)) return `${c} (ends the year now; trust decides how it goes)`;
          if (/other signal/.test(c)) return `${c} (ends the year now; a good talker and the Mast help)`;
          return c;
        });
      } catch (e) { }
      return v;
    };
  }
  EV.skyfall = {
    view: (S, p) => ({ title: 'Under the falling sky', text: `${pick(['Night ' + (S.day - S.stayed) + ' below. The rock shakes every few minutes, and dust comes down from the ceiling like snow.', 'Something huge hit the ground to the north. The water in every cup jumped at once.', 'The top level is taking a beating. You can hear steel bending up there, slowly, like it is thinking about it.'])}\n\nWhere does everyone sleep tonight?`, art: {}, choices: ['Everyone in the deepest rooms (safe, but no work tomorrow)', 'Keep people at their posts (work goes on, and the top level is a gamble)'] }),
    pick: (S, p, i) => {
      if (i === 0) { S.skyDeep = S.day + 1; E.log(S, 'Everyone slept in the deep rooms, shoulder to shoulder. Nobody worked the next day.', ''); E.home(S).forEach(o => { o.stress = Math.max(0, (o.stress || 0) - 1); }); return; }
      const h = E.home(S); if (Math.random() < .4 && h.length > 3) { const o = pick(h); E.kill(S, o, 'Killed when the top level came down, under the falling sky.'); E.log(S, `The top level came down in the night. ${o.name} was up there.`, 'bad'); } else E.log(S, 'The top level held. Barely.', '');
    },
  };
  let lastMult = 1;
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, Math.max(1, Math.round(budget * lastMult)), lastMult > 1 ? Math.max(maxN || 10, 14) : maxN);
  EV.lastraid = {
    view: S => ({ title: 'Something is digging toward you', text: 'For three nights there has been a sound under the floor, under the deepest room, under everything: scraping, patient, closer every night. Tonight it stopped.\n\nWhatever has been living in the ash is at the door.', art: {}, choices: ['Everyone on the Gate. This is the last fight'] }),
    pick: S => { S.lastRaid = S.day + 1; E.log(S, 'Everyone who could hold a weapon went up to the Gate.', 'bad'); },
  };
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'bossstand') return c.choices[2][0] !== '~' ? 2 : c.choices[1][0] !== '~' ? 1 : 0;
    if (c && c.key === 'skyfall') return E.home(S).length > 10 ? 1 : 0;
    if (c && c.key === 'lastraid') return 0;
    if (c && c.key === 'q_end' && c.choices.length > 1) { const n = Math.max(1, alive(S).length), ok = c.choices.map((t, j) => j).filter(j => !(/^Refuse her/.test(c.choices[j]) && (S.res.food / n < 18 || S.res.water / n < 18))); return ok[Math.floor(Math.random() * ok.length)]; }
    return ch0(S, c);
  }; }, 0);
  const sr0 = E.startRun;
  E.startRun = (S, ...a) => (S.skyDeep && S.day <= S.skyDeep ? false : sr0(S, ...a));

  const track = (S, m0, what) => { const f = (S.memorial || []).slice(m0).filter(m => !m.dog); if (!f.length) return; const day = f[f.length - 1].day || S.day; const w = S.worstAcc && S.worstAcc.day === day ? S.worstAcc : (S.worstAcc = { day, n: 0, what: null }); w.n += f.length; if (what) w.what = what; if (!S.worst || w.n > S.worst.n || (S.worst.day === day)) S.worst = { ...w }; };
  E.trackWorst = track;
  const ed = E.endDay;
  E.endDay = S => {
    const m0 = (S.memorial || []).length;
    sweep(S);
    lastMult = S.lastRaid === S.day + 1 || S.lastRaid === S.day ? 1.8 : 1;
    if (S.lastRaid && S.lastRaid === S.day + 1 && !S.threat) S.threat = { groups: ['infected'], known: true };
    let r; try { r = ed(S); } finally { lastMult = 1; }
    try {
      S.pDays = (S.pDays || 0) + alive(S).length;
      sweep(S);
      if (S.over) return r;
      // the boss morning asks how to meet it
      if (S.raidNow && S.boss && S.boss.named && !S.boss.stood) { S.boss.stood = 1; S.queue.unshift({ k: 'bossstand', p: {} }); }
      // the worst night, for the end screen
      track(S, m0, null);
      if (S.stayed) {
        const d = S.day - S.stayed;
        if (d > 0 && d % 4 === 2 && d < 19) S.queue.push({ k: 'skyfall', p: {} });
        if (d === 17 && !S.lastRaidAsked) { S.lastRaidAsked = 1; S.queue.push({ k: 'lastraid', p: {} }); }
      }
    } catch (e) { }
    return r;
  };
  E.causeLine = S => {
    const w = S.worst; if (!w) return '';
    const total = (S.memorial || []).filter(m => !m.dog).length;
    return `${alive(S).length ? 'The worst night' : 'What killed you'}: ${w.what ? `${w.what}, ` : ''}Day ${w.day}, ${w.n} dead${total > w.n ? ` (${total} names on the Wall in all)` : ''}.`;
  };
})();

// ---------- The testers' ninth-round ideas (2026-12-03, DB said "yes", invented for DB's review):
// a true end screen, Q.U.E.S.T. silent once switched off, reserves and a turning point in boss fights,
// a finale that ends on one last fight, and the big story moments moved off their fixed days.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const alive = S => E.humans(S).filter(o => o.alive);
  const list = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const THING = 'The Thing in the Ash';

  // ===== 1. a true end screen: if anyone dies after the ending is decided, rebuild it from the final state
  const rebuild = S => {
    try {
      if (!S.ending || !E.END || !E.END[S.ending.k]) return;
      const bonus = { best: 3000, good: 2000, mixed: 1200, bad: 600, worst: 300 }[S.ending.s] || 0;
      S.ending.x = String(E.END[S.ending.k].x(S)).replace(/\n\nScore: [\s\S]*$/, '') + (E.sheetText ? `\n\n${E.sheetText(S, bonus)}` : '');
    } catch (e) { }
  };
  // Q.U.E.S.T. stays silent once she is switched off for good
  const QTITLES = /^(On the radio: Q\.U\.E\.S\.T\.|Q\.U\.E\.S\.T\., late at night)/;
  const hush = S => { if (!S.stayed) return; S.queue = S.queue.filter(q => !(q.p && QTITLES.test(q.p.title || '')) && q.k !== 'q_take'); };
  const log0 = E.log;
  E.log = (S, t, ...a) => (S && S.stayed && /Q\.U\.E\.S\.T\.|The radio turned up/.test(String(t)) ? undefined : log0(S, t, ...a));

  // ===== 2. boss fights: reserves behind the inner door, and a turning point
  if (EV.bossstand) {
    const bv = EV.bossstand.view, bp = EV.bossstand.pick;
    EV.bossstand.view = (S, p) => {
      const v = bv(S, p), spare = alive(S).filter(o => !(S.raidNow.ids || []).includes(o.id) && !o.away && !o.sealed && !o.damned && (o.hp || 0) > 0).length;
      v.choices = v.choices.map(c => c.replace('starts the fight hurt)', 'starts at about 60% health)').replace('every one of them starts the fight hurt)', 'every one of them takes about 3 damage, the boss 6)'));
      v.choices.push(`${spare < 2 ? '~' : ''}Keep ${Math.min(3, spare)} in reserve behind the inner door: when the Gate line breaks, they go in`);
      return v;
    };
    EV.bossstand.pick = (S, p, i) => { if (i === 3) { S.reserve = 1; S.bossStand = 'reserve'; E.log(S, 'Three of them waited behind the inner door with their backs to it, listening.', ''); return; } return bp(S, p, i); };
  }
  if (E.Q && E.Q.endTurn) {
    const et0 = E.Q.endTurn;
    E.Q.endTurn = S => {
      try {
        const q = S.quest, f = q && q.fight;
        if (f && q.defend && (S.reserve || S.lastFight) && !q.reserveIn) {
          const up = q.team.map(id => S.people.find(o => o.id === id)).filter(o => o && o.alive && o.hp > 0);
          if (up.length < q.team.length) {
            q.reserveIn = 1; S.reserve = 0;
            const ok = o => o && o.alive && !q.team.includes(o.id) && !o.away && !o.sealed && !o.damned && (o.hp || 0) > 0;
            let add = (S.reserveIds || []).map(id => S.people.find(o => o.id === id)).filter(ok);
            if (!add.length) add = alive(S).filter(ok).sort((a, b) => (b.level || 0) - (a.level || 0)).slice(0, S.reserveN || 3);
            S.reserveIds = null; S.reserveN = 0;
            if (add.length) {
              add.forEach(o => { q.team.push(o.id); f.acts[o.id] = 3; o.questBack = false; });
              q.log.push({ t: `The inner door opened. ${list(add.map(o => o.name))} came through it and into the fight.`, k: 'good' });
              q.turn = q.turn || `Round ${f.round}, when the Gate line broke and ${list(add.map(o => o.name))} came through the inner door`;
            }
          }
        }
        if (f && q.defend && (S.bossAfterPending || S.lastFight)) {
          const up = q.team.map(id => S.people.find(o => o.id === id)).filter(o => o && o.alive && o.hp > 0);
          if (!q.turn) { const down = (q.log || []).slice().reverse().find(l => /goes down/.test(l.t || '')); if (down && up.length <= Math.ceil(q.team.length / 2)) q.turn = `Round ${(() => { const L = q.log || [], di = L.lastIndexOf(down); return 1 + L.slice(0, di).filter(l => l.k === 'round' || /^Round \d+$/.test(String(l.t || ''))).length; })()}, when ${String(down.t).replace(/ goes down\.?$/, '')} went down`; }
        }
      } catch (e) { }
      return et0(S);
    };
  }

  // ===== 3. the finale ends on one last fight
  if (EV.skyfall) {
    const sv = EV.skyfall.view, sp = EV.skyfall.pick;
    EV.skyfall.view = (S, p) => {
      const v = sv(S, p), wk = Math.floor((S.day - S.stayed) / 7), risk = Math.min(70, 25 + wk * 15);
      v.text = `${pick(['Night ' + (S.day - S.stayed) + ' below. The rock shakes every few minutes, and dust comes down from the ceiling like snow.', 'Something huge hit the ground to the north. The water in every cup jumped at once.', 'The top level is taking a beating. You can hear steel bending up there, slowly, like it is thinking about it.', 'The air tastes of copper tonight. The kids have stopped asking when it ends.', 'A piece of the sky the size of a house came down a mile off. The lights went out for an hour, and nobody said a word in the dark.', 'It has been raining fire since dusk. The hatch is too hot to touch.'])}\n\nWhere does everyone sleep tonight? (The top level is a ${risk}% gamble tonight.)`;
      p.risk = risk;
      return v;
    };
    EV.skyfall.pick = (S, p, i) => {
      if (i === 0) return sp(S, p, 0);
      const h = E.home(S); if (Math.random() < (p.risk || 40) / 100 && h.length > 3) { const o = pick(h); E.kill(S, o, 'Killed when the top level came down, under the falling sky.'); E.log(S, `The top level came down in the night. ${o.name} was up there.`, 'bad'); } else E.log(S, 'The top level held. Barely.', '');
    };
  }
  if (EV.q_end) {
    const qv = EV.q_end.view;
    EV.q_end.view = (S, p) => { const v = qv(S, p); v.choices = v.choices.map(c => c.replace(/\(three weeks below with no runs: you have about \d+ days of food and \d+ of water\)/, `(three weeks below with no runs; the stores hold ${Math.round(S.res.food || 0)} food and ${Math.round(S.res.water || 0)} water, and the Grow Beds keep going)`)); return v; };
  }
  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'skyfall') return (c.p && c.p.risk || 40) >= 50 || E.home(S).length < 12 ? 0 : 1;
    if (c && c.key === 'bossstand' && c.choices[3] && c.choices[3][0] !== '~' && Math.random() < .35) return 3;
    return ch0(S, c);
  }; }, 0);

  const ed = E.endDay;
  E.endDay = S => {
    hush(S);
    if (S.lastDone || S.lastPend) S.threat = null;
    if (S.lastRaid && (S.lastRaid === S.day + 1 || S.lastRaid === S.day) && !S.lastNamed) S.threat = { ...(S.threat || { groups: ['infected'], known: true }), under: false, underTold: true };
    const r = ed(S);
    try {
      hush(S);
      if (!S.over && S.lastRaid && !S.lastNamed) {
        if (S.raidNow) {
          S.lastNamed = 1; S.lastFight = 1;
          const f = S.raidNow.foes.slice().sort((a, b) => (b.max || b.hp || 0) - (a.max || a.hp || 0))[0];
          if (f) { f.n = THING; f.hp = Math.max(32, Math.round((f.hp || 5) * 3)); f.max = f.hp; f.ar = (f.ar || 0) + 1; f.boss = 1; }
          S.raidNow.kind = `${THING} is at the Gate. This is the last fight.`;
        } else if (S.day > S.lastRaid + 1) { S.lastNamed = 1; S.lastDone = 1; }
      }
    } catch (e) { }
    return r;
  };
  if (E.Q && E.Q.finish) {
    const fin0 = E.Q.finish;
    E.Q.finish = S => {
      const q = S.quest, last = q && q.defend && S.lastFight, wasOver = S.over, m0 = (S.memorial || []).length;
      let lines = [];
      if (last) {
        try {
          let cur = []; const rounds = [];
          (q.log || []).forEach(l => { const t = String(l.t || ''); if (l.k === 'round' || /^Round \d+$/.test(t)) { if (cur.length) rounds.push(cur); cur = []; return; } if (t.includes(THING) || /falls\.|goes down|is back up|drives the needle|treats [A-Z]\w+: \+|bled out|COSMIC CRIT|inner door/i.test(t)) cur.push(t); });
          if (cur.length) rounds.push(cur);
          lines = rounds.slice(0, 12).map((r, i) => `Round ${i + 1}: ${r.slice(0, 3).join(' ')}`);
        } catch (e) { }
      }
      // remember the turning point for the boss card
      if (q && q.defend && q.turn && S.bossAfterPending) S.bossTurn = q.turn;
      const r = fin0(S);
      try {
        if (S.bossFightLog && S.bossTurn) { const i = S.bossFightLog.findIndex(l => /^The end:/.test(l)); if (i >= 0 && !S.bossFightLog.some(l => /^The turning point/.test(l))) S.bossFightLog.splice(i, 0, `The turning point: ${S.bossTurn}.`); S.bossTurn = null; }
        if (last) {
          // round42: the card waits a night, so everyone who dies of it is on it
          S.lastFight = 0; S.threat = null;
          const made = (q.dyn && q.dyn.stages && q.dyn.stages[0] && q.dyn.stages[0].made) || [], th = S.lastThing || made.find(f => f.boss);
          const lastSnap = (q.log || []).slice().reverse().find(l => l.snap), bi = made.indexOf(th);
          const hp = th ? (S.lastThing ? Math.max(0, th.hp) : lastSnap && bi >= 0 ? lastSnap.snap.f[bi] : th.hp) : 0;
          S.lastPend = { lines: E.roundLines ? E.roundLines(S, q, THING) : lines, failed: !!(q.rep && q.rep.failed), hp, max: th ? th.max : 1, m0, turn: q.turn || null, day: S.day };
        }
        if (wasOver || S.over) rebuild(S);
      } catch (e) { }
      return r;
    };
  }
  // a death after the ending is decided rebuilds the ending
  const dec0 = E.decide;
  E.decide = (S, i) => { const r = dec0(S, i); try { if (S.over && S.ending) rebuild(S); } catch (e) { } return r; };

  // ===== 4. the big story moments move off their fixed days
  const JIT = /^(Lights over the hills|Game night: Tower of Trials|The cold months|The last coffee|A drawing on the wall|Read into the radio|The names|Camped on the road|Ten|Two kids and a dog|She asks for someone|A plane|Three seats|A boy at the hatch|Last letters|Someone at the hatch|The census|Q\.U\.E\.S\.T\., late at night)$/;
  const titleOf = (S, q) => { try { if (q.p && q.p.title) return q.p.title; const ev = EV[q.k]; if (!ev || !ev.view) return ''; const S2 = Object.assign({}, S, { queue: S.queue.slice(), log: (S.log || []).slice(), res: Object.assign({}, S.res) }); return (ev.view(S2, JSON.parse(JSON.stringify(q.p || {}))) || {}).title || ''; } catch (e) { return ''; } };
  const BOSSD = [120, 220, 320];
  const ed2 = E.endDay;
  E.endDay = S => {
    const q0 = S.queue.length;
    const r = ed2(S);
    try {
      if (S.over || globalThis.NOJIT) return r;
      S.jitLater = S.jitLater || [];
      // bring back what was held over
      const due = S.jitLater.filter(x => x.day <= S.day); S.jitLater = S.jitLater.filter(x => x.day > S.day);
      due.forEach(x => S.queue.push(x.q));
      // hold some new set pieces back a few days, and keep the Mast off boss mornings
      const keep = [];
      S.queue.forEach((q, i) => {
        if (i < q0 || (q.p && q.p.jit)) return keep.push(q);
        const t = titleOf(S, q);
        if (/^The Signal Mast/.test(t) && (E.bossNear ? E.bossNear(S) : BOSSD.some(d => Math.abs(S.day - d) <= 1))) { q.p = q.p || {}; q.p.jit = 1; S.jitLater.push({ day: S.day + 3, q }); return; }
        if ((JIT.test(t) || /^(Snow|Grey blight|The water is coming in|A fever with no name|The thaw|Things falling)$/.test(t)) && S.day < 350 && Math.random() < .7) { q.p = q.p || {}; q.p.jit = 1; S.jitLater.push({ day: S.day + 3 + Math.floor(Math.random() * Math.min(18, 358 - S.day)), q }); return; }
        keep.push(q);
      });
      S.queue.splice(0, S.queue.length, ...keep);
    } catch (e) { }
    return r;
  };
})();

// ---------- The testers' tenth-round ideas (2026-12-03, DB said "yes", invented for DB's review):
// a last fight that ends (health bar, a plan at dawn, a named outcome, the true dead, a score line),
// boss fights that match their numbers (a live forecast, named reserves, every round shown, longer fights),
// boss dates and crises that move from run to run, set pieces that don't repeat, fair 11th Hour scoring,
// a deep shelter to build, batched repairs, a warning for empty posts, and a last stand instead of thirst.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const alive = S => E.humans(S).filter(o => o.alive);
  const home = S => E.home(S).filter(o => o.alive && !o.sealed && !o.damned);
  const list = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const rn = r => (D && D.ROOMS && D.ROOMS[r.type] && D.ROOMS[r.type].name) || r.type;
  const NAMES = { 120: 'The Butcher', 220: 'The Iron Column', 320: 'The Tide' };
  const THING = 'The Thing in the Ash';
  E.bossName = (S, k) => NAMES[k] || '';
  const fighters = S => home(S).filter(o => (o.hp || 0) > 0 && !o.away && !(E.life && E.life(o) && E.life(o).age < 14)).sort((a, b) => (b.level || 0) - (a.level || 0) || (b.hp || 0) - (a.hp || 0));
  const gateCrew = S => S.rooms.filter(r => r.type === 'gate' || r.type === 'guardroom').flatMap(r => E.workers(S, r)).filter(o => o.alive && (o.hp || 0) > 0);

  // ===== 1. every round of a big fight, with its real number, the big one's health, and who went down
  E.roundLines = (S, q, boss) => {
    const made = (q.dyn && q.dyn.stages && q.dyn.stages[0] && q.dyn.stages[0].made) || [];
    const bi = made.findIndex(f => f.boss), max = bi >= 0 ? (made[bi].max || made[bi].hp || 1) : 0;
    const rounds = [], down = new Set(); let cur = { n: 1, lines: [], hp: bi >= 0 ? max : null };
    (q.log || []).forEach(l => {
      const t = String(l.t || ''), m = /^Round (\d+)$/.exec(t), dn = /^(.+) goes down\.$/.exec(t);
      if (dn) { if (down.has(dn[1])) return; down.add(dn[1]); }
      if (l.k === 'round' || m) { rounds.push(cur); cur = { n: m ? +m[1] : cur.n + 1, lines: [], hp: cur.hp }; return; }
      if (l.snap && bi >= 0 && l.snap.f && l.snap.f[bi] != null) cur.hp = l.snap.f[bi];
      const pri = /goes down|is back up|drives the needle|treats [A-Z]\w+: \+|bled out|inner door|falls\.|keeps .+ alive|COSMIC CRIT|still hanging on/i.test(t) ? 0 : boss && t.includes(boss) ? 1 : null;
      if (pri != null) cur.lines.push({ t, pri, i: cur.lines.length });
    });
    rounds.push(cur);
    const bar = hp => { const v = Math.max(0, hp), k = Math.max(0, Math.min(10, Math.round(10 * v / max))); return `${'█'.repeat(k)}${'░'.repeat(10 - k)} ${v}/${max}`; };
    return rounds.filter(r => r.lines.length || r.hp != null).map(r => {
      const ls = r.lines.slice().sort((a, b) => a.pri - b.pri || a.i - b.i).slice(0, 5).sort((a, b) => a.i - b.i).map(x => x.t);
      return `Round ${r.n}: ${ls.length ? ls.join(' ') : 'The line held.'}${bi >= 0 && r.hp != null ? ` [${boss || 'It'}: ${bar(r.hp)}]` : ''}`;
    });
  };

  // ===== 2. boss nights move from run to run, and the forecast is worked out live
  const SPAN = { 120: [-8, 10], 220: [-10, 12], 320: [-10, 8] };
  const bossDays = S => {
    if (!S.bossDays) { S.bossDays = {}; for (const k in SPAN) { const [a, b] = SPAN[k], d = +k + a + Math.floor(Math.random() * (b - a + 1)); S.bossDays[k] = d - 2 > (S.day || 0) && +k - 2 > (S.day || 0) ? d : +k; } }
    return S.bossDays;
  };
  E.bossNear = S => Object.values(bossDays(S)).some(d => Math.abs(S.day - d) <= 1) || !!(S.boss && !S.boss.told && S.boss.day >= S.day - 1 && S.boss.day <= S.day + 2);
  const forecast = (S, kind) => {
    const on = gateCrew(S).length, hum = E.humans(S).length, lure = E.lure ? E.lure(S) : 0, day = S.day + 2, S2 = { ...S, day };
    const team = E.home(S), meanL = team.length ? Math.round(team.reduce((a, p) => a + (p.level || 1), 0) / team.length) : 1;
    const L = Math.max(1, Math.min(10, Math.min(E.foeLevel(S2), meanL)));
    const groups = kind === 'machine' ? ['machine'] : kind === 'infected' ? ['infected'] : ['human'];
    const grow = 1 + lure * .35 + Math.max(0, alive(S).length - 18) / 40;
    const base = g => Math.max(2, Math.min(18, Math.round((g * 1.35 + Math.min(day, 220) * .018 + Math.max(0, Math.min(day, 200) - 60) * .008 + Math.max(0, hum - 12) * .3) * E.dif(S2).raidB * (1 + lure * .3))));
    const n = [1.35, 1.5, 1.4, 1.7].map((m, i) => { const b = base(i === 1 ? Math.max(on, 8) : on); let t = 0; for (let k = 0; k < 4; k++) t += (E.pickFoes(groups, L, Math.max(2, Math.round(b * grow * m)), 14) || []).length; return Math.max(1, Math.round(t / 4)); });
    return { on, hum, n };
  };
  if (EV.bossintel) {
    const bv = EV.bossintel.view, bp = EV.bossintel.pick;
    const swap = (S, p, f) => { if (!p || !p.key) return f(); const d = S.day; S.day = p.key - 2; try { return f(); } finally { S.day = d; } };
    EV.bossintel.view = (S, p) => {
      const v = swap(S, p, () => bv(S, p));
      try {
        const kind = p.kind || ({ 120: 'human', 220: 'machine', 320: 'infected' })[p.key] || 'human';
        const key = `${gateCrew(S).length}|${E.humans(S).length}`;
        if (!p.fc || p.fc.key !== key) p.fc = { key, ...forecast(S, kind) };
        const [a, b, c, h] = p.fc.n;
        const odds = `Tonight's numbers, worked out from the ${p.fc.on} on the Gate, the ${p.fc.hum} of you and how full the stores look:\n— Traps: about ${a} reach the Gate.\n— Guns: about ${b} come, and eight of yours meet them.\n— Steel: about ${c} come, and the Gate holds longer.\n— Hide: four times in ten they pass by. When they don't, about ${h} come.`;
        v.text = String(v.text).replace(/\n\nTonight's numbers:[\s\S]*$/, '').replace(/\n\nWhat each choice is worth:[^\n]*/, '') + `\n\n${odds}`;
        if (S.qoff || S.stayed) v.text = v.text.replace('Q.U.E.S.T. calls them a clean-up crew.', 'Somebody on the radio once called them a clean-up crew.');
      } catch (e) { }
      return v;
    };
    EV.bossintel.pick = (S, p, i) => {
      const d = S.day; swap(S, p, () => bp(S, p, i));
      if (S.boss && p.key) { S.boss.day = d + 2; S.boss.key = p.key; }
      if (S.boss && p.fc) S.boss.est = p.fc.n[i];
    };
  }
  if (EV.bossafter) {
    const av = EV.bossafter.view;
    EV.bossafter.view = (S, p) => {
      const v = av(S, p);
      try {
        if (p.est == null && S.boss) { p.est = S.boss.est; p.came = S.boss.foesN; }
        if (p.est && p.came && !/The scouts said about/.test(v.text)) v.text = v.text.replace(/(\n\nHow the night went)/, `\n\nThe scouts said about ${p.est}. ${p.came} came.$1`) + (/How the night went/.test(v.text) ? '' : `\n\nThe scouts said about ${p.est}. ${p.came} came.`);
      } catch (e) { }
      return v;
    };
  }
  // the boss morning: reserves are named, and they really do come through the inner door
  if (EV.bossstand) {
    const sv = EV.bossstand.view, sp = EV.bossstand.pick;
    const spare = S => fighters(S).filter(o => !((S.raidNow && S.raidNow.ids) || []).includes(o.id)).slice(0, 3);
    EV.bossstand.view = (S, p) => {
      const v = sv(S, p), r = spare(S);
      v.choices = v.choices.map(c => (/in reserve behind the inner door/.test(c) ? `${r.length < 2 ? '~' : ''}Keep ${r.length ? list(r.map(o => o.name)) : 'whoever is spare'} in reserve behind the inner door: when the Gate line starts to break, they go in` : c));
      return v;
    };
    EV.bossstand.pick = (S, p, i) => {
      if (i !== 3) return sp(S, p, i);
      const r = spare(S); S.reserve = 1; S.reserveIds = r.map(o => o.id); S.bossStand = 'reserve';
      E.log(S, `${r.length ? list(r.map(o => o.name)) : 'Three of them'} waited behind the inner door with their backs to it, listening.`, '');
    };
  }

  // ===== 3. the last fight: a plan at dawn, a real health bar, a named outcome
  if (EV.lastraid) {
    const lv = EV.lastraid.view;
    EV.lastraid.view = (S, p) => {
      const v = lv(S, p);
      v.text += `\n\nIt is bigger than anything that has come before. How do you meet it?`;
      v.choices = ['Everyone on the Gate: the eight best fighters stand together', `${S.res.scrap < 30 ? '~' : ''}Bring the top corridor down on it first (30 scrap; it starts at about 70% health, and the top level is wrecked)`, 'Four on the Gate and four behind the deep door: when the line starts to break, they go in'];
      return v;
    };
    EV.lastraid.pick = (S, p, i) => {
      S.lastRaid = S.day + 1; S.lastPlan = i;
      if (i === 1 && S.res.scrap >= 30) { S.res.scrap -= 30; S.rooms.filter(r => r.row === 0 && r.type !== 'gate').forEach(r => { r.broken = true; }); E.log(S, 'They brought the top corridor down. The whole shelter shook, and then it was very quiet.', ''); }
      else E.log(S, i === 2 ? 'Four went up to the Gate. Four more sat behind the deep door with the lamps off.' : 'Everyone who could hold a weapon went up to the Gate.', 'bad');
    };
  }
  const OUT = {
    killed: { pts: 5000, t: `It died on the Gate. When it finally stopped moving, it took six of them to be sure. Nobody cheered. They just sat down where they were.`, end: 'and the thing that lived in the ash is dead at your Gate. Its bones are the first thing anyone has built with up there.' },
    off: { pts: 1000, t: `It broke through, and then it broke. Burned and bleeding, it dragged itself back into the ash before dawn, and did not come back.`, end: 'and the thing in the ash is still out there, slower now. Some nights you hear it digging, far off, somewhere else.' },
    in: { pts: -1500, t: `It came through. What was left of the night happened in the dark, room by room. In the morning the lowest level was bricked up, with it inside.`, end: 'and the thing in the ash is in the lowest rooms, behind the bricks. Some nights you hear it under the floor.' },
  };
  if (E.END && E.END.stay) {
    const sx = E.END.stay.x;
    E.END.stay.x = S => { let t = sx(S); if (S.lastOut && OUT[S.lastOut]) t = t.replace('and something in the ash has started to dig toward you.', OUT[S.lastOut].end); if (S.deep) t += S.lastOut === 'in' ? ` The deep shelter you dug in the last months kept the sky out. It could not keep the Thing out.` : ` The deep shelter you dug in the last months held ${S.deep >= 3 ? 'all the way down' : 'where it mattered'}.`; return t; };
  }
  const lastCard = E.lastCard = S => {
    const L = S.lastPend; S.lastPend = null;
    const out = !L.failed ? 'killed' : 'in', o = OUT[out];
    S.lastOut = out; S.thingPts = o.pts; S.score = Math.max(0, S.score + o.pts);
    const dead = [...new Set((S.memorial || []).slice(L.m0).filter(m => !m.dog).map(m => m.name.split(' ')[0]))];
    E.say(S, out === 'killed' ? `${THING} is dead` : out === 'off' ? `${THING} is driven off` : `${THING} got in`, `${L.lines && L.lines.length ? `How the night went:\n${L.lines.join('\n')}\n\n` : ''}${o.t}${L.turn ? `\n\nThe turning point: ${L.turn}.` : ''}${dead.length ? `\n\nThe names: ${list(dead)}.` : '\n\nNobody died.'}\n\nIn the morning the noise in the sky had stopped.\n\n(${THING}: ${out === 'killed' ? 'killed' : out === 'off' ? 'driven off' : 'got in'}, ${o.pts > 0 ? '+' : '−'}${Math.abs(o.pts).toLocaleString()} points.)`);
    S.lastDone = 1;
  };

  // ===== 4. set pieces that don't repeat, and a coup that tells it differently
  if (EV.faction) {
    const fv = EV.faction.view;
    const VAR = [
      null,
      (n, r) => `${n} walked into the Common Room at breakfast with the rifles from the rack and stood in front of the storeroom door. ${r} spoke for them, quietly, like it had been rehearsed: "We worked out the numbers. There isn't enough for everyone. So we're choosing."`,
      (n, r) => `In the night somebody chained the storeroom shut from the inside. ${n} are in there with the food and the guns. ${r} shouted it through the vent: "Nobody else eats until we get a real say in how this place is run."`,
    ];
    EV.faction.view = (S, p) => {
      const v = fv(S, p);
      try {
        if (v.title === 'They took the stores') {
          if (p.v == null) { const used = S.facVar || []; const opts = [0, 1, 2].filter(x => !used.includes(x)); p.v = pick(opts.length ? opts : [1, 2]); S.facVar = [...used, p.v]; }
          const crew = (p.ids || []).map(id => S.people.find(o => o.id === id && o.alive)).filter(Boolean);
          if (VAR[p.v] && crew.length >= 2) v.text = String(v.text).replace(/^[\s\S]*?Pick\."/, VAR[p.v](crew.map(o => o.name).join(' and ').replace(/ and (?=.* and )/g, ', '), crew[0].name));
        }
      } catch (e) { }
      return v;
    };
  }

  // ===== 5. builders: a deep shelter, repairs in one card, and a warning when life support is empty
  const DEEP = E.DEEP = [
    { n: 'the shaft', cost: { scrap: 40, fuel: 15 }, t: 'A shaft below the lowest level, straight down through the rock, braced with rail.' },
    { n: 'the deep room', cost: { scrap: 50, food: 30 }, t: 'A room at the bottom of the shaft, big enough for everyone to lie down, cut by hand. The people who cut it ate double.' },
    { n: 'the seals', cost: { scrap: 40, fuel: 20, meds: 10 }, t: 'Steel doors, air filters and a water cistern, so the deep room can be shut for weeks.' },
  ];
  const canPay = (S, c) => Object.entries(c).every(([k, v]) => (S.res[k] || 0) >= v);
  EV.deepdig = {
    view: S => {
      const st = S.deep || 0, m = DEEP[st], ok = canPay(S, m.cost);
      return { title: `The deep shelter: stage ${st + 1} of 3`, text: `${st === 0 ? 'When the sky falls, the top levels will not hold. Somebody has drawn a plan on the wall: dig down, past the lowest level, into the rock.\n\n' : ''}${m.t}\n\nStage ${st + 1} costs ${Object.entries(m.cost).map(([k, v]) => `${v} ${D.RES_NAME[k].toLowerCase()}`).join(', ')}. Each stage makes the nights under the falling sky safer (about 10% less risk on the top level), if you choose to stay below.`, art: {}, choices: [`${ok ? '' : '~'}Dig ${m.n}`, 'Not yet'] };
    },
    pick: (S, p, i) => {
      S.deepAsk = S.day; if (i !== 0) return;
      const st = S.deep || 0, m = DEEP[st]; if (!canPay(S, m.cost)) return;
      Object.entries(m.cost).forEach(([k, v]) => { S.res[k] -= v; });
      S.deep = st + 1;
      E.log(S, S.deep >= 3 ? 'The deep shelter is finished: shaft, room and seals. Somebody slept down there the first night, just to see. It was the quietest night anyone has had in years.' : `The deep shelter: ${m.n} is done. ${3 - S.deep} stage${3 - S.deep === 1 ? '' : 's'} to go.`, 'good');
    },
  };
  if (EV.skyfall) {
    const kv = EV.skyfall.view;
    EV.skyfall.view = (S, p) => {
      const v = kv(S, p);
      if (S.deep) { const r0 = p.risk || 40, r = Math.max(5, r0 - 10 * S.deep); p.risk = r; v.text = String(v.text).replace(`${r0}% gamble`, `${r}% gamble`) + `\n(That already counts the deep shelter: without it, the gamble would be ${r0}%.)`; }
      return v;
    };
  }
  const order = ['gate', 'generator', 'filter', 'grow', 'clinic', 'quarantine', 'bunks'];
  const prio = r => { const i = order.indexOf(r.type); return i < 0 ? 99 : i; };
  EV.repairall = {
    view: S => {
      const br = S.rooms.filter(r => r.broken).sort((a, b) => prio(a) - prio(b));
      if (!br.length) return { title: 'Repairs', text: 'Somebody already fixed everything.', art: {}, choices: ['Good'] };
      const tot = br.reduce((a, r) => a + E.repairCost(r), 0), top = br[0];
      return { title: `Repairs: ${br.length} room${br.length > 1 ? 's' : ''}, ${tot} scrap`, text: `Broken right now:\n${br.map(r => `— the ${rn(r)} (${E.repairCost(r)} scrap)`).join('\n')}\n\nYou have ${Math.floor(S.res.scrap)} scrap.`, art: {}, choices: [`${S.res.scrap < tot ? '~' : ''}Repair everything (${tot} scrap)`, `${S.res.scrap < E.repairCost(top) || br.length < 2 ? '~' : ''}Only the ${rn(top)} (${E.repairCost(top)} scrap)`, 'Later'] };
    },
    pick: (S, p, i) => {
      if (i === 2) return;
      const br = S.rooms.filter(r => r.broken).sort((a, b) => prio(a) - prio(b)), done = [];
      (i === 0 ? br : br.slice(0, 1)).forEach(r => { if (E.repair(S, r)) done.push(rn(r)); });
      if (done.length) E.log(S, `Repaired the ${list(done)}.`, 'good');
    },
  };
  const LIFE = ['filter', 'grow'];
  EV.emptyposts = {
    view: S => {
      const n = E.needs(S), dw = Math.floor(S.res.water / Math.max(.1, n.water)), df = Math.floor(S.res.food / Math.max(.1, n.food));
      const empty = S.rooms.filter(r => LIFE.includes(r.type) && !r.broken && !E.workers(S, r).length);
      return { title: 'Nobody is on the life support', text: `${list(empty.map(r => `the ${rn(r)}`)) || 'Every room'} ${empty.length > 1 ? 'have' : 'has'} nobody working ${empty.length > 1 ? 'them' : 'it'}. You have about ${dw} days of water and ${df} of food.\n\nYou can fill every empty post in one go, from whoever is doing the least important work.`, art: {}, choices: ['Fill every empty post now', 'Leave it'] };
    },
    pick: (S, p, i) => {
      if (i !== 0) return;
      const moved = E.emptyFill(S, false);
      E.log(S, moved.length ? `Moved ${list(moved)}.` : 'There was nobody free to move.', moved.length ? 'good' : 'bad');
    },
  };

  // who could fill an empty life-support post (dry: just say whether anyone could)
  E.emptyFill = (S, dry) => {
    const moved = [], keep = ['gate', 'guardroom', 'clinic', ...LIFE];
    for (const r of S.rooms.filter(r => LIFE.includes(r.type) && !r.broken && !E.workers(S, r).length)) {
      const pool = home(S).filter(o => !o.away && !(E.life && E.life(o) && E.life(o).age < 12)).filter(o => { const ro = o.room ? E.roomOf(S, o.room) : null; return !ro || !keep.includes(ro.type) || (LIFE.includes(ro.type) && E.workers(S, ro).length >= 3); });
      for (const o of pool.slice(0, 2)) { if (dry) return [o.name]; if (E.assign(S, o, r)) moved.push(`${o.name} to the ${rn(r)}`); }
    }
    return moved;
  };

  // ===== 6. a last stand instead of dying of thirst
  EV.finalstand = {
    view: S => {
      const h = alive(S), what = S.res.water < S.res.food ? 'water' : 'food';
      return { title: `The last of the ${what}`, text: `There are ${h.length} of you: ${list(h.map(o => o.name))}. The ${what} is nearly gone, and nobody is coming.\n\nThere is still a choice about how this ends.`, art: {}, choices: [`One last run: ${h[0] ? fighters(S)[0] ? fighters(S)[0].name : h[0].name : 'someone'} goes out for water and food (a gamble)`, 'Open the hatch and go out fighting, together', 'Hold on, and ration what is left'] };
    },
    pick: (S, p, i) => {
      const h = alive(S);
      if (i === 0) {
        const o = fighters(S)[0] || h[0]; if (!o) return;
        if (E.d10() + ((o.level || 1) >= 6 ? 2 : 0) >= 6) { S.res.water += 25; S.res.food += 15; E.say(S, 'One last run', `${o.name} came back at dusk with a water drum on ${o.he === 'he' ? 'his' : 'her'} back and a sack of cans. Nobody said anything. They just held on to ${o.he === 'he' ? 'him' : 'her'}.`); }
        else { E.kill(S, o, 'Went out for water at the very end, and did not come back.'); E.say(S, 'One last run', `${o.name} went up the ladder at dawn. ${o.he === 'he' ? 'He' : 'She'} did not come back. The others waited at the hatch until it was dark.`); }
        return;
      }
      if (i === 1) {
        S.score += 500; S.finalStand = 1;
        h.forEach(o => E.kill(S, o, `Went out through the hatch fighting, together, on Day ${S.day}.`));
        E.log(S, `They opened the hatch at dawn and went out together, every one of them armed. A last stand (+500 points).`, 'bad');
      }
    },
  };

  // ===== 7. the year keeps score honestly, and the Gate that never falls draws something bigger
  let streak = 1;
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, Math.max(1, Math.round(budget * streak)), maxN);
  if (E.toggleLaw) { const tl = E.toggleLaw; E.toggleLaw = (S, k) => { const had = (S.laws || []).includes(k), L = E.leader && E.leader(S); const r = tl(S, k); try { if (!r && !had && L && E.LAWS[k]) { L.rec = L.rec || {}; (L.rec.laws = L.rec.laws || []).push(E.LAWS[k].n); } } catch (e) { } return r; }; }
  const fn0 = E.finish;
  E.finish = (S, k) => {
    try {
      if (k !== 'stay' && k !== 'atone' && !S.stayed && S.day >= 360 && !S.leaveBonus) { const n = alive(S).length; if (n) { S.leaveN = n; S.leaveK = k; S.leaveBonus = k === 'shutdown' ? 2000 : 8500 + 19 * (10 + 2 * n); S.score += S.leaveBonus; } }
    } catch (e) { }
    return fn0(S, k);
  };
  const lg0 = E.log;
  E.log = (S, t, k) => (S && S.qoff && /\bshe\b[^.]*on the radio|on the radio[^.]*\bshe\b/i.test(String(t)) && !/^The radio turned up/.test(String(t)) ? undefined : lg0(S, t, k));

  const ed = E.endDay;
  E.endDay = S => {
    const d0 = S.day, strikes0 = (S.stat && S.stat.strikes) || 0;
    bossDays(S);
    // a boss night that never came to the Gate doesn't name the next raid
    if (S.boss && S.boss.done && !S.boss.named && S.day >= S.boss.day) { S.boss.named = 1; S.boss.stood = 1; S.boss.teamSet = 1; }
    // the Gate that never falls draws something bigger
    const falls = S.gateFalls || [], lastFall = falls.length ? Math.max(...falls) : 0;
    streak = !S.stayed && S.day >= 60 && S.day - lastFall >= 40 && !(S.boss && !S.boss.done && S.boss.day === S.day + 1) ? 1.15 : 1;
    if (streak > 1 && S.day - (S.streakTold ?? -99) >= 30) { S.streakTold = S.day; E.log(S, 'Word has spread that your Gate never falls. Bigger things are coming to test it.', 'bad'); }
    let r; try { r = ed(S); } finally { streak = 1; }
    try {
      // honest score keeping
      if (S.day > d0) { S.dayN = (S.dayN || 0) + 1; S.pd = (S.pd || 0) + E.humans(S).length; }
      const st1 = (S.stat && S.stat.strikes) || 0; if (st1 > strikes0) S.strikePts = (S.strikePts || 0) + 150 * (st1 - strikes0) + (d0 === E.STRIKE_DAY ? 1000 : 0);
      let g = 0; S.people.forEach(o => { if (o.lv0 == null) o.lv0 = o.level || 1; g += Math.max(0, (o.level || 1) - o.lv0); }); S.lvGain = g;
      const L = E.leader && E.leader(S); if (L) { L.rec = L.rec || {}; L.rec.led = (L.rec.led || 0) + 1; }
      if (S.over) return r;

      // boss scouting on this run's days, not the fixed ones
      const bd = bossDays(S);
      if ([120, 220, 320].includes(S.day + 2)) S.queue = S.queue.filter(q => !(q.k === 'bossintel' && !(q.p && q.p.key)));
      for (const k in bd) if (bd[k] === S.day + 2 && !S.stayed && home(S).length && !S.queue.some(q => q.k === 'bossintel' && q.p && q.p.key === +k) && !(S.boss && S.boss.key === +k)) S.queue.push({ k: 'bossintel', p: { key: +k } });
      // the boss night: up to six on the Gate, so a fight lasts
      if (S.raidNow && S.boss && S.boss.named && S.boss.day === S.day && !S.boss.teamSet) {
        S.boss.teamSet = 1;
        const g = gateCrew(S).sort((a, b) => (b.level || 0) - (a.level || 0)), more = fighters(S).filter(o => !g.includes(o) && !(S.reserveIds || []).includes(o.id));
        const crew = [...g, ...more].slice(0, 8).map(o => o.id);
        if (crew.length > (S.raidNow.ids || []).length) S.raidNow.ids = crew;
      }
      // the last fight: the plan from dawn, and a Thing worth the name
      if (S.raidNow && S.lastFight && !S.lastSet) {
        S.lastSet = 1;
        const f = (S.raidNow.foes || []).find(x => x.n === THING) || (S.raidNow.foes || []).find(x => x.boss);
        if (f) { const mx = Math.min(120, Math.max(100, Math.round(f.max || f.hp || 0))); f.max = mx; f.hp = S.lastPlan === 1 ? Math.round(mx * .7) : mx; f.boss = 1; f.attacks = Math.max(2, f.attacks || 1); }
        const fs = fighters(S);
        if (S.lastPlan === 2) { S.raidNow.ids = fs.slice(0, 4).map(o => o.id); S.reserve = 1; S.reserveIds = fs.slice(4, 8).map(o => o.id); S.reserveN = 4; }
        else { S.raidNow.ids = fs.slice(0, S.lastPlan === 1 ? 6 : 8).map(o => o.id); S.reserveIds = []; S.reserve = 0; }
        S.raidNow.kind = `${THING} is at the Gate. This is the last fight.`;
      }
      if (S.lastPend && !S.raidNow) lastCard(S);
      else if (S.lastDone && !S.lastOut && S.lastNamed) { // it came in the night, without a fight at dawn
        const out = S.breachDay >= S.day - 1 ? 'in' : 'off'; S.lastOut = out; S.thingPts = OUT[out].pts; S.score = Math.max(0, S.score + OUT[out].pts);
        E.say(S, out === 'in' ? `${THING} got in` : `${THING} is driven off`, `${OUT[out].t}\n\n(${THING}: ${out === 'in' ? 'got in, −500' : 'driven off, +1,000'} points.)`);
      }

      // set pieces once: two coups at most, one baby per mother and two a run
      S.queue.forEach(q => { if (q.k === 'faction' && q.p && !q.p.counted) { q.p.counted = 1; S.facN = (S.facN || 0) + 1; if (S.facN >= 2) S.facDay = 1e9; } });
      S.queue = S.queue.filter(q => {
        if (q.k !== 'expecting' || !q.p || q.p.counted) return true;
        const m = S.people.find(o => o.id === q.p.id); S.pregBy = S.pregBy || {};
        if (!m || S.pregBy[m.id] || (S.pregN || 0) >= 2) { if (m) m.preg = null; return false; }
        q.p.counted = 1; S.pregBy[m.id] = 1; S.pregN = (S.pregN || 0) + 1; return true;
      });

      // repairs in one card
      const rb = S.queue.filter(q => q.k === 'roombroke');
      if (rb.length) {
        const crit = S.rooms.some(x => x.broken && ['gate', 'generator', 'filter', 'grow'].includes(x.type));
        const i = S.queue.findIndex(q => q.k === 'roombroke');
        S.queue = S.queue.filter(q => q.k !== 'roombroke');
        if ((crit || S.day - (S.repAsk ?? -99) >= 4) && !S.queue.some(q => q.k === 'repairall')) { S.repAsk = S.day; S.queue.splice(Math.min(i, S.queue.length), 0, { k: 'repairall', p: {} }); }
        else S.repDue = S.repDue || (S.repAsk + 4);
      }
      if (S.repDue && S.day >= S.repDue) { S.repDue = 0; if (S.rooms.some(x => x.broken) && !S.queue.some(q => q.k === 'repairall')) { S.repAsk = S.day; S.queue.push({ k: 'repairall', p: {} }); } }
      // empty life support
      const n = E.needs(S), low = S.res.water / Math.max(.1, n.water) < 6 || S.res.food / Math.max(.1, n.food) < 6;
      if (low && S.rooms.some(x => LIFE.includes(x.type) && !x.broken && !E.workers(S, x).length) && home(S).length >= 2 && S.day - (S.postAsk ?? -99) >= 12 && E.emptyFill && E.emptyFill(S, true)) { S.postAsk = S.day; S.queue.unshift({ k: 'emptyposts', p: {} }); }
      // the deep shelter, offered from Day 200
      if ((S.deep || 0) < 3 && S.day >= 200 && S.day < 364 && !S.stayed && S.day - (S.deepAsk ?? -99) >= 14 && !E.bossNear(S) && (E.deepCanTry ? E.deepCanTry(S) : canPay(S, DEEP[S.deep || 0].cost)) && !S.queue.some(q => q.k === 'deepdig')) { S.deepAsk = S.day; S.queue.push({ k: 'deepdig', p: {} }); }
      // a last stand instead of a quiet death
      const h = alive(S);
      if (!S.finalAsk && h.length && h.length <= 4 && S.day >= 60 && !S.stayed && (S.res.water < n.water * 1.5 || S.res.food < n.food * 1.5)) { S.finalAsk = 1; S.queue.unshift({ k: 'finalstand', p: {} }); }
    } catch (e) { }
    return r;
  };

  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'lastraid') return Math.random() < .5 ? 0 : c.choices[1][0] !== '~' && Math.random() < .5 ? 1 : 2;
    if (c && c.key === 'repairall') return c.choices[0][0] !== '~' ? 0 : c.choices[1][0] !== '~' ? 1 : 2;
    if (c && c.key === 'emptyposts') return 0;
    if (c && c.key === 'finalstand') return 0;
    if (c && c.key === 'deepdig') return c.choices[0][0] !== '~' && S.res.scrap >= 70 ? 0 : 1;
    return ch0(S, c);
  }; }, 0);
})();

// ---------- The testers' eleventh-round ideas (2026-12-04, DB said "yes", invented for DB's review):
// boss fights that are true and winnable (bars that always move, preps that really do what they say,
// a beatable Iron Column), a last fight with teeth and a choice in the middle of it, honest end-screen
// counts, a Gate streak you can see, a deep shelter that doesn't nag, quieter repairs, and a last scene.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA, Q = E.Q;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const alive = S => E.humans(S).filter(o => o.alive);
  const home = S => E.home(S).filter(o => o.alive && !o.sealed && !o.damned);
  const list = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const NAMES = { 120: 'The Butcher', 220: 'The Iron Column', 320: 'The Tide' };
  const THING = 'The Thing in the Ash';

  // ===== 1. health bars that always move: record the big one's health after every turn of the fight
  const rec = S => { const q = S.quest, f = q && q.fight; if (!f) return; const b = f.foes.find(x => x.boss); if (!b) return; q.bhp = q.bhp || []; q.bhp.push({ i: q.log.length, n: b.n, hp: Math.max(0, b.hp), max: b.max || b.hp }); };
  if (Q && Q.endTurn) { const et = Q.endTurn; Q.endTurn = S => { rec(S); const r = et(S); rec(S); return r; }; }
  if (Q && Q.attack) { const at = Q.attack; Q.attack = (S, ...a) => { const r = at(S, ...a); rec(S); return r; }; }
  E.roundLines = (S, q, boss) => {
    const bh = (q.bhp || []).slice(), down = new Set(), out = [];
    let n = 0, off = 0, heads = 0, cur = null, hp = null, max = null, who = boss;
    const push = () => { if (!cur) return; const ls = cur.lines.slice().sort((a, b) => a.pri - b.pri || a.i - b.i).slice(0, 6).sort((a, b) => a.i - b.i).map(x => x.t), more = cur.lines.length - ls.length; if (more > 0) ls.push(`(${more} more blow${more === 1 ? '' : 's'}.)`); const bar = hp != null && max ? (() => { const k = Math.max(0, Math.min(10, Math.round(10 * hp / max))); return ` [${who || 'It'}: ${'█'.repeat(k)}${'░'.repeat(10 - k)} ${hp}/${max}]`; })() : ''; out.push(`Round ${cur.n}: ${ls.length ? ls.join(' ') : 'The line held.'}${bar}`); };
    (q.log || []).forEach((l, i) => {
      while (bh.length && bh[0].i <= i) { const b = bh.shift(); hp = b.hp; max = b.max; who = b.n; }
      const t = String(l.t || ''), m = /^Round (\d+)$/.exec(t), dn = /^(.+) goes down\.$/.exec(t);
      if (l.k === 'pick') { push(); cur = null; out.push(`The choice: ${t}`); return; }
      if (l.k === 'head') { if (heads++) { if (cur) push(); off = n; cur = null; out.push(`Then: ${t}`); } if (!cur) cur = { n: off + 1, lines: [] }; n = cur.n; return; }
      if (m || l.k === 'round') { push(); n = off + (m ? +m[1] : n + 1); cur = { n, lines: [] }; return; }
      if (!cur) cur = { n: off + 1, lines: [] };
      if (dn) { if (down.has(dn[1])) return; down.add(dn[1]); }
      if (who && t.includes(`${who} falls`)) hp = 0;
      const pri = (who && t.startsWith(`${who} hits`)) || (who && t.includes(`! ${who} hits`)) || /goes down|is back up|drives the needle|treats [A-Z]\w+: \+|bled out|is dead\.|inner door|deep door|falls\.|keeps .+ alive|COSMIC CRIT|still hanging on/i.test(t) ? 0 : (who && t.includes(who)) || (boss && t.includes(boss)) ? 1 : null;
      if (pri != null) cur.lines.push({ t, pri, i: cur.lines.length });
    });
    while (bh.length) { const b = bh.shift(); hp = b.hp; max = b.max; who = b.n; }
    push();
    return out;
  };

  // ===== 2. preps that do what they say, a forecast that splits them, and an Iron Column with bare joints
  const CUT = [.22, .15, .12, 0];   // traps take 22% before the Gate, the volley turns 15% back, steel keeps 12% out
  if (EV.bossintel) {
    const bv = EV.bossintel.view;
    EV.bossintel.view = (S, p) => {
      const v = bv(S, p);
      try {
        if (p.fc && p.fc.n) {
          const [a, b, c, h] = p.fc.n, r = (x, k) => Math.max(1, x - Math.round((x - 1) * CUT[k]));
          v.text = String(v.text).replace(/\n\nTonight's numbers,[\s\S]*$/, '') + `\n\nTonight's numbers, worked out from the ${p.fc.on} on the Gate, the ${p.fc.hum} of you and how full the stores look:\n— Traps: about ${a} come, the pits take about ${a - r(a, 0)}, and ${r(a, 0)} reach the Gate.\n— Guns: about ${b} come, the volley turns about ${b - r(b, 1)} back, and ${r(b, 1)} reach the Gate hurt. ${p.fc.hum >= 8 ? 'Eight of yours meet them' : p.fc.hum === 1 ? 'You meet them alone' : `All ${p.fc.hum} of you meet them`}.\n— Steel: about ${c} come, the plate keeps about ${c - r(c, 2)} out, and the big one hits the Gate at 90%.\n— Hide: four times in ten they pass by. When they don't, all ${h} reach the Gate.`;
        }
        if ((p.key === 220 || p.kind === 'machine') && !/joints are bare/.test(v.text)) v.text += `\n\nThe scouts watched the lead walker for an hour. Its plating turns rounds, but the joints are bare. Hit those and it can be brought down.`;
      } catch (e) { }
      return v;
    };
  }
  const prepIt = S => {
    const b = S.boss, foes = S.raidNow.foes || [], boss = foes.find(f => f.boss), k = b.prep ?? 3;
    b.came = foes.length;
    if (boss && (boss.ar || 0) > 2) { boss.ar = 2; boss.joints = 1; }
    if (boss) { const nm = S.diff === 'nightmare'; boss.dmgB = nm ? 2 : 3; boss.attacks = Math.max(nm ? 2 : 3, boss.attacks || 1); }
    if (CUT[k]) { const cut = Math.round((foes.length - 1) * CUT[k]); const gone = foes.filter(f => !f.boss).sort((a, z) => (a.hp || 0) - (z.hp || 0)).slice(0, cut); S.raidNow.foes = foes.filter(f => !gone.includes(f)); b.cut = gone.length; }
    if (k === 1) S.raidNow.foes.forEach(f => { if (!f.boss) f.hp = Math.max(1, (f.hp || 1) - 2); });
    if (k === 2 && boss) boss.hp = Math.round(boss.hp * .9);
    b.reached = S.raidNow.foes.length;
    const fc = b.fcN; if (fc) b.est = Math.max(1, fc - Math.round((fc - 1) * CUT[k]));
  };
  if (EV.bossintel) { const bp = EV.bossintel.pick; EV.bossintel.pick = (S, p, i) => { bp(S, p, i); if (S.boss && p.fc) S.boss.fcN = p.fc.n[i]; }; }
  if (EV.bossafter) {
    const av = EV.bossafter.view;
    EV.bossafter.view = (S, p) => {
      if (p.reached == null && S.boss) { p.reached = S.boss.reached; p.came2 = S.boss.came; p.cut = S.boss.cut || 0; p.est2 = S.boss.est; p.prep2 = S.boss.prep; }
      const v = av(S, p);
      try {
        if (p.reached != null) {
          v.text = String(v.text).replace(/\n\nThe scouts said about \d+\. \d+ came\./, '');
          const line = `\n\nThe scouts said about ${Math.max(0, (p.est2 ?? 1) - 1)} would reach the Gate behind it. ${p.came2 - 1} came behind it${p.cut ? `, ${p.prep2 === 0 ? 'the pits took' : p.prep2 === 1 ? 'the guns turned back' : 'the plate kept out'} ${p.cut}` : ''}, and ${p.reached - 1} reached the Gate with it.`;
          if (p.prep2 < 3 && p.cut) v.text = v.text.replace(/([Aa]bout) \d+/, `$1 ${p.cut}`);
          v.text = /\n\nHow the night went/.test(v.text) ? v.text.replace(/\n\nHow the night went/, `${line}\n\nHow the night went`) : v.text + line;
        }
      } catch (e) { }
      return v;
    };
  }
  if (EV.bossstand) {
    const sv = EV.bossstand.view;
    EV.bossstand.view = (S, p) => { const v = sv(S, p); v.choices = v.choices.map(c => c.replace(/every one of them (starts at about 60% health|takes about 3 damage, the boss 6)\)/, 'the big one starts at about 75% health, the rest take about 3 damage)')); return v; };
  }

  // ===== 3. the last fight: it hits hard, and halfway through you choose
  if (Q && Q.startRaid) {
    const sr = Q.startRaid;
    Q.startRaid = S => {
      const last = S.raidNow && S.lastFight && S.lastThing;
      const r = sr(S);
      try {
        const q = S.quest;
        if (last && q && q.dyn && !q.lastStaged) {
          q.lastStaged = 1; q.m0 = (S.memorial || []).length;
          const res = (S.reserveIds || []).map(id => S.people.find(o => o.id === id)).filter(o => o && o.alive && !q.team.includes(o.id));
          q.dyn.stages.push({ t: 'choice', last: 1, text: `The brood is dead in the road. Then the ground in front of the Gate opens like a mouth, and ${THING} comes up out of it, steaming in the rain. It is bigger than the Gate, with ${S.lastThing.hp} health.`, opts: [
            { l: res.length ? `Send ${list(res.map(o => o.name))} in from the deep door now` : 'Everyone still standing, together', ok: res.length ? `The deep door opened. ${list(res.map(o => o.name))} came up the stairs at a run.` : 'They closed ranks.', lastK: 'send' },
            { l: 'Pour fuel down the hole and light it (20 fuel; it comes up burning, about 25% less health)', cost: { fuel: 20 }, ok: 'The fuel went down the hole and the hole went up like a chimney. It came out of the fire screaming.', lastK: 'burn' },
            { l: 'Hold the deep door shut. If the line breaks, they are the last ones', ok: 'The deep door stayed shut. Everyone on the Gate knew who was behind it.', lastK: 'hold' }] });
          q.dyn.stages.push({ t: 'fight', text: `${THING} is at the Gate.`, made: [S.lastThing] });
        }
      } catch (e) { }
      return r;
    };
  }
  if (Q && Q.choose) {
    const ch = Q.choose;
    Q.choose = (S, i) => {
      const q = S.quest, st = q && Q.def(q).stages[q.stage], o = st && st.last && st.opts[i];
      const r = ch(S, i);
      try {
        if (o && o.lastK === 'send') { const add = (S.reserveIds || []).map(id => S.people.find(x => x.id === id)).filter(x => x && x.alive && !q.team.includes(x.id)); add.forEach(x => q.team.push(x.id)); S.reserveIds = null; S.reserve = 0; q.reserveIn = 1; }
        if (o && o.lastK === 'burn' && S.lastThing && r !== false) S.lastThing.hp = Math.round(S.lastThing.hp * .75);
        if (o && o.lastK && r !== false) { q.log.push({ t: `${o.ok} ${THING} came up with ${S.lastThing ? `${Math.max(0, S.lastThing.hp)} of ${S.lastThing.max} health` : 'everything it had'}.`, k: 'pick' }); S.lastChoice = o.lastK; }
      } catch (e) { }
      return r;
    };
  }

  if (E.defendRoom) { const dr = E.defendRoom; E.defendRoom = (S, r, foes) => (S.lastThing && foes && foes.includes(S.lastThing) ? foes : dr(S, r, foes)); }
  // the hero of the last fight
  const heroOf = q => {
    const dmg = {}; let kb = null, prev = null;
    (q.log || []).forEach(l => { const t = String(l.t || ''), m = /^(?:COSMIC CRIT! )?(\S+) (?:hits|shoots|stabs|slashes|punches) The Thing in the Ash for (\d+)/.exec(t); if (m) { dmg[m[1]] = (dmg[m[1]] || 0) + +m[2]; prev = m[1]; } if (/The Thing in the Ash falls/.test(t)) kb = prev; });
    const top = Object.entries(dmg).sort((a, b) => b[1] - a[1])[0];
    return { kb, top };
  };

  // ===== 4. the end screen counts the dead properly
  E.causeLine = S => {
    const by = {}; (S.memorial || []).filter(m => !m.dog).forEach(m => { const d = m.day || 0; by[d] = (by[d] || 0) + 1; });
    const days = Object.keys(by); if (!days.length) return '';
    const d = +days.sort((a, b) => by[b] - by[a] || a - b)[0], n = by[d], total = (S.memorial || []).filter(m => !m.dog).length;
    const what = (S.bossNights || {})[d] || (S.worst && S.worst.day === d && S.worst.what) || null;
    return `${alive(S).length ? 'The worst night' : 'What killed you'}: ${what ? `${what}, ` : ''}Day ${d}, ${n} dead${total > n ? ` (${total} names on the Wall in all)` : ''}.`;
  };
  if (EV.bossafter) { const av2 = EV.bossafter.view; EV.bossafter.view = (S, p) => { S.bossNights = S.bossNights || {}; if (NAMES[p.key] && p.fell) { S.bossNights[S.day] = NAMES[p.key]; S.bossNights[S.day - 1] = S.bossNights[S.day - 1] || NAMES[p.key]; } return av2(S, p); }; }
  // a last scene when nobody is left
  if (E.wipeSheet) {
    const ws = E.wipeSheet;
    E.wipeSheet = S => {
      let scene = '';
      try {
        const m = (S.memorial || []).filter(x => !x.dog).slice(-1)[0], dm = S.people.filter(o => o.alive && o.damned).map(o => o.name), dog = E.dogs ? E.dogs(S).find(d => d.alive) : null;
        if (m) scene = `The last of you was ${m.name}, on Day ${m.day || S.day}. ${String(m.why || '').trim()}${dm.length ? `\n\n${list(dm)} still walk${dm.length === 1 ? 's' : ''} the corridors. ${dm.length === 1 ? 'It' : 'They'} still know${dm.length === 1 ? 's' : ''} every name on the Wall.` : ''}${dog ? `\n\n${dog.name} lay down by the hatch and would not move.` : ''}${S.finalStand ? '\n\nThey went out together, through the hatch, the way they wanted to.' : ''}\n\n`;
      } catch (e) { }
      return scene + ws(S);
    };
  }

  // ===== 5. the deep shelter doesn't nag, and each stage gets a night down there
  if (EV.deepdig) {
    const dv = EV.deepdig.view, dp = EV.deepdig.pick;
    EV.deepdig.view = (S, p) => { const v = dv(S, p); if (S.boss && !S.boss.done && S.boss.day - S.day <= 5) v.text += `\n\nThe scouts expect something big at the Gate within days. The scrap may be needed there first.`; else if (E.bossNear && E.bossNear(S)) v.text += `\n\nA boss night is close. The scrap may be needed at the Gate first.`; return v; };
    EV.deepdig.pick = (S, p, i) => {
      const st0 = S.deep || 0; dp(S, p, i);
      if (i !== 0) { S.deepAsk = S.day + 16; return; }   // "Not yet" means a month
      if ((S.deep || 0) > st0) {
        const h = home(S), a = h[Math.floor(Math.random() * h.length)], b = h.find(o => o !== a && o.id !== (a && a.id)), dog = E.dogs ? E.dogs(S).find(d => d.alive && !d.pup) : null;
        const T = [
          `${a ? a.name : 'Somebody'} slept at the bottom of the shaft the first night, on a pile of coats, just to say they had.${dog ? ` ${dog.name} went down the ladder after them and would not come back up.` : ''}`,
          `${a && b ? `${a.name} and ${b.name}` : 'Two of them'} carried a lamp down into the deep room and sat there for an hour without talking. They came back up and said it was the first time they had heard nothing at all.`,
          `Somebody hung ${pick(['a child\'s drawing', 'a calendar from before', 'a string of bottle caps', 'the census book\'s first page'])} on the wall of the deep room, by the steel door. Nobody took it down.`,
        ];
        S.queue.push({ k: 'note', p: { title: `The deep shelter: ${['the shaft', 'the deep room', 'the seals'][st0]}`, text: T[st0] || T[2], art: {} } });
      }
    };
  }
  // repairs: one card, and never for pocket change
  const ed = E.endDay;
  let streak = 1;
  const pf0 = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => pf0(groups, level, Math.max(1, Math.round(budget * streak)), maxN);
  E.endDay = S => {
    // the Gate streak: held raids in a row make the next ones bigger, and you're told
    streak = !S.stayed && (S.holdRun || 0) >= 8 && !(S.boss && !S.boss.done && S.boss.day === S.day + 1) ? 1.0 : 1;
    let r; try { r = ed(S); } finally { streak = 1; }
    try {
      const lc = S.lastHero && S.queue.find(x => x.k === 'note' && x.p && /^The Thing in the Ash (is dead|is driven off|got in)/.test(x.p.title || ''));
      if (lc) { const h = S.lastHero; S.lastHero = null; const add = `${h.kb ? `The killing blow: ${h.kb}.` : ''}${h.top ? ` ${h.kb ? 'The hero of the night' : 'The one who hurt it most'}: ${h.top[0]}, ${h.top[1]} damage to it.` : ''}`.trim(); if (add) lc.p.text = lc.p.text.replace(/\n\nIn the morning/, `\n\n${add}\n\nIn the morning`); if (h.dead && h.dead.length) lc.p.text = lc.p.text.replace(/\n\n(Nobody died\.|The names: [^\n]*)/, `\n\nThe names: ${list(h.dead)}.`); }
      if (S.over) return r;
      if (S.raidNow && (S.holdRun || 0) >= 8 && !S.lastFight && !(S.boss && S.boss.named && S.boss.day === S.day) && !/held .* raids in a row/.test(S.raidNow.kind || '')) S.raidNow.kind = `${S.raidNow.kind} Your Gate has held ${S.holdRun} raids in a row. Word has spread. People on the road talk about the Gate that never falls.`;
      // repairs: hold small bills for a week
      const i = S.queue.findIndex(q => q.k === 'repairall');
      if (i >= 0 && !S.queue[i].p.ok) {
        const br = S.rooms.filter(x => x.broken), tot = br.reduce((a, x) => a + E.repairCost(x), 0), crit = br.some(x => ['gate', 'generator', 'filter', 'grow'].includes(x.type));
        if (!crit && ((tot < 5 && S.day - (S.repBig ?? 0) < 10) || (S.res.scrap || 0) < Math.min(tot, 2))) { S.queue.splice(i, 1); S.repDue = Math.max(S.repDue || 0, S.day + 3); }
        else { S.queue[i].p.ok = 1; S.repBig = S.day; }
      }
      // the boss night: preps do what they say
      if (S.raidNow && S.boss && S.boss.named && S.boss.day === S.day && !S.boss.prepped) { S.boss.prepped = 1; prepIt(S); }
      // the last fight: the Thing waits underground until the brood is dead, and it hits hard
      if (S.raidNow && S.lastFight && !S.lastThing) {
        const f = (S.raidNow.foes || []).find(x => x.n === THING) || (S.raidNow.foes || []).find(x => x.boss);
        if (f) {
          f.pool = Math.max(f.pool || 4, 12); f.s = 'Huge'; f.attacks = Math.max(4, f.attacks || 1); f.boss = 1; f.dmgB = 4; const crew = ((S.raidNow.ids || []).length + (S.reserveIds || []).length), mx = Math.max(Math.round((f.max || f.hp || 120) * 1.5), 40 * crew); f.hp = Math.round(mx * Math.min(1, (f.hp || 1) / (f.max || f.hp || 1))); f.max = mx;
          S.lastThing = f;
          const rest = S.raidNow.foes.filter(x => x !== f).sort((a, z) => (a.hp || 0) - (z.hp || 0)).slice(0, 5);
          S.raidNow.foes = rest.length ? rest : E.pickFoes(['infected'], 6, 6, 4);
          S.raidNow.kind = `Something is coming up out of the ash at the Gate, and its brood is coming first. This is the last fight.`;
        }
      }
    } catch (e) { }
    return r;
  };
  if (Q && Q.finish) {
    const fin = Q.finish;
    Q.finish = S => {
      const q = S.quest; if (q && q.defend) S.holdRun = q.rep && q.rep.failed ? 0 : (S.holdRun || 0) + 1;
      if (q && q.defend && S.lastThing && S.lastFight) {
        S.lastHero = heroOf(q);
        try { // it always takes somebody: whoever it put down worst doesn't get up
          const hi = (q.log || []).findIndex(l => l.k === 'head' && /The Thing in the Ash is at the Gate/.test(l.t || ''));
          if (hi >= 0 && (S.memorial || []).length <= (q.m0 ?? 1e9)) {
            const downed = new Set((q.log || []).slice(hi).map(l => (/^(.+) goes down\.$/.exec(l.t || '') || [])[1]).filter(Boolean));
            const d = q.team.map(id => S.people.find(o => o.id === id)).filter(o => o && o.alive && downed.has(o.name) && !(S.lastHero && S.lastHero.kb === o.name)).sort((a, b) => (a.hp || 0) - (b.hp || 0))[0];
            if (d) E.kill(S, d, ((q.log || []).slice(hi).filter(l => l.t === d.name + ' goes down.').length > 1 || (q.log || []).slice(hi).some(l => String(l.t || '').includes(d.name + ' is back up'))) ? 'Got back up under The Thing in the Ash on the last night, and went down again at the end. This time for good.' : 'Went down under The Thing in the Ash on the last night, and did not get up.');
          }
          S.lastHero.dead = [...new Set((S.memorial || []).slice(q.m0 ?? 1e9).filter(m => !m.dog).map(m => m.name.split(' ')[0]))];
        } catch (e) { }
      }
      return fin(S);
    };
  }

  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'deepdig') return c.choices[0][0] !== '~' && S.res.scrap >= 70 && !(S.boss && !S.boss.done && S.boss.day - S.day <= 5) ? 0 : 1;
    return ch0(S, c);
  }; }, 0);
})();

// ---------- The testers' twelfth-round ideas (2026-12-04, DB said "yes", invented for DB's review):
// a last fight you can read (its result card first, with its dead, killing blow and hero), boss nights that
// start where they say, a Gate streak you see, a score sheet split into quests / cards / story, clean text
// when one person is left, no cards for the dead, and a deep shelter you can pay for a bit at a time.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, D = globalThis.SHELTER_DATA, Q = E.Q;
  const alive = S => E.humans(S).filter(o => o.alive);
  const home = S => E.home(S).filter(o => o.alive && !o.sealed && !o.damned);
  const list = a => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const purge = S => { try { if (E.purgeCards) E.purgeCards(S); } catch (e) { } };

  // ===== 1. the score sheet: where the points came from
  const NOT = ['bossafter', 'q_end', 'lastraid', 'bossstand', 'bossintel', 'skyfall'];
  if (E.decide) { const dc = E.decide; E.decide = (S, i) => { const k = S.queue[0] && S.queue[0].k, s0 = S.score || 0; const r = dc(S, i); try { if (k && !NOT.includes(k) && !S.quest) S.scC = (S.scC || 0) + ((S.score || 0) - s0); } catch (e) { } return r; }; }

  // ===== 2. the big one's health before the first round, so the % on the card is the % in the fight
  if (Q && Q.startRaid) {
    const sr = Q.startRaid;
    Q.startRaid = S => {
      const r = sr(S);
      try { const q = S.quest, st = q && q.dyn && q.dyn.stages && q.dyn.stages[0], b = st && (st.made || []).find(f => f.boss); if (b) { q.bhp = q.bhp || []; q.bhp.unshift({ i: 0, n: b.n, hp: Math.max(0, b.hp), max: b.max || b.hp, pre: 1 }); } } catch (e) { }
      return r;
    };
  }
  if (E.roundLines) {
    const rl = E.roundLines;
    E.roundLines = (S, q, boss) => {
      const out = rl(S, q, boss);
      try { const p = (q.bhp || []).find(x => x.pre); if (p && p.max) { const k = Math.max(0, Math.min(10, Math.round(10 * p.hp / p.max))); out.unshift(`Before the first round: ${p.n} came at the Gate with ${p.hp} of ${p.max} health (${Math.round(100 * p.hp / p.max)}%). [${'█'.repeat(k)}${'░'.repeat(10 - k)}]`); } } catch (e) { }
      return out;
    };
  }

  // ===== 3. quests, the Gate streak, and a last fight whose card comes first
  if (Q && Q.finish) {
    const fin = Q.finish;
    Q.finish = S => {
      const q = S.quest, s0 = S.score || 0, def = q && q.defend, h0 = S.holdRun || 0;
      const r = fin(S);
      try {
        if (q && !def) S.scQ = (S.scQ || 0) + ((S.score || 0) - s0);
        // the streak, told at 8, 16, 24...
        if (def && (S.holdRun || 0) > h0 && S.holdRun % 8 === 0 && !S.stayed) {
          const n = S.holdRun, pts = n * 25; S.score += pts; S.scQ = (S.scQ || 0) + pts;
          E.say(S, `The Gate has held ${n} times in a row`, `${['Somebody started scratching a mark on the Gate post for every night it held. Tonight there are', 'The marks on the Gate post have run out of room on one side. They started on the other. There are', 'The kids count the marks on the Gate post out loud now, every morning. Today it was'][Math.min(2, n / 8 - 1)]} ${n}.\n\nWord gets around on the road. People talk about the Gate that never falls.\n\n(Gate streak: ${n} held in a row, +${pts} points. One fall and the count starts again.)`, {});
        }
        // the last fight: its card right now, before the bodies and the roll call
        if (S.lastPend && E.lastCard) {
          const n0 = S.queue.length; E.lastCard(S);
          const ix = S.queue.findIndex((x, j) => j >= n0 - 1 && x.k === 'note' && x.p && /^The Thing in the Ash /.test(x.p.title || ''));
          if (ix >= 0) {
            const c = S.queue.splice(ix, 1)[0], h = S.lastHero; S.lastHero = null;
            if (h) {
              const add = `${h.kb ? `The killing blow: ${h.kb}.` : ''}${h.top ? ` ${h.kb ? 'The hero of the night' : 'The one who hurt it most'}: ${h.top[0]}, ${h.top[1]} damage to it.` : ''}`.trim();
              if (add) c.p.text = c.p.text.replace(/\n\nIn the morning/, `\n\n${add}\n\nIn the morning`);
              if (h.dead && h.dead.length) c.p.text = c.p.text.replace(/\n\n(Nobody died\.|The names: [^\n]*)/, `\n\nThe names: ${list(h.dead)}.`);
            }
            if (q && q.rep && q.rep.failed) c.p.text = c.p.text.replace(/^/, 'The Gate fell. ');
            S.queue.unshift(c);
          }
        }
      } catch (e) { }
      purge(S);
      return r;
    };
  }

  // ===== 4. clean text when one person is left, and no cards for the dead
  if (EV.salvage) {
    const sv = EV.salvage.view;
    EV.salvage.view = (S, p) => { const v = sv(S, p); if (home(S).length < 2) { v.text = String(v.text).replace(/whoever goes/g, 'whoever is left'); v.choices = v.choices.map(c => c.replace(/[Ss]end two people|two people/g, m => (m[0] === 'S' ? 'Go yourself' : 'the last of you'))); } return v; };
  }
  const say0 = E.say;
  E.say = (S, title, text, art) => { if (alive(S).length <= 2 && /^Accusations$/.test(title || '')) return; return say0(S, title, text, art); };

  // ===== 5. the deep shelter: pay a bit at a time, and know when the next big night is
  const DEEP = E.DEEP, canPay = (S, c) => Object.entries(c).every(([k, v]) => (S.res[k] || 0) >= v);
  const rem = S => { const m = DEEP && DEEP[S.deep || 0]; if (!m) return null; const pd = S.deepPaid || {}, o = {}; Object.entries(m.cost).forEach(([k, v]) => { const x = Math.max(0, v - (pd[k] || 0)); if (x) o[k] = x; }); return o; };
  const has = (S, c) => Object.entries(c).some(([k, v]) => v > 0 && (S.res[k] || 0) >= Math.min(v, 5));
  E.deepCanTry = S => { const c = rem(S); return !!c && (canPay(S, c) || has(S, c)); };
  const nextBoss = S => { const d = Object.values(S.bossDays || {}).filter(x => x > S.day).sort((a, b) => a - b)[0]; return d ? d - S.day : null; };
  if (EV.deepdig && DEEP) {
    const dv = EV.deepdig.view, dp = EV.deepdig.pick;
    EV.deepdig.view = (S, p) => {
      const v = dv(S, p);
      try {
        const m = DEEP[S.deep || 0], c = rem(S), full = canPay(S, c), pd = S.deepPaid || {};
        const fmt = o => Object.entries(o).map(([k, x]) => `${x} ${D.RES_NAME[k].toLowerCase()}`).join(', ');
        if (Object.keys(pd).length) v.text = String(v.text).replace(/Stage \d costs [^.]*\./, `Stage ${(S.deep || 0) + 1} still needs ${fmt(c)} (you have already put in ${fmt(pd)}).`);
        const nb = nextBoss(S); v.text += nb != null ? `\n\nThe scouts expect the next big night in about ${nb} days.` : '';
        const part = {}; Object.entries(c).forEach(([k, x]) => { const y = Math.min(x, Math.floor((S.res[k] || 0) * .5)); if (y > 0) part[k] = y; });
        p.part = part;
        v.choices = [`${full ? '' : '~'}${Object.keys(pd).length ? 'Finish' : 'Dig'} ${m.n}${Object.keys(pd).length ? ` (${fmt(c)})` : ''}`, `${!full && Object.keys(part).length ? '' : '~'}Put in what you can spare (${Object.keys(part).length ? fmt(part) : 'nothing to spare'})`, 'Not yet'];
      } catch (e) { }
      return v;
    };
    EV.deepdig.pick = (S, p, i) => {
      try {
        const m = DEEP[S.deep || 0], c = rem(S);
        if (i === 0 && canPay(S, c)) { const pd = S.deepPaid || {}; Object.entries(pd).forEach(([k, x]) => { S.res[k] += x; }); S.deepPaid = null; return dp(S, p, 0); }
        if (i === 1 && p.part && Object.keys(p.part).length) {
          S.deepPaid = S.deepPaid || {}; Object.entries(p.part).forEach(([k, x]) => { x = Math.min(x, S.res[k] || 0); S.res[k] -= x; S.deepPaid[k] = (S.deepPaid[k] || 0) + x; });
          S.deepAsk = S.day - 4;   // ask again in about ten days
          E.log(S, `The deep shelter: they put what they could spare toward ${m.n}. ${Object.keys(rem(S)).length ? 'Not finished yet.' : 'That covers it.'}`, 'good');
          if (!Object.keys(rem(S)).length) { const pd = S.deepPaid; Object.entries(pd).forEach(([k, x]) => { S.res[k] += x; }); S.deepPaid = null; dp(S, p, 0); }
          return;
        }
        return dp(S, p, i === 2 ? 1 : 1);
      } catch (e) { return dp(S, p, i === 0 ? 0 : 1); }
    };
  }

  // ===== 6. the morning after: clean queue, and a quiet night below
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      purge(S);
      if (S.stayed && !S.belowCozy && S.day >= S.stayed + 4 && !S.over) {
        S.belowCozy = 1; const h = home(S), a = h[Math.floor(Math.random() * h.length)], b = h.find(o => o !== a);
        E.say(S, 'Life below', `Down here the days have no shape, so they made one. Breakfast at the lamp, a story at the second lamp, and ${a && b ? `${a.name} and ${b.name}` : 'somebody'} walking the corridor with the bucket of rainwater at night, whispering the names on every door.${S.deep >= 3 ? ' The deep room is warm from all of them breathing. It almost feels like home.' : ''}`, {});
      }
    } catch (e) { }
    return r;
  };

  setTimeout(() => { const B = globalThis.ShelterBot; if (!B || !B.choose) return; const ch0 = B.choose; B.choose = (S, c) => {
    if (c && c.key === 'deepdig') { if (c.choices[0][0] !== '~' && S.res.scrap >= 60) return 0; if (c.choices[1] && c.choices[1][0] !== '~' && S.res.scrap >= 40) return 1; return 2; }
    return ch0(S, c);
  }; }, 0);
})();

// ---------- The testers' thirteenth-round ideas (2026-12-04, DB said "yes", invented for DB's review):
// boss mornings that start exactly where they promise, a true count in the road, the killing blow on every
// boss card, "Trouble in the night" before the bodies, one of each card a day, tiny repairs done quietly,
// and a deep shelter that can be chipped at until the end.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // ===== 1. the boss morning: the % on the button is the % in the fight, and the road count is the real one
  if (EV.bossstand) {
    const sv = EV.bossstand.view, sp = EV.bossstand.pick;
    EV.bossstand.view = (S, p) => {
      const v = sv(S, p);
      try {
        const b = S.boss || {}, came = b.came, cut = b.cut || 0;
        if (came) v.text = String(v.text).replace(/with \d+ behind it\./, `with ${came - 1} behind it.${cut ? ` ${cut === 1 ? "One of them never reaches" : `${cut} of them never reach`} the Gate: ${b.prep === 0 ? 'the pits are already full' : b.prep === 1 ? 'the guns turned them back last night' : 'the steel keeps them outside'}.` : ''}`);
        v.choices = v.choices.map(c => c.replace(/starts at about 60% health\)/, 'starts the fight at 60% health)').replace(/the big one starts at about 75% health/, 'the big one starts at 75% health'));
        p.labels = v.choices.slice();
      } catch (e) { }
      return v;
    };
    EV.bossstand.pick = (S, p, i) => {
      const r = sp(S, p, i);
      try {
        const l = String((p.labels || [])[i] || ''), b = (S.raidNow && S.raidNow.foes || []).find(f => f.boss);
        const t = /^~?Fall back/.test(l) ? .6 : /^~?One volley/.test(l) ? .75 : null;
        if (b && t) b.hp = Math.min(b.hp, Math.round((b.max || b.hp) * t)), b.hp = Math.max(b.hp, Math.round((b.max || b.hp) * t) - 2);
      } catch (e) { }
      return r;
    };
  }

  // ===== 2. the killing blow on every boss card
  if (EV.bossafter) {
    const av = EV.bossafter.view;
    EV.bossafter.view = (S, p) => {
      const v = av(S, p);
      try {
        const n = E.bossName ? E.bossName(S, p.key) : null;
        if (n && !/The killing blow:/.test(v.text)) {
          const m = new RegExp(`(?:COSMIC CRIT! )?([A-Z][a-z]+) (?:hits|shoots|stabs|slashes|strikes|punches) ${esc(n)} for \\d+\\.(?: \\([^)]*\\))? ${esc(n)} falls`).exec(v.text);
          if (m) v.text = v.text.replace(/(\nThe end:[^\n]*)/, `$1\nThe killing blow: ${m[1]}.`);
        }
      } catch (e) { }
      return v;
    };
  }

  // ===== 3. the morning queue: one of each, trouble before the bodies, tiny repairs done quietly
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      // one "last night" and one mast light
      S.seenT = S.seenT || {};
      S.queue = S.queue.filter(q => {
        const t = q.k === 'lastnight2' ? 'The last night' : q.k === 'note' && q.p && /^(The light on the mast|The last night)$/.test(q.p.title || '') ? q.p.title : null;
        if (!t) return true; if (S.seenT[t]) return false; S.seenT[t] = 1; return true;
      });
      // "Trouble in the night" before the bodies
      const ri = S.queue.findIndex(q => q.k === 'raid'), bi = S.queue.findIndex(q => q.k === 'body');
      if (ri > bi && bi >= 0) { const [x] = S.queue.splice(ri, 1); S.queue.splice(bi, 0, x); }
      // tiny repairs: whoever is on shift fixes them
      const i = S.queue.findIndex(q => q.k === 'repairall');
      if (i >= 0) {
        const br = S.rooms.filter(x => x.broken), tot = br.reduce((a, x) => a + E.repairCost(x), 0);
        if (br.length && tot < 5 && S.res.scrap >= tot + 5) { br.forEach(x => E.repair(S, x)); S.queue.splice(i, 1); E.log(S, `The night shift patched up ${br.length === 1 ? `the ${(globalThis.SHELTER_DATA.ROOMS[br[0].type] || {}).name || br[0].type}` : `${br.length} rooms`} with ${tot} scrap from the bin.`, 'good'); }
      }
    } catch (e) { }
    return r;
  };

  // ===== 4. the deep shelter can be chipped at with whatever is in the stores
  if (E.deepCanTry && E.DEEP) {
    E.deepCanTry = S => { const m = E.DEEP[S.deep || 0]; if (!m) return false; const pd = S.deepPaid || {}; return Object.entries(m.cost).some(([k, v]) => v - (pd[k] || 0) > 0 && (S.res[k] || 0) >= 2); };
  }
})();

// ---------- The testers' fourteenth-round ideas (2026-12-04, DB said "yes", invented for DB's review):
// the boss starts the fight at the health the morning card promised (the Gate's traps work on the rest),
// "Trouble in the night" always before the bodies, no repair card you can't pay for or don't need,
// and the worst night counts the dead, not the ones who left.
(function () {
  const E = globalThis.ShelterEngine;

  // ===== 1. the Gate's own traps and turrets work on the rest; the big one comes in at the promised health
  if (E.defendRoom) {
    const dr = E.defendRoom;
    E.defendRoom = (S, r, foes) => {
      const bs = (foes || []).filter(f => f.boss).map(f => [f, f.hp]);
      const out = dr(S, r, foes);
      try { bs.forEach(([f, hp]) => { f.hp = hp; }); if (Array.isArray(out)) bs.forEach(([f]) => { if (!out.includes(f)) out.unshift(f); }); } catch (e) { }
      return out;
    };
  }

  // ===== 2. the queue reads in order, and holds no repair card that isn't worth it
  const tidy = S => {
    try {
      if (!S || !S.queue) return;
      const ri = S.queue.findIndex(q => q.k === 'raid'), bi = S.queue.findIndex(q => q.k === 'body');
      if (ri > bi && bi >= 0) { const [x] = S.queue.splice(ri, 1); S.queue.splice(bi, 0, x); }
      const i = S.queue.findIndex(q => q.k === 'repairall');
      if (i >= 0) {
        const br = S.rooms.filter(x => x.broken), tot = br.reduce((a, x) => a + E.repairCost(x), 0);
        if (!br.length || (tot < 5 && (S.res.scrap || 0) < tot)) S.queue.splice(i, 1);
      }
    } catch (e) { }
  };
  const ed = E.endDay; E.endDay = S => { const r = ed(S); tidy(S); return r; };
  const dc = E.decide; E.decide = (S, i) => { const r = dc(S, i); tidy(S); return r; };

  // ===== 3. the worst night counts the dead, not the ones who walked away
  const cl = E.causeLine;
  if (cl) E.causeLine = S => {
    const mem = S.memorial; if (!mem) return cl(S);
    const gone = /left for|walked out|sent away|exile|went with|left in the night|thrown out|took the road/i;
    const keep = mem.filter(m => !gone.test(String(m.why || '')));
    S.memorial = keep; try { return cl(S); } finally { S.memorial = mem; }
  };
})();

// ---------- The testers' fifteenth-round ideas (2026-12-04, DB said "yes", invented for DB's review):
// trouble before the bodies every time (checked when the card is shown), boss cards that only name the Gate's dead,
// numbers that match the crew, brakes on a shelter that is down to a handful, and no repair card you can't pay for.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const W = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
  const crewOf = S => E.humans(S).filter(o => o.alive && !o.away).length;

  // ===== 1. the queue, checked every time a card is about to be shown
  const memo = q => q.k === 'note' && q.p && /, \d+ days?$/.test(q.p.title || '');
  const order = S => {
    try {
      if (!S || !S.queue || !S.queue.length) return;
      const ri = S.queue.findIndex(q => q.k === 'raid');
      const bi = S.queue.findIndex(q => q.k === 'body' || memo(q));
      if (ri > bi && bi >= 0) { const [x] = S.queue.splice(ri, 1); S.queue.splice(bi, 0, x); }
      const i = S.queue.findIndex(q => q.k === 'repairall');
      if (i >= 0) {
        const br = S.rooms.filter(x => x.broken), costs = br.map(x => E.repairCost(x)), tot = costs.reduce((a, v) => a + v, 0);
        if (!br.length || (S.res.scrap || 0) < Math.min(...costs) || (tot < 5 && (S.res.scrap || 0) < tot)) S.queue.splice(i, 1);
      }
    } catch (e) { }
  };
  const real = (S, t) => {
    const n = Math.max(1, Math.min(8, crewOf(S)));
    return String(t).replace(/eight people, forty rounds/g, `${W[n]} ${n === 1 ? 'person' : 'people'}, ${n * 5} rounds`)
      .replace(/Forty rounds went out/g, `${n * 5 >= 40 ? 'Forty' : n * 5} rounds went out`)
      .replace(/Eight rifles on the Gate/g, `${W[n][0].toUpperCase() + W[n].slice(1)} rifle${n === 1 ? '' : 's'} on the Gate`);
  };
  const cur = E.current;
  E.current = S => { order(S); const v = cur(S); try { if (v && v.text) v.text = real(S, v.text); } catch (e) { } return v; };

  // ===== 2. the boss card names only the ones who fell at the Gate
  if (EV.bossafter) {
    const av = EV.bossafter.view;
    EV.bossafter.view = (S, p) => {
      try {
        if (p.dead && p.dead.length) p.dead = p.dead.filter(n => { const m = (S.memorial || []).filter(x => String(x.name || '').split(' ')[0] === n).pop(); return !m || !/did not come back|on a run|on the road|out there|scaveng|left for|walked out|took the road/i.test(m.why || ''); });
      } catch (e) { }
      return av(S, p);
    };
  }

  // ===== 3. a shelter down to a handful: smaller nights, and somebody says the Gate is thin
  let S1 = null;
  const pf = E.pickFoes;
  if (pf) E.pickFoes = (g, lv, budget, maxN) => {
    try { const n = S1 && !/hard|nightmare/.test(S1.diff) ? crewOf(S1) : 99; if (n < 6) budget = Math.max(1, Math.round(budget * Math.max(.6, n / 6))); } catch (e) { }
    return pf(g, lv, budget, maxN);
  };
  const ed = E.endDay;
  E.endDay = S => {
    S1 = S;
    const r = ed(S);
    try {
      const n = crewOf(S);
      // the big one comes for what you hold, but a handful of people can't be a siege's whole meal
      const b = S.raidNow && (S.raidNow.foes || []).find(f => f.boss);
      if (b && !S.raidNow.crewK && n < 8 && !/hard|nightmare/.test(S.diff)) { const k = Math.max(.55, n / 8); S.raidNow.crewK = k; b.max = Math.max(20, Math.round((b.max || b.hp) * k)); b.hp = Math.min(b.hp, b.max); }
      // the thin Gate, said out loud
      const g = S.rooms.find(x => x.type === 'gate'), on = g ? E.workers(S, g).length : 0;
      if (g && n >= 3 && on <= 1 && S.day >= 20 && S.day - (S.thinTold ?? -99) >= 12) {
        S.thinTold = S.day;
        S.queue.push({ k: 'note', p: { title: 'The Gate is thin', text: `${on ? 'One person is' : 'Nobody is'} on the Gate tonight, with ${n} of you behind it. The nights it fell, it was this thin.\n\nTwo on the Gate turn most nights from a fight in the bunks into a fight at the door.` } });
      }
    } catch (e) { }
    order(S);
    return r;
  };

  // ===== 4. the worst night says "dead", the same word as the Wall
  const cl = E.causeLine;
  if (cl) E.causeLine = S => { const t = cl(S); return t ? String(t).replace(/names on the Wall in all/, 'dead in all') : t; };
})();

// ---------- round 47b: the health promised on the morning card is the health in the first round, whatever else happened
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, Q = E.Q;
  if (EV.bossstand && Q && Q.startRaid) {
    const sp = EV.bossstand.pick;
    EV.bossstand.pick = (S, p, i) => { const r = sp(S, p, i); try { const b = (S.raidNow && S.raidNow.foes || []).find(f => f.boss); if (b) S.bossWant = { n: b.n, hp: b.hp, max: b.max || b.hp, day: S.day }; } catch (e) { } return r; };
    const sr = Q.startRaid;
    Q.startRaid = S => {
      const w = S.bossWant; S.bossWant = null;
      const r = sr(S);
      try {
        const q = S.quest, f = q && q.fight && q.fight.foes.find(x => x.boss);
        const made = q && q.dyn && q.dyn.stages && q.dyn.stages[0] && (q.dyn.stages[0].made || []).find(x => x.boss);
        if (w && w.day >= S.day - 1) [f, made].forEach(b => { if (b && b.n === w.n) { b.hp = w.hp; b.max = w.max; } });
        if (w && q && q.bhp) q.bhp.forEach(h => { if (h.pre && h.n === w.n) { h.hp = w.hp; h.max = w.max; } });
      } catch (e) { }
      return r;
    };
  }
})();

// ---------- The testers' sixteenth-round ideas (2026-12-05, DB said "yes", invented for DB's review):
// a boss night nobody fought is a boss night lost, the Gate warns before it is too thin, one small raid
// can't empty a shelter, digger warnings get louder, and the end sheet drops rows that say nothing.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const alive = S => E.humans(S).filter(o => o.alive);

  // ===== 1. hiding from a boss is not holding the Gate
  if (EV.bossafter) {
    const lost = (S, p) => {
      if (p.fell || p.checked2) return; p.checked2 = 1;
      const brk = S.breachDay === S.day || S.breachDay === S.day - 1;
      const raidIn = (S.queue || []).some(q => q.k === 'raid' && q.p && q.p.breached);
      const fought = (S.bossFightLog || []).length > 0 && S.bossFightDay >= S.day - 1;
      if ((brk || raidIn) && !fought) p.fell = true;
    };
    const av = EV.bossafter.view, ap = EV.bossafter.pick;
    EV.bossafter.view = (S, p) => { try { lost(S, p); } catch (e) { } return av(S, p); };
    EV.bossafter.pick = (S, p, i) => { try { lost(S, p); } catch (e) { } return ap(S, p, i); };
  }
  // remember the day a boss fight was really fought on the Gate
  if (E.Q && E.Q.finish) {
    const fin = E.Q.finish;
    E.Q.finish = S => { try { const q = S.quest; if (q && q.fight && (q.fight.foes || []).some(f => f.boss)) S.bossFightDay = S.day; } catch (e) { } return fin(S); };
  }

  // ===== 2. one small raid can't empty the shelter: once it has killed its share, the next rooms bar their doors
  const fi = E.fight;
  E.fight = (S, party, foes, o = {}) => {
    if (!o.inside) return fi(S, party, foes, o);
    if (S._ikDay !== S.day) { S._ikDay = S.day; S._ik = 0; S._icap = Math.max(2, Math.ceil((foes || []).length * .75)); }
    const team = (party || []).filter(p => p.alive && p.hp > 0);
    if (S._ik >= S._icap && team.length) {
      return { where: o.where || 'the shelter', foes: foes.map(x => ({ n: x.n, t: x.c && x.c.t, art: x.art, sprite: x.sprite, g: x.g, hp: x.hp, max: x.max || x.hp })), lines: [{ t: `${team.map(p => p.name).join(' and ')} barred the door and kept quiet until it moved on.`, k: '' }], won: false, fled: true, dead: [], party: team.map(p => ({ id: p.id, n: p.name, hp: p.hp, max: E.maxHp(p) })) };
    }
    const f = fi(S, party, foes, o);
    try { S._ik += (f.dead || []).length; } catch (e) { }
    return f;
  };

  // ===== 3. the Gate warns early: fewer than about one in seven on it, or fewer than two
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      const n = alive(S).filter(o => !o.away).length, g = S.rooms.find(x => x.type === 'gate'), on = g ? E.workers(S, g).length : 0;
      const want = Math.max(2, Math.ceil(n * .15));
      if (g && n >= 3 && on < want && S.day >= 20 && S.day - (S.thinTold ?? -99) >= 12) {
        S.thinTold = S.day;
        S.queue.push({ k: 'note', p: { title: 'The Gate is thin', text: `${on === 0 ? 'Nobody is' : on === 1 ? 'One person is' : `${on} people are`} on the Gate tonight, with ${n} of you behind it. A shelter this size wants at least ${want} there.\n\nThe nights it fell, it was this thin. Whatever gets past it goes room to room.` } });
      }
    } catch (e) { }
    return r;
  };

  // ===== 4. diggers: the second warning is louder than the first
  if (EV.threat) {
    const tv = EV.threat.view, tp = EV.threat.pick;
    EV.threat.view = (S, p) => {
      const v = tv(S, p);
      try { if (S.threat && S.threat.under && (S.digIgnored || 0) >= 1 && !/LAST TIME/.test(v.text)) v.text += `\n\nLAST TIME you doubled the watch and they came up through the floor anyway. ${S.digIgnored === 1 ? 'Somebody' : 'Everybody'} is saying it now: pour the concrete.`; } catch (e) { }
      return v;
    };
    EV.threat.pick = (S, p, i) => {
      try { const v = tv(S, p), c = String((v.choices || [])[i] || ''); if (S.threat && S.threat.under) { if (/concrete/i.test(c)) S.digIgnored = 0; else S.digIgnored = (S.digIgnored || 0) + 1; } } catch (e) { }
      return tp(S, p, i);
    };
  }

  // ===== 5. "The worst night" after "Trouble in the night"
  const cur = E.current;
  E.current = S => {
    try {
      const ri = S.queue.findIndex(q => q.k === 'raid'), wi = S.queue.findIndex(q => q.k === 'note' && q.p && q.p.title === 'The worst night');
      if (ri > wi && wi >= 0) { const [x] = S.queue.splice(ri, 1); S.queue.splice(wi, 0, x); }
    } catch (e) { }
    return cur(S);
  };
})();

// ---------- round 48b: a card that tidied itself away can't be answered
(function () {
  const E = globalThis.ShelterEngine;
  const dc = E.decide;
  E.decide = (S, i) => { if (!S.queue || !S.queue.length) return; return dc(S, i); };
})();

// ---------- The testers' seventeenth-round ideas (2026-12-05, DB said "yes", invented for DB's review):
// "The worst night" after the fight that caused it and only with that night's dead, a Thing fight that says
// how strong it came up and how the saved fell later, a thin-Gate card with a button, one death per raider.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, Q = E.Q;
  const list = a => a.length <= 1 ? (a[0] || '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;

  // ===== 1. the cards in order, and the worst night only names the ones who died in it
  const cur = E.current;
  E.current = S => {
    try {
      const ri = S.queue.findIndex(q => q.k === 'raid'), wi = S.queue.findIndex(q => q.k === 'lastnight');
      if (ri > wi && wi >= 0) { const [x] = S.queue.splice(ri, 1); S.queue.splice(wi, 0, x); }
    } catch (e) { }
    const v = cur(S);
    try {
      if (v && v.text) {
        // the saved who fell later
        const m = /The names: ([^\n]+)\./.exec(v.text);
        if (m) m[1].split(/, | and /).forEach(n => { v.text = v.text.split(`keeps ${n} alive.`).join(`keeps ${n} alive, for a while.`); });
      }
    } catch (e) { }
    return v;
  };
  if (EV.lastnight) {
    const lv = EV.lastnight.view;
    EV.lastnight.view = (S, p) => {
      try {
        if (!p.cleaned) {
          p.cleaned = 1;
          p.names = (p.names || []).filter(n => {
            const o = S.people.find(x => x.name === n); if (o && o.alive) return false;
            const mm = (S.memorial || []).filter(x => String(x.name || '').split(' ')[0] === n).pop();
            return !mm || !/did not come back|on a run|on the road|out there|scaveng|left for|walked out|took the road|mercy/i.test(mm.why || '');
          });
        }
      } catch (e) { }
      if ((p.names || []).length < 2) return { title: 'A hard night', text: `${list(p.names || []) || 'Nobody'} did not see the morning. The rest of them sat together until it was light.`, art: {}, choices: ['Understood'] };
      return lv(S, p);
    };
  }

  // ===== 2. the Thing: "before the first round" when it comes up
  if (Q && Q.choose) {
    const qc = Q.choose;
    Q.choose = (S, i) => {
      const had = S.lastChoice;
      const r = qc(S, i);
      try {
        const q = S.quest, T = S.lastThing;
        if (q && T && S.lastChoice && !had) { q.bhp = q.bhp || []; if (!q.bhp.some(x => x.pre)) q.bhp.unshift({ i: q.log.length, n: T.n, hp: Math.max(0, T.hp), max: T.max || T.hp, pre: 1 }); }
      } catch (e) { }
      return r;
    };
  }

  // ===== 3. "The Gate is thin" comes with a button
  const want = S => { const n = E.humans(S).filter(o => o.alive && !o.away).length; return Math.max(2, Math.ceil(n * .15)); };
  EV.gatethin2 = {
    view: (S, p) => {
      const g = S.rooms.find(x => x.type === 'gate'), ws = g ? E.workers(S, g) : [], n = E.humans(S).filter(o => o.alive && !o.away).length, w = Math.min(want(S), g ? E.capOf(g) : 2);
      const cand = E.home(S).filter(o => !o.sealed && !o.away && !o.runner && o.room !== (g && g.id)).sort((a, b) => (b.skills.ranged + b.skills.melee) - (a.skills.ranged + a.skills.melee)).slice(0, Math.max(0, w - ws.length));
      p.ids = cand.map(o => o.id);
      const on = ws.length;
      return { title: 'The Gate is thin', text: `${on === 0 ? 'Nobody is' : on === 1 ? 'One person is' : `${on} people are`} on the Gate tonight, with ${n} of you behind it. A shelter this size wants at least ${w} there.\n\nThe nights it fell, it was this thin. Whatever gets past it goes room to room.`, art: {}, choices: cand.length ? [`Put ${list(cand.map(o => o.name))} on the Gate`, 'Leave it'] : ['Understood'] };
    },
    pick: (S, p, i) => { if (i !== 0 || !p.ids || !p.ids.length) return; const g = S.rooms.find(x => x.type === 'gate'); let n = 0; p.ids.forEach(id => { const o = S.people.find(x => x.id === id); if (o && g && E.assign(S, o, g)) n++; }); if (n) E.log(S, 'More people on the Gate tonight.', ''); },
  };
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try { S.queue.forEach(q => { if (q.k === 'note' && q.p && q.p.title === 'The Gate is thin') { q.k = 'gatethin2'; q.p = {}; } }); } catch (e) { }
    return r;
  };

  // ===== 4. one raider, at most one death in the rooms
  const fi = E.fight;
  E.fight = (S, party, foes, o = {}) => {
    if (o.inside && S._ikDay !== S.day) { S._ikDay = S.day; S._ik = 0; S._icap = Math.max(1, Math.ceil((foes || []).length * .75)); }
    return fi(S, party, foes, o);
  };

  // ===== 5. a "Boris is gone" line once
  const lg = E.log;
  E.log = (S, t, k) => { try { if (/ is gone\b/.test(t) && (S.log || []).slice(-6).some(x => (x.t || x) === t)) return; } catch (e) { } return lg(S, t, k); };
})();

// ---------- round 49b: the last fight reads in two stages, with the Thing's health where it comes up
(function () {
  const E = globalThis.ShelterEngine;
  if (!E.roundLines) return;
  const rl = E.roundLines;
  E.roundLines = (S, q, boss) => {
    const out = rl(S, q, boss);
    try {
      const bi = out.findIndex(l => /^Before the first round: The Thing in the Ash/.test(l)), ti = out.findIndex(l => /^Then: The Thing in the Ash is at the Gate/.test(l));
      if (bi >= 0 && ti > bi) {
        const [b] = out.splice(bi, 1);
        for (let i = 0; i < ti - 1; i++) if (/^Round \d+:/.test(out[i])) out[i] = out[i].replace(/^Round (\d+):/, 'The brood, round $1:');
        const t2 = out.findIndex(l => /^Then: The Thing in the Ash is at the Gate/.test(l));
        out.splice(t2 + 1, 0, b.replace('Before the first round: The Thing in the Ash came at the Gate with', 'Before its first round: it had'));
      }
    } catch (e) { }
    return out;
  };
})();

// ---------- The testers' eighteenth-round ideas and the first art and map critics (2026-12-05, DB said "yes"):
// the Thing is always fought at the Gate, a raid that has killed its share leaves the rest for dead but breathing,
// everyone alive at the end is worth points, and a bad Gate night gets its "worst night" card.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, Q = E.Q;
  const list = a => a.length <= 1 ? (a[0] || '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
  const able = S => E.home(S).filter(o => o.alive && !o.sealed && !o.away && !o.damned && (o.hp || 0) > 0);

  // ===== 1. the last night: whoever can stand goes up to the Gate
  const ed = E.endDay;
  E.endDay = S => {
    try {
      if (S.lastRaid && !S.lastNamed && (S.lastRaid === S.day + 1 || S.lastRaid === S.day)) {
        const g = S.rooms.find(x => x.type === 'gate');
        if (g && E.workers(S, g).length < Math.min(2, E.capOf(g))) {
          const up = able(S).filter(o => o.room !== g.id).sort((a, b) => (b.skills.ranged + b.skills.melee) - (a.skills.ranged + a.skills.melee));
          const moved = []; for (const o of up) { if (E.workers(S, g).length >= E.capOf(g)) break; if (E.assign(S, o, g)) moved.push(o.name); }
          if (moved.length) E.log(S, `On the last night, ${list(moved)} went up to the Gate. Nobody had to tell them.`, '');
        }
      }
    } catch (e) { }
    return ed(S);
  };
  // its options count the people you really have
  const cur = E.current;
  E.current = S => {
    const v = cur(S);
    try {
      if (v && Array.isArray(v.choices)) {
        const n = able(S).length;
        v.choices = v.choices.map(c => String(c).replace('the eight best fighters stand together', n >= 8 ? 'the eight best fighters stand together' : n <= 1 ? 'whoever is left stands alone' : `all ${n} of you stand together`));
      }
    } catch (e) { }
    return v;
  };

  // ===== 2. inside the shelter: past its share, the hurt are left for dead but still breathing
  const fi = E.fight;
  E.fight = (S, party, foes, o = {}) => {
    if (!o.inside) return fi(S, party, foes, o);
    if (S._ikDay2 !== S.day) { S._ikDay2 = S.day; S._ik2 = 0; S._icap2 = Math.max(1, Math.ceil((foes || []).length * .75)); }
    const m0 = (S.memorial || []).length;
    const f = fi(S, party, foes, o);
    try {
      const dead = (f.dead || []).slice(), keep = Math.max(0, S._icap2 - S._ik2), back = dead.slice(keep);
      S._ik2 += Math.min(dead.length, keep);
      back.forEach(n => {
        const p = S.people.find(x => x.name === n && !x.alive && x.diedDay === S.day); if (!p) return;
        p.alive = true; p.hp = 1; delete p.diedDay; delete p.why;
        const mi = S.memorial.map(m => m.name).lastIndexOf(`${p.name} ${p.last}`); if (mi >= m0) S.memorial.splice(mi, 1);
        S.queue.forEach(q => { if (q.k === 'body' && q.p && q.p.ids) q.p.ids = q.p.ids.filter(id => id !== p.id); });
        S.queue = S.queue.filter(q => q.k !== 'body' || (q.p && q.p.ids && q.p.ids.length));
        if (Array.isArray(S.log)) S.log = S.log.filter(l => !String(l.t || l).startsWith(`${p.name} is gone.`));
        f.dead = f.dead.filter(x => x !== n);
        f.lines.push({ t: `${p.name} was left for dead, and was still breathing in the morning. The rest barred the door and kept quiet.`, k: 'good' });
      });
    } catch (e) { }
    return f;
  };

  // ===== 3. a Gate that fell and took three or more gets its worst-night card
  if (Q && Q.finish) {
    const fin = Q.finish;
    Q.finish = S => {
      const q = S.quest, raid = q && q.defend, boss = raid && q.fight && (q.fight.foes || []).some(f => f.boss), m0 = (S.memorial || []).length;
      const r = fin(S);
      try {
        if (raid && !boss) {
          const dead = (S.memorial || []).slice(m0).filter(m => !m.dog).map(m => m.name.split(' ')[0]);
          if (dead.length >= 3 && !S.queue.some(x => x.k === 'lastnight')) {
            const ri = S.queue.findIndex(x => x.k === 'raid');
            S.queue.splice(ri >= 0 ? ri + 1 : 0, 0, { k: 'lastnight', p: { names: dead, cleaned: 1 } });
          }
        }
      } catch (e) { }
      return r;
    };
  }

  // ===== 4. everyone still breathing at the end counts
  const fn = E.finish;
  E.finish = (S, k) => {
    try { if (k !== 'atone' && !S.aliveBonus) { const n = E.humans(S).filter(o => o.alive).length; if (n) { S.aliveBonus = n * 400; S.score += S.aliveBonus; } } } catch (e) { }
    return fn(S, k);
  };
})();

// ---------- The testers' nineteenth-round ideas and the critics' second look (2026-12-05, DB said "yes"):
// erasing everyone scores near a wipe, a Gate that falls and kills gets its worst-night card, every room fight
// leaves somebody breathing, two people starving get an ending instead of a month of silence, cleaner text.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, Q = E.Q;

  // ===== 1. The Correction: everyone you saved, gone; it scores like it
  const fn = E.finish;
  E.finish = (S, k) => {
    try { if (k === 'atone' && !S.erasedPen) { const n = E.humans(S).filter(o => o.alive).length; S.erasedPen = n * 250; S.score = Math.max(0, S.score - S.erasedPen); } } catch (e) { }
    return fn(S, k);
  };

  // ===== 2. the worst night counts the Gate's dead too
  if (Q && Q.startRaid && Q.finish) {
    const sr = Q.startRaid; Q.startRaid = S => { S._raidM0 = (S.memorial || []).length; try { const g = S.rooms.find(x => x.type === 'gate'); S._raidGate = g ? E.workers(S, g).map(o => `${o.name} ${o.last}`) : []; } catch (e) { S._raidGate = []; } return sr(S); };
    const fin = Q.finish;
    Q.finish = S => {
      const q = S.quest, raid = q && q.defend, boss = raid && q.fight && (q.fight.foes || []).some(f => f.boss), m0 = S._raidM0 ?? (S.memorial || []).length;
      const r = fin(S);
      try {
        if (raid && !boss) {
          const fresh = (S.memorial || []).slice(m0).filter(m => !m.dog && m.day >= S.day - 1);
          const dead = [...new Set(fresh.map(m => m.name.split(' ')[0]))];
          if (dead.length >= 3 && !S.queue.some(x => x.k === 'lastnight')) {
            const ri = S.queue.findIndex(x => x.k === 'raid');
            S.queue.splice(ri >= 0 ? ri + 1 : 0, 0, { k: 'lastnight', p: { names: dead, cleaned: 1 } });
          }
          // the trouble card says where they fell
          const rc = S.queue.find(x => x.k === 'raid' && x.p && !x.p.split);
          const atGate = fresh.filter(m => (S._raidGate || []).includes(m.name) || /Gate|holding/i.test(m.why || '')).length;
          if (rc && atGate) { rc.p.split = 1; rc.p.gateDead = atGate; }
        }
      } catch (e) { }
      S._raidM0 = null; S._raidGate = null;
      return r;
    };
  }
  if (EV.raid) {
    const rv = EV.raid.view;
    EV.raid.view = (S, p) => { const v = rv(S, p); try { if (p.gateDead) v.text = String(v.text).replace(/(\d+) came\./, `$1 came. ${p.gateDead} of yours fell on the Gate.`); } catch (e) { } return v; };
  }

  // ===== 3. a room fight never ends with nobody breathing
  const fi = E.fight;
  E.fight = (S, party, foes, o = {}) => {
    const team0 = (party || []).filter(p => p.alive && p.hp > 0);
    const f = fi(S, party, foes, o);
    try {
      if (o.inside && team0.length >= 2 && team0.every(p => !p.alive) && (f.dead || []).length) {
        const n = f.dead[f.dead.length - 1], p = team0.find(x => x.name === n);
        if (p && p.diedDay === S.day) {
          p.alive = true; p.hp = 1; delete p.diedDay; delete p.why;
          const mi = S.memorial.map(m => m.name).lastIndexOf(`${p.name} ${p.last}`); if (mi >= 0 && S.memorial[mi].day === S.day) S.memorial.splice(mi, 1);
          S.queue.forEach(q => { if (q.k === 'body' && q.p && q.p.ids) q.p.ids = q.p.ids.filter(id => id !== p.id); });
          S.queue = S.queue.filter(q => q.k !== 'body' || (q.p && q.p.ids && q.p.ids.length));
          f.dead = f.dead.filter(x => x !== n); f.hurt = (f.hurt || []).concat(n);
          f.lines.push({ t: `${p.name} was left for dead under the others, and was still breathing in the morning.`, k: 'good' });
        }
      }
    } catch (e) { }
    return f;
  };

  // ===== 4. two people and an empty storeroom: an ending, not a month of silence
  EV.lastchoice = {
    view: S => { const a = E.humans(S).filter(o => o.alive); return { title: 'The last of the stores', text: `${a.map(o => o.name).join(' and ')} ${a.length > 1 ? 'have' : 'has'} eaten the last of it. The shelter hums around ${a.length > 1 ? 'them' : 'them'}, too big now, every bunk empty.\n\nThere is still a choice left, and it is theirs.`, art: {}, choices: ['Hold on. Someone might still come', 'Climb out together and walk toward the coast'] }; },
    pick: (S, p, i) => { if (i !== 1) { S.lastChoiceAsk = S.day + 10; return; } E.humans(S).filter(o => o.alive).forEach(o => E.kill(S, o, 'Climbed out with the last of them and walked toward the coast. The rain took the footprints.')); },
  };
  const ed = E.endDay;
  E.endDay = S => {
    const r = ed(S);
    try {
      const a = E.humans(S).filter(o => o.alive);
      S.starveN = (S.res.food || 0) < 1 ? (S.starveN || 0) + 1 : 0;
      if (!S.over && a.length && a.length <= 2 && S.starveN >= 3 && S.day >= (S.lastChoiceAsk || 0) && !S.queue.some(q => q.k === 'lastchoice')) { S.lastChoiceAsk = S.day + 10; S.queue.push({ k: 'lastchoice', p: {} }); }
    } catch (e) { }
    return r;
  };

  // ===== 5. "the Rain Filter and the Rain Filter"
  const cur = E.current;
  E.current = S => {
    const v = cur(S);
    try { if (v && v.text) v.text = String(v.text).replace(/the ([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*) and the \1\b(?! (?:is|was|has|keeps|needs|will|are)\b)/g, 'both $1s').replace(/the ([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*), the \1\b/g, 'the $1s'); } catch (e) { }
    return v;
  };
})();

// ---------- The testers' twentieth-round ideas and the critics' third look (2026-12-06, DB said "do it"):
// nobody fights after they have already left, every card about a night names the same dead, long survivor lists
// are cut short, and the small text that contradicted the night.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, Q = E.Q;
  const list = a => a.length <= 1 ? (a[0] || '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
  const RUN0 = /did not come back|on a run|on the road|out there|scaveng|Left behind at|left for|walked out|took the road|mercy/i;
  const RUN = { test: why => { if (RUN0.test(why)) return true; const m = /(?:Bled out|Lost|Killed) at (?:the )?([^.,]+)/i.exec(why); if (!m) return false; const D = globalThis.SHELTER_DATA, rooms = Object.values((D && D.ROOMS) || {}).map(d => String(d.name).toLowerCase()); const at = m[1].toLowerCase().trim(); return !/gate|hatch|watch|entry/.test(at) && !rooms.some(r => at.startsWith(r) || r.startsWith(at)); } };

  // ===== 1. once you have left, no raid follows you; the tally counts whoever really left
  const settle = S => {
    try {
      if (!S.over) return;
      const n = E.humans(S).filter(o => o.alive).length;
      if (S.leaveN && n !== S.leaveN) { S.score += 19 * 2 * (n - S.leaveN); S.leaveBonus += 19 * 2 * (n - S.leaveN); S.leaveN = n; }
      if (S.aliveBonus && S.aliveBonus !== n * 400) { S.score += n * 400 - S.aliveBonus; S.aliveBonus = n * 400; }
    } catch (e) { }
  };
  E.settleEnd = settle;
  if (Q && Q.startRaid && Q.finish) {
    const sr = Q.startRaid;
    Q.startRaid = S => {
      if (S.over) { S.raidNow = null; return; }
      S._n52 = (S.memorial || []).length;
      try { const g = S.rooms.find(x => x.type === 'gate'); S._g52 = g ? E.workers(S, g).map(o => `${o.name} ${o.last}`) : []; } catch (e) { S._g52 = []; }
      return sr(S);
    };
    // ===== 2. one list of the night's dead, used by every card about that night
    const fin = Q.finish;
    Q.finish = S => {
      const q = S.quest, raid = q && q.defend, boss = raid && q.fight && (q.fight.foes || []).some(f => f.boss), m0 = S._n52 ?? (S.memorial || []).length;
      const r = fin(S);
      try {
        if (raid && !boss) {
          const fresh = (S.memorial || []).slice(m0).filter(m => !m.dog && !RUN.test(m.why || ''));
          const night = [...new Set(fresh.map(m => m.name.split(' ')[0]))], gateN = fresh.filter(m => (S._g52 || []).includes(m.name)).length;
          const rc = [...S.queue].reverse().find(x => x.k === 'raid');
          if (rc && rc.p) { rc.p.night = night; rc.p.gateN = gateN; delete rc.p.gateDead; }
          const ln = S.queue.find(x => x.k === 'lastnight');
          if (ln) { if (night.length >= 2) { ln.p.names = night; ln.p.cleaned = 1; } }
          else if (night.length >= 3) { const ri = S.queue.indexOf(rc); S.queue.splice(ri >= 0 ? ri + 1 : 0, 0, { k: 'lastnight', p: { names: night, cleaned: 1 } }); }
        }
      } catch (e) { }
      S._n52 = null; S._g52 = null; settle(S);
      return r;
    };
  }
  const ed = E.endDay; E.endDay = S => { const r = ed(S); settle(S); return r; };
  const fn = E.finish; E.finish = (S, k) => { const r = fn(S, k); S.raidNow = null; return r; };

  if (EV.raid) {
    const rv = EV.raid.view;
    EV.raid.view = (S, p) => {
      const v = rv(S, p);
      try {
        if (p.night) {
          const said = p.night.length ? `${p.gateN ? `${p.gateN} of yours fell on the Gate. ` : ''}${list(p.night)} did not live to see the morning.` : 'Nobody died.';
          v.text = String(v.text).replace(/\d+ of yours fell on the Gate\. /g, '').replace(/(?:[A-Z][^.\n]*? did not live to see the morning\.|Nobody died\.)/, said);
        }
        // diggers come from underneath: the Gate has nothing to show for it
        if (/underneath|dug in|tunnel/i.test(v.text)) v.text = v.text.replace('The Gate is dented in three new places. Somebody painted a tally mark by each one.', 'There is a new hole in the floor of the lowest room. Somebody has already started filling it with rubble.');
      } catch (e) { }
      return v;
    };
  }

  // ===== 3. a long list of the living reads as a count, not a wall of "and"
  if (EV.lastnight) {
    const lv = EV.lastnight.view;
    EV.lastnight.view = (S, p) => {
      const v = lv(S, p);
      try {
        v.text = String(v.text).replace(/((?:[A-Z][\w'-]* and )+[A-Z][\w'-]*) (are|is) all that is left\./, (m, names) => {
          const a = names.split(' and ');
          return a.length > 8 ? `${a.slice(0, 5).join(', ')} and ${a.length - 5} others are still here.` : `${list(a)} ${a.length > 1 ? 'are' : 'is'} all that is left.`;
        });
      } catch (e) { }
      return v;
    };
  }

  // ===== 4. small text that contradicted the week
  const cur = E.current;
  E.current = S => {
    const v = cur(S);
    try {
      if (v && v.text && /Nobody died\. Write it down\./.test(v.text) && (S.memorial || []).some(m => m.day >= S.day - 7)) v.text = v.text.replace('Seven days of chores and watches. Nobody died. Write it down.', 'Seven days of chores and watches. Somebody wrote it down anyway.');
      if (v && Array.isArray(v.choices) && v.choices[0] === 'Let all 2 in') v.choices = ['Let both in', ...v.choices.slice(1).map(c => String(c).replace(/^Take two, turn the rest away$/, '~Take two, turn the rest away'))];
    } catch (e) { }
    return v;
  };
})();

// ---------- The testers' twenty-first-round ideas (2026-12-10, DB: "yes do it, back up to 8.5 and 9"):
// cards that remember what you decided, every death that night gets its "is gone" line.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, Q = E.Q;

  // ===== 1. you shut her down: she has nothing left to offer you
  if (EV.q_end) {
    const qv = EV.q_end.view;
    EV.q_end.view = S => {
      const v = qv(S);
      try {
        if (S.qoff && Array.isArray(S.qend) && Array.isArray(v.choices)) {
          const keep = S.qend.map((k, i) => (k === 'sim' || k === 'fold') ? -1 : i).filter(i => i >= 0);
          if (keep.length && keep.length < S.qend.length) { v.choices = keep.map(i => v.choices[i]); S.qend = keep.map(i => S.qend[i]); }
        }
      } catch (e) { }
      return v;
    };
  }

  // ===== 2. the hatch stays shut when the law says so, on every card that would open it
  const LET = /^(Let (them|him|her|both|all|the \w+) |Take (them|him|her) |Take them both|Take two|Take one|Check (his|her|their) teeth, then let)/i;
  const cur = E.current;
  E.current = S => {
    const c = cur(S);
    try {
      if (c && Array.isArray(c.choices) && E.lawOn && E.lawOn(S, 'sealed') && c.key !== 'law' && !/law/i.test(c.title || '')) {
        let ch = c.choices.map(t => { t = String(t); return t[0] !== '~' && LET.test(t) ? `~${t} (the law says the hatch stays shut)` : t; });
        if (ch.every(t => t[0] === '~')) ch[ch.length - 1] = ch[ch.length - 1].replace(/^~/, '').replace(' (the law says the hatch stays shut)', ' (break the law)');
        c.choices = ch;
      }
    } catch (e) { }
    return c;
  };

  // ===== 3. every death that night is said out loud, not just the ones in a fight
  if (Q && Q.finish) {
    const fin = Q.finish;
    Q.finish = S => {
      const m0 = (S.memorial || []).length, raid = S.quest && S.quest.defend;
      const r = fin(S);
      try {
        if (raid && Array.isArray(S.log)) {
          (S.memorial || []).slice(m0).filter(m => !m.dog).forEach(m => {
            const first = m.name.split(' ')[0];
            if (!S.log.some(l => String(l.t || l).startsWith(`${first} is gone.`))) E.log(S, `${first} is gone. ${m.why || ''}`.trim(), 'bad');
          });
        }
      } catch (e) { }
      return r;
    };
  }
})();

// ---------- The testers' twenty-second-round ideas (2026-12-11, DB: "build it"):
// the hatch law only locks real let-in choices, Q.U.E.S.T. stays quiet once she is gone, a night's dead are
// counted once, "the worst night" means the worst so far, fewer repeated asks, and a dog that dies the night it came.
(function () {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  const list = a => a.length <= 1 ? (a[0] || '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
  const LOCK = ' (the law says the hatch stays shut)';
  const REAL = /^(A good person turns up|Cut the prisoner loose|Take only the one|Take the boy|Take the girl|Take the one with|Accept her terms|Accept his terms|Let (him|her|them|both|all \d+|the \w+) in\b|Let both in|Take (him|her|them) in\b|Take them both$|Take two, turn the rest away|Check (his|her|their) teeth, then let|Bring them home$|Open the hatch$|Tell them to come$)/i;

  const cur = E.current;
  E.current = S => {
    const c = cur(S);
    try {
      if (c && Array.isArray(c.choices)) {
        const sealed = E.lawOn && E.lawOn(S, 'sealed');
        // ===== 1. undo last round's over-wide lock, then lock only what really opens the hatch
        let ch = c.choices.map(t => { t = String(t); if (t.includes(LOCK) || / \(break the law\)$/.test(t)) { const raw = t.replace(/^~/, '').replace(LOCK, '').replace(' (break the law)', ''); return sealed && REAL.test(raw) ? `~${raw}${LOCK}` : raw; } return sealed && t[0] !== '~' && REAL.test(t) ? `~${t}${LOCK}` : t; });
        if (ch.every(t => t[0] === '~')) ch[ch.length - 1] = ch[ch.length - 1].replace(/^~/, '').replace(LOCK, ' (break the law)');
        c.choices = ch;
      }
      // ===== 2. once she is gone, nobody hears from her
      if (c && S.qoff && c.text) c.text = String(c.text).replace(' For once, Q.U.E.S.T. did not say anything.', ' There was nothing on it but rain.');
      // ===== 5. a dog that did not live through its first night
      if (c && /^A dog: /.test(c.title || '')) { const n = c.title.slice(7), d = (S.dogs || []).find(x => x.name === n); if (d && !d.alive) c.text = `${n}, a ${d.breed}, came home with you. It found the warmest spot by the stove, and did not get long in it.`; }
      // count the asks
      const k = S.queue[0] && S.queue[0].k;
      if (k && k !== S._askSeen) { S._askSeen = k; if (k === 'buildq') S.bqN = (S.bqN || 0) + 1; if (k === 'hidestores') S.hideN = (S.hideN || 0) + 1; }
      if (!S.queue.length) S._askSeen = null;
    } catch (e) { }
    return c;
  };
  // Q.U.E.S.T. talk in overheard lines stops when she does
  if (Array.isArray(E.DIALOGUE)) E.DIALOGUE.forEach(d => { const w0 = d.when; if (d.k === 'quest' || (d.lines || []).some(([, t]) => /Q\.U\.E\.S\.T\.|on the radio/.test(t))) d.when = (S, a, b) => !S.qoff && (w0 ? w0(S, a, b) : true); });

  // ===== 3. a night's dead, counted after every one of them is in; the worst night is the worst so far
  if (EV.lastnight) {
    const lv = EV.lastnight.view;
    EV.lastnight.view = (S, p) => {
      try {
        if (!p.day) p.day = S.day;
        const D = globalThis.SHELTER_DATA, rooms = Object.values((D && D.ROOMS) || {}).map(d => String(d.name).toLowerCase());
        const away = m => /did not come back|on a run|on the road|out there|scaveng|Left behind at|left for|walked out|took the road|mercy|turned|Quarantine/i.test(m.why || '') || (() => { const x = /(?:Bled out|Lost|Killed) at (?:the )?([^.,]+)/i.exec(m.why || ''); if (!x) return false; const at = x[1].toLowerCase().trim(); return !/gate|hatch|watch|entry/.test(at) && !rooms.some(r => at.startsWith(r) || r.startsWith(at)); })();
        const that = (S.memorial || []).filter(m => !m.dog && (m.day === p.day || m.day === p.day - 1) && !away(m)).map(m => m.name.split(' ')[0]);
        if (p.names && p.names.length) { const all = [...new Set([...p.names, ...that.filter(n => that.length <= p.names.length + 3)])]; p.names = all; }
        if (!p.ranked) { p.ranked = 1; p.worst = (p.names || []).length > (S.worstN || 0); if (p.worst) S.worstN = (p.names || []).length; }
      } catch (e) { }
      const v = lv(S, p);
      try { if (!p.worst && v.title === 'The worst night') v.title = 'A bad night'; } catch (e) { }
      return v;
    };
  }

  // ===== 4. the same ask reads differently each time it comes back
  const VAR = {
    hidestores: [['The smell carries', null], ['They can smell it again', 'The storeroom is full again, and the wind is carrying it up the road. The last time it brought trouble to the hatch. Somebody is already looking at the shovel.'], ['Too much in one place', 'Heat is up again. The stores are a beacon. Burying a third of it worked before; nobody likes how much it costs to dig it back up.'], ['The storeroom again', 'Somebody says it out loud this time: if we can smell it from the ladder, so can they. Bury some of it, or keep it close and keep the Gate full.']],
    buildq: [['One cell is not enough', null], ['Not enough cells', 'More people, same number of cells. The next time two of them start counting at once, one of them waits in the Bunks.'], ['The cells are full', 'There are more of you than the cells were built for. Everyone knows what happens to the one who turns in a room full of sleepers.']],
  };
  const cur2 = E.current;
  E.current = S => {
    const c = cur2(S);
    try {
      const k = S.queue[0] && S.queue[0].k, V = VAR[k];
      if (c && V) { const n = k === 'hidestores' ? (S.hideN || 1) : (S.bqN || 1), [t, x] = V[(n - 1) % V.length]; c.title = t; if (x) c.text = x + String(c.text).replace(/^[^\n]*/, ''); }
    } catch (e) { }
    return c;
  };
})();

// ===== round 55: the dead stop acting, boss names are the Gate's, no runs after the last night, cleaner text
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, Q = E && E.Q;
  if (!E || !EV) return;

  // ===== 1. once someone is dead, the night's status lines about them go away
  const ACT = n => new RegExp('^' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' (has reached 32 DMD|is at 32 again|snapped into|broke down|is exhausted|is too tired)');
  const scrub = (S, m0) => {
    try {
      const gone = (S.memorial || []).slice(m0).filter(m => !m.dog).map(m => String(m.name).split(' ')[0]);
      if (!gone.length || !Array.isArray(S.log)) return;
      const rx = gone.map(ACT);
      S.log = S.log.filter(l => !rx.some(r => r.test(String(l && l.t || ''))));
    } catch (e) { }
  };
  const ed0 = E.endDay;
  E.endDay = S => { const m0 = (S.memorial || []).length, r = ed0(S); scrub(S, m0); return r; };
  if (Q && Q.finish) { const f0 = Q.finish; Q.finish = S => { const m0 = (S.memorial || []).length, r = f0(S); scrub(S, m0); return r; }; }

  // ===== 2. the boss card names only the people the Gate took
  const RUN0 = /did not come back|on a run|on the road|out there|scaveng|Left behind at|left for|walked out|took the road|mercy/i;
  const runDeath = why => {
    why = String(why || ''); if (RUN0.test(why)) return true;
    const m = /(?:Bled out|Lost|Killed) at (?:the )?([^.,]+)/i.exec(why); if (!m) return false;
    const D = globalThis.SHELTER_DATA, rooms = Object.values((D && D.ROOMS) || {}).map(d => String(d.name).toLowerCase()), at = m[1].toLowerCase().trim();
    return !/gate|hatch|watch|entry/.test(at) && !rooms.some(r => at.startsWith(r) || r.startsWith(at));
  };
  if (EV.bossafter) {
    const bv = EV.bossafter.view;
    EV.bossafter.view = (S, p) => {
      try {
        if (p && Array.isArray(p.dead) && p.dead.length && !p.gateOnly) {
          const recent = (S.memorial || []).filter(m => !m.dog && m.day >= S.day - 3);
          p.dead = p.dead.filter(n => { const m = recent.filter(x => String(x.name).split(' ')[0] === String(n).split(' ')[0]).pop(); return !(m && runDeath(m.why)); });
          p.gateOnly = 1;
        }
      } catch (e) { }
      return bv(S, p);
    };
  }

  // ===== 3. nobody goes out after the last night, or once you have gone below
  if (Q && Q.start) {
    const st0 = Q.start;
    Q.start = (S, key, ids) => {
      if (S.lastNight != null || S.stayed) { if (!S.noRunTold || S.noRunTold !== S.day) { S.noRunTold = S.day; E.log(S, S.stayed ? 'Nobody goes up any more. The hatch stays shut.' : 'Nobody is going out tonight. Not now.', 'bad'); } return false; }
      return st0(S, key, ids);
    };
  }

  // ===== 4. text guards on cards
  const cur0 = E.current;
  E.current = S => {
    const c = cur0(S);
    try {
      if (!c) return c;
      if (c.title === 'One cell is not enough' && E.cells && E.cells(S) >= 2) c.title = 'Not enough cells';
      if (typeof c.text === 'string' && /\d+ years old, from /.test(c.text)) {
        // the same sentence never twice in one life story
        const seen = new Set();
        c.text = c.text.replace(/(^|\s)(Was an? [^.]+\.)/g, (all, sp, s) => { if (seen.has(s)) return ''; seen.add(s); return all; });
        // a child did not hold an adult job
        const age = +(/(\d+) years old, from /.exec(c.text) || [])[1];
        if (age && age < 16) c.text = c.text.replace(/(^|\s)(Worked [^.]+\.|Was an? (?!sixth|seventh|eighth|fifth|fourth|third|kid|child|student|middle|high|girl|boy|scout|paper)[^.]+\.)/gi, (all, sp, s) => /grader|school|scout|student/i.test(s) ? all : '');
        c.text = c.text.replace(/ {2,}/g, ' ');
      }
    } catch (e) { }
    return c;
  };
})();

// ===== round 56: death settles everything, hard end-of-year rules, the sealed hatch stays quiet
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS, Q = E && E.Q;
  if (!E || !EV) return;
  const esc = n => String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const KEEP = /body|passing|loss|memorial|note|raid|kept|gone|succession|appoint|grave|funeral|lastnight|bossafter|strike|q_|crime|wake/;
  const deadFirst = S => (S.memorial || []).filter(m => !m.dog && m.day >= (S.day || 0) - 2).map(m => String(m.name).split(' ')[0]);
  // the dead get no status lines, whenever they were written
  const scrub = S => {
    try {
      const gone = deadFirst(S); if (!gone.length || !Array.isArray(S.log)) return;
      const alive = new Set(S.people.filter(p => p.alive).map(p => p.name.split(' ')[0]));
      const rx = gone.filter(n => !alive.has(n)).map(n => new RegExp('^' + esc(n) + ' (has reached 32 DMD|is at 32 again|snapped into|broke down|is exhausted|is too tired)'));
      if (rx.length) S.log = S.log.filter(l => !rx.some(r => r.test(String(l && l.t || ''))));
    } catch (e) { }
  };
  const cur0 = E.current;
  E.current = S => {
    try {
      scrub(S);
      // cards about a living person's condition go away when that person is dead
      for (let g = 0; g < 8 && S.queue && S.queue.length > 1; g++) {
        const q = S.queue[0], id = q && q.p && (q.p.id ?? q.p.pid);
        if (q && id != null && !KEEP.test(q.k) && S.people.some(o => o.id === id && !o.alive) && !S.people.some(o => o.id === id && o.alive)) S.queue.shift(); else break;
      }
    } catch (e) { }
    const c = cur0(S);
    try {
      if (c && typeof c.text === 'string') {
        if (/You made it\. 0 of you/.test(c.text)) c.text = 'The radio talked to an empty shelter for a while. "Hello? Is anybody there? You did so well." Nobody answered.';
        c.text = c.text.replace(/in about 999 days/g, 'any day now');
        if (/The watch handled it\./.test(c.text) && /did not live to see the morning/.test(c.text)) c.text = c.text.replace('The watch handled it.', 'The watch drove them off, but not for free.');
      }
      if (c && S.qoff && c.title === 'A voice on the radio' && !/Q\.U\.E\.S\.T|her voice|calm and kind/.test(c.text || '')) c.title = 'Someone on the Radio Room set';
    } catch (e) { }
    return c;
  };
  // no new runs on the last day, after the last night, or below
  if (E.startRun) { const sr0 = E.startRun; E.startRun = (S, ...a) => ((S.lastNight != null || S.stayed || S.day >= 364) ? false : sr0(S, ...a)); }
  // while sealed: one line instead of the same rescue card over and over
  const ed0 = E.endDay;
  E.endDay = S => {
    const r = ed0(S);
    try {
      scrub(S);
      if (E.lawOn && E.lawOn(S, 'sealed') && S.queue) {
        const n = S.queue.filter(q => q.k === 'found_survivors').length;
        if (n && S.fsSealTold) { S.queue = S.queue.filter(q => q.k !== 'found_survivors'); E.log(S, 'The team walked past someone on the road who waved at them. The law says the hatch stays shut.', 'bad'); }
        if (n) S.fsSealTold = 1;
      }
    } catch (e) { }
    return r;
  };
  if (Q && Q.finish) { const f0 = Q.finish; Q.finish = S => { const r = f0(S); scrub(S); return r; }; }
})();

// ===== round 57: deaths settle the same night, the rescue card rests, the last week stays quiet
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  if (!E || !EV) return;
  const esc = n => String(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const DEATH = /is gone|did not|died|Lost|Killed|bled|Bled|buried|body|grave|wall|for good|never/;
  const scrub = S => {
    try {
      if (!Array.isArray(S.log)) return;
      const alive = new Set(S.people.filter(p => p.alive).map(p => p.name.split(' ')[0]));
      const gone = (S.memorial || []).filter(m => !m.dog && m.day >= (S.day || 0) - 1).map(m => String(m.name).split(' ')[0]).filter(n => !alive.has(n));
      if (!gone.length) return;
      const rx = gone.map(n => new RegExp('^' + esc(n) + '(:| )'));
      S.log = S.log.filter(l => { const t = String(l && l.t || ''); return !rx.some(r => r.test(t)) || DEATH.test(t); });
    } catch (e) { }
  };
  const ed0 = E.endDay;
  E.endDay = S => {
    const r = ed0(S);
    try {
      scrub(S);
      // the rescue card rests for two weeks after it shows
      if (S.queue && S.lastFS != null && S.day - S.lastFS < 14 && S.queue.some(q => q.k === 'found_survivors')) {
        S.queue = S.queue.filter(q => q.k !== 'found_survivors');
        if (!(E.lawOn && E.lawOn(S, 'sealed'))) E.log(S, 'The team passed a few people on the road. Nobody asked to come along.', '');
      }
    } catch (e) { }
    return r;
  };
  const cur0 = E.current;
  E.current = S => {
    try {
      scrub(S);
      // nobody falls ill on the last day
      if (S.day >= 365 && S.queue && S.queue.length > 1 && S.queue[0] && S.queue[0].k === 'sick') S.queue.shift();
    } catch (e) { }
    const c = cur0(S);
    try {
      if (c && S.queue[0] && S.queue[0].k === 'found_survivors' && S.lastFS !== S.day) S.lastFS = S.day;
      if (c && typeof c.text === 'string' && (S.stayed || S.qoff)) c.text = c.text.replace('For once, Q.U.E.S.T. did not say anything.', 'There was nothing on it but rain.');
    } catch (e) { }
    return c;
  };
  // the last runs go out two days before the end, so nobody is still out on the last night
  if (E.startRun) { const sr0 = E.startRun; E.startRun = (S, ...a) => (S.day >= 362 ? false : sr0(S, ...a)); }
})();

// ===== round 58: the seal is a real choice you can undo, and it tells you what it costs
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS;
  if (!E || !EV) return;
  const sealed = S => !!(E.lawOn && E.lawOn(S, 'sealed'));
  const out = (S, n) => { S.sealOut = (S.sealOut || 0) + n; S.sealOutM = (S.sealOutM || 0) + n; };
  const ed0 = E.endDay;
  E.endDay = S => {
    const r = ed0(S);
    try {
      if (S.queue) {
        // nobody gets interviewed at a sealed hatch
        if (sealed(S) && S.queue.some(q => q.k === 'gatecomer')) { const n = S.queue.filter(q => q.k === 'gatecomer').length; S.queue = S.queue.filter(q => q.k !== 'gatecomer'); out(S, n); E.log(S, 'Someone knocked on the hatch in the night. Nobody opened it. The law says it stays shut.', 'bad'); }
        // the last week: no new law votes, no life-support nagging on the final days
        if (S.day >= 358) S.queue = S.queue.filter(q => q.k !== 'lawprompt');
        if (S.day >= 364) S.queue = S.queue.filter(q => q.k !== 'emptyposts');
      }
      if (sealed(S) && S.day % 30 === 0 && S.sealOutM) { E.log(S, `The seal kept out ${S.sealOutM} ${S.sealOutM === 1 ? 'person' : 'people'} this month. ${S.sealOut} since it went up.`, 'bad'); S.sealOutM = 0; }
    } catch (e) { }
    return r;
  };
  // count everyone a locked choice turned away
  if (E.decide) {
    const dc = E.decide;
    E.decide = (S, i) => {
      try { const c = E.current(S); if (c && Array.isArray(c.choices) && sealed(S) && c.choices.some(t => /the law says the hatch stays shut/.test(String(t))) && !/the law says/.test(String(c.choices[i] || ''))) out(S, 1); } catch (e) { }
      return dc(S, i);
    };
  }
  // "The shelter is failing" can lift the seal
  if (EV.failing) {
    const fv = EV.failing.view, fp = EV.failing.pick;
    EV.failing.view = (S, p) => {
      const v = fv(S, p);
      try {
        if (sealed(S) && Array.isArray(v.choices) && !v.choices.some(t => /Lift the seal/.test(t))) {
          v.choices.splice(v.choices.length - 1, 0, 'Lift the seal: open the hatch to newcomers again');
          if (S.sealOut) v.text = String(v.text) + `\n\nThe seal has kept out ${S.sealOut} ${S.sealOut === 1 ? 'person' : 'people'} so far.`;
        }
      } catch (e) { }
      return v;
    };
    EV.failing.pick = (S, p, i, ...a) => {
      try {
        if (sealed(S)) {
          const n = 4; // the original four choices, with ours slotted in before the last
          if (i === n - 1) { S.laws = (S.laws || []).filter(k => k !== 'sealed'); S.sealLifted = S.day; E.log(S, 'They cut the weld on the hatch. Whoever knocks next gets asked in.', 'good'); return; }
          if (i === n) i = n - 1;
        }
      } catch (e) { }
      return fp(S, p, i, ...a);
    };
  }
  const cur0 = E.current;
  E.current = S => {
    const c = cur0(S);
    try {
      if (c && typeof c.text === 'string') {
        if (sealed(S)) c.text = c.text.replace(/The laws died with (\w+)\./, 'Every law died with $1 except one. The hatch stays sealed.');
        if ((S.res && S.res.food < 1) && /rat nest in the grain sacks/i.test(c.text)) c.text = c.text.replace(/A rat nest in the grain sacks\.[^.]*\./, 'Rats got into the empty grain sacks. There was nothing left in them to ruin.');
      }
    } catch (e) { }
    return c;
  };
})();

// ===== round 58b: a card that cannot be shown is skipped instead of crashing the day
(() => {
  const E = globalThis.ShelterEngine; if (!E || !E.current) return;
  const cur0 = E.current;
  E.current = S => { let c = cur0(S); for (let g = 0; !c && S.queue && S.queue.length && g < 40; g++) { S.queue.shift(); c = cur0(S); } return c; };
})();

// ===== round 59: fun pass from the harsh critics
// 1. cards with nothing to choose become one line in the log  2. the weekly perk card is a real pick for one person
// 3. raids: each kind has a weak spot, the doubled watch tires, the payment always works but costs more each time
// 4. the Toll Gang shows its next price, and refusing brings them tonight  5. a warning after five days with no rounds
// 6. a goal for the year, picked on day 150  7. the last week has a card every few days, and the ending names them
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS; if (!E || !EV) return;
  const home = S => E.home(S), pick = a => a[Math.floor(Math.random() * a.length)];
  const first = t => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const m = s.match(/^.{20,170}?[.!?](\s|$)/); return m ? m[0].trim() : s.slice(0, 170); };
  let S1 = null;

  // ---------- 1. quiet cards
  const QUIET_NOTE = /^(The payment|The porthole closes|Silence|It passed|Paid|New face|Someone from the road|.+ leads)$/;
  const quiet = (S, c) => {
    if (!c || !c.choices || c.choices.length !== 1) return false;
    if (!/^(Understood|Good|OK)$/.test(String(c.choices[0]))) return false;
    if (c.key === 'note') return QUIET_NOTE.test(String(c.title || ''));
    if (c.key === 'weekly') return !/hard week|graves|grave/i.test(String(c.title || ''));
    if (c.key === 'lessons') return true;
    return false;
  };
  const sweep = S => {
    if (!S || !S.queue || !S.queue.length) return;
    for (let g = 0; g < 4; g++) {
      const items = S.queue; S.queue = []; const keep = []; let n = 0;
      for (const q of items) {
        let c = null;
        if (q && ['note', 'weekly', 'lessons'].includes(q.k) && EV[q.k]) { try { c = { key: q.k, ...EV[q.k].view(S, q.p, E) }; } catch (e) { c = null; } }
        if (c && quiet(S, c)) {
          try { E.log(S, c.key === 'lessons' ? `What they learned: ${String(c.text || '').replace(/\n/g, ' ')}` : `${c.title}: ${first(c.text)}`, ''); if (EV[q.k].pick) EV[q.k].pick(S, q.p, 0, E); } catch (e) { }
          n++;
        } else keep.push(q);
      }
      S.queue = keep.concat(S.queue);
      if (!n) break;
    }
  };
  E.qsweep1 = sweep;
  const dc = E.decide; E.decide = (S, i) => { const r = dc(S, i); try { sweep(S); } catch (e) { } return r; };

  // ---------- 2. perks: one person picks one of two; everyone else learns their own and it goes in the log
  if (EV.lessons) {
    const lv = EV.lessons.view, lp = EV.lessons.pick;
    const who = (S, id) => S.people.find(o => o.id === id);
    EV.lessons.view = (S, p, E2) => {
      const v = lv(S, p, E2);
      try {
        if (p.star == null) {
          let best = -1, bl = -1;
          p.picks.forEach((r, i) => { const x = who(S, r.id); if (x && x.alive && r.opts && r.opts.length >= 2 && x.level > bl) { bl = x.level; best = i; } });
          p.star = best;
        }
        if (S.day < 10) p.star = -1;
        if (p.star < 0) { v.text = p.picks.map(r => { const x = who(S, r.id); return `${x ? x.name : 'Someone'}: ${r.k}.`; }).join(' '); v.choices = ['Good']; return v; }
        const r = p.picks[p.star], x = who(S, r.id); let o = r.opts.slice(0, 2);
        const rest = p.picks.filter((_, i) => i !== p.star).map(q => { const y = who(S, q.id); return `${y ? y.name : 'Someone'} learned ${q.k}.`; });
        v.title = `${x.name} has a choice to make`;
        v.text = `${x.name} (Level ${x.level}) can learn one of two things this week. Only one.${rest.length ? `\n\nAlso this week: ${rest.join(' ')}` : ''}`;
        const D = globalThis.SHELTER_DATA, cl = D && D.CLASSES && D.CLASSES[x.cls], pref = x.cls === 'survivor' && D.SKILLS ? Object.values(D.SKILLS).flat().sort((a, b) => E.pool(x, b) - E.pool(x, a)).slice(0, 4) : (cl && cl.pref) || [], job = E.classNameOf ? E.classNameOf(x) : '';
        const fit = k => { const d = String(E.perkDesc(k) || '').toLowerCase(); return pref.slice(0, 4).some(sk => d.includes(sk)); };
        if (!p.oSel) { const fi = r.opts.findIndex(fit); p.oSel = fi >= 0 ? [r.opts[fi], r.opts.find((k, j) => j !== fi)].filter(Boolean) : o; }
        o = p.oSel;
        v.text = v.text.replace(`${x.name} (Level ${x.level})`, `${x.name} (${job}, Level ${x.level})`);
        v.choices = o.map(k => `${k}: ${String(E.perkDesc(k) || '').replace(/\.$/, '')}${fit(k) ? ` (fits a ${job})` : ''}`);
      } catch (e) { }
      return v;
    };
    EV.lessons.pick = (S, p, i, E2) => {
      if (p.star == null || p.star < 0) return lp(S, p, 0, E2);
      p.picks.forEach((r, j) => { const x = who(S, r.id); if (!x || !x.alive) return; const k = j === p.star ? ((p.oSel || r.opts)[i] || r.opts[0]) : r.k; if (k && !x.perks.includes(k)) x.perks.push(k); });
    };
  }

  // ---------- 3. raids (round 60: the weak spot changes raid to raid, and you only learn it if someone reads them)
  if (EV.threat) {
    const tv = EV.threat.view, tp = EV.threat.pick;
    const kind = S => { const t = S.threat; return !t ? '' : t.groups.includes('human') ? 'human' : t.groups.includes('machine') ? 'machine' : 'infected'; };
    const recent = S => (S.dblDays || []).filter(d => S.day - d <= 14).length;
    const fee = (S, base) => Math.min(35, base + 6 * (S.payN || 0));
    const DEF = { human: 'pay', machine: 'dark', infected: 'barr' };
    const WT = { pay: 'they want paying more than they want a fight. Leave something on the hatch.', dark: 'they hunt by sound and heat. Go dark and they walk past.', barr: 'they come straight at the door. A barricade breaks them.' };
    const isW = (w, t) => (w === 'pay' && /Leave a payment/.test(t)) || (w === 'dark' && /^Lights out/.test(t)) || (w === 'barr' && /^Barricade the Gate/.test(t));
    EV.threat.view = (S, p) => {
      const v = tv(S, p);
      try {
        const k = kind(S); if (!k) return v;
        if (p.base0 == null && p.fee != null) p.base0 = p.fee;
        if (p.base0 != null) p.fee = fee(S, p.base0);
        if (p.weak == null) {
          const opts = k === 'human' ? ['pay', 'barr', 'dark'] : ['dark', 'barr'];
          p.weak = Math.random() < .6 ? DEF[k] : pick(opts.filter(x => x !== DEF[k]));
          const rd = home(S).filter(o => !o.damned).sort((a, b) => Math.max(E.pool(b, 'analysis'), E.pool(b, 'insight')) - Math.max(E.pool(a, 'analysis'), E.pool(a, 'insight')))[0];
          const pl = rd ? Math.max(E.pool(rd, 'analysis'), E.pool(rd, 'insight')) : 0;
          const c = Math.min(.8, .3 + .05 * pl), r = Math.random(); p.read = rd && r < c + .15 ? rd.name : ''; p.sure = r < c * .6; p.guess = r < c ? p.weak : pick((k === 'human' ? ['pay', 'barr', 'dark'] : ['dark', 'barr']).filter(x => x !== p.weak));
        }
        const n = recent(S);
        v.choices = v.choices.map(t => {
          let u = t;
          if (/^Double the watch/.test(t) && n) u = `Double the watch again (they are tired: ${n + 1} times in two weeks, so it helps less)`;
          if (/Leave a payment on the hatch/.test(t)) u = `${S.res.food < p.fee || S.res.rounds < 10 ? '~' : ''}Leave a payment on the hatch (${p.fee} food, 10 rounds${p.fee < 35 ? '. The price goes up every time' : ''})`;
          if (p.read && isW(p.guess || p.weak, u)) u = `${u} (${p.read} thinks this is it)`;
          return u;
        });
        v.text = String(v.text).replace(/\n\nWeak spot:[^\n]*/, '');
        v.text += p.read ? `\n\nWeak spot: ${p.read} watched them all day. ${p.sure ? `${p.read} is sure:` : `${p.read} thinks so, but isn't sure:`} ${WT[p.guess || p.weak]}` : '\n\nNobody can read them tonight. Some things walk past a dark shelter, some break on a barricade, and some only want paying. Guess, or double the watch.';
        p.labels = v.choices.slice();
      } catch (e) { }
      return v;
    };
    EV.threat.pick = (S, p, i) => {
      const t = String((p.labels || [])[i] || ''), k = kind(S);
      try {
        if (k && p.weak && (/Leave a payment|^Lights out|^Barricade the Gate/.test(t)) && !isW(p.weak, t)) S.wrongDay = S.day;
        if (k && /^Double the watch/.test(t)) { S.dblTired = recent(S); S.dblDays = (S.dblDays || []).filter(d => S.day - d <= 14).concat([S.day]); }
        if (k && /Leave a payment on the hatch/.test(t)) {
          if (S.res.food < p.fee || S.res.rounds < 10) return E.log(S, 'There is not enough to pay them. They are coming anyway.', 'bad');
          S.res.food -= p.fee; S.res.rounds -= 10;
          if (p.weak === 'pay' || Math.random() < .3) { S.payN = (S.payN || 0) + 1; S.threat = null; return E.say(S, 'The payment', pick(['In the morning the food and rounds were gone from the hatch, and somebody had scratched a mark into the steel: a circle with a line through it. Paid.', 'The bag was gone before midnight. Nobody came. In the morning there was a single round left on the hatch, standing on its end, like change.', 'They took it without a word. Headlights went back up the road.'])); }
          return E.log(S, 'They took the payment off the hatch, and then they kept coming. That was never what they wanted.', 'bad');
        }
        if (k && /^Lights out/.test(t)) {
          home(S).forEach(o => E.addStress(S, o, 1));
          if (Math.random() < (p.weak === 'dark' ? .8 : .3)) { S.threat = null; return E.say(S, 'Silence', 'Every light off, the generator choked down to nothing. Something stood over the hatch for an hour, listening. Then it moved on.'); }
          return E.log(S, 'They went dark and silent. It did not help. Something heard the heartbeat.', 'bad');
        }
      } catch (e) { }
      const r = tp(S, p, i);
      try { if (/^Barricade the Gate/.test(t) && S.barricadeDay === S.day && p.weak === 'barr') S.barrStrong = S.day; } catch (e) { }
      return r;
    };
    const pf = E.pickFoes;
    E.pickFoes = (groups, level, budget, maxN) => {
      let b = budget;
      try {
        if (S1 && S1.barrStrong != null && S1.day - S1.barrStrong <= 1) b = Math.max(2, Math.round(b * .78));
        if (S1 && S1.reinfOn && S1.dblTired) b = Math.round(b * (1 + .06 * Math.min(2, S1.dblTired)));
        if (S1 && S1.wrongDay != null && S1.day - S1.wrongDay <= 1) b = Math.round(b * 1.4);
        if (S1 && S1.tollRaid != null && S1.day - S1.tollRaid <= 1 && (groups || []).includes('human')) b = Math.round(b * 1.3);
      } catch (e) { }
      return pf(groups, level, b, maxN);
    };
  }

  // ---------- 4. the Toll Gang (round 60: refusing brings a big raid that pays if you win; after three payments they want a person)
  if (EV.toll) {
    const tv = EV.toll.view, tp = EV.toll.pick;
    EV.toll.view = (S, p) => {
      if (!p.adj) { p.ask = (p.ask || 12) + 6 * (S.tollN || 0); p.adj = 1; if ((S.tollN || 0) >= 3) { const c = home(S).filter(o => !o.damned && o !== (E.leader && E.leader(S))).sort((a, b) => (a.level || 1) - (b.level || 1)); const x = c[Math.floor(c.length / 2)]; if (x && home(S).length > 6) p.who = x.id; } }
      const x = p.who != null && S.people.find(o => o.id === p.who && o.alive && !o.away);
      if (x) return { title: 'The Toll Gang wants more', text: `The same trucks. The same man on the roof. He doesn't want rounds any more. He points at ${x.name} through the porthole.\n\n"That one. Send that one out, and we forget you for good."\n\nSay no, and they come tonight, all of them.`, art: { m: 'toll-gang' }, choices: [`Send ${x.name} out to them`, 'Tell them to come and get it (a big raid tonight)'] };
      const v = tv(S, p);
      v.text += `\n\nPay, and next time they ask ${p.ask + 6}. Say no, and they come tonight, all of them. They carry a lot, if you can beat them.`;
      v.choices = [`${S.res.rounds < p.ask ? '~' : ''}Pay ${p.ask} rounds`, 'Tell them to come and get it (a big raid tonight)'];
      return v;
    };
    EV.toll.pick = (S, p, i) => {
      const x = p.who != null && S.people.find(o => o.id === p.who && o.alive && !o.away);
      if (x && i === 0) { S.tollN = 0; S.tollGone = S.day; home(S).forEach(o => E.addStress(S, o, 2)); S.tollGave = x.name; E.depart(S, x, 'Handed to the Toll Gang to buy the shelter peace.'); return E.say(S, 'The trucks drove off', `${x.name} walked up the ladder without being pushed. Nobody watched the trucks go. Everyone heard them.`); }
      if (!x && i === 0 && S.res.rounds >= p.ask) { S.tollN = (S.tollN || 0) + 1; return tp(S, p, 0); }
      if (!x) tp(S, p, 1);
      if (!S.stayed && S.day < 363) { S.threat = { groups: ['human'], known: true }; S.tollRaid = S.day; S.tollB = S.breachN || 0; E.log(S, 'The Toll Gang\'s trucks turned round on the road. All of them are coming tonight.', 'bad'); }
    };
  }

  // ---------- 6. a goal for the year (round 60: no Grow while sealed, a second goal after a win, failure hurts, a real reward)
  const GOALS = [
    { k: 'grow', t: 'Grow: 30 people living here', n: 30, dyn: S => Math.max(15, Math.min(40, E.humans(S).filter(o => o.alive).length + 10)), v: S => E.humans(S).filter(o => o.alive).length, u: 'people', end: 'They set out to grow the shelter, and they did.' },
    { k: 'store', t: 'Stockpile: 250 food and 250 water', n: 250, dyn: S => { const c = E.storeCaps ? E.storeCaps(S) : { food: 400 }, keep = Math.floor(c.food * (S.rooms.some(r => r.type === 'cold' && !r.broken) ? .8 : .65)) - 5; return Math.max(60, Math.min(keep, 400, Math.round((Math.min(S.res.food, S.res.water) + 60) / 10) * 10)); }, v: S => Math.min(S.res.food, S.res.water), u: 'food and water', end: 'They set out to fill the storeroom to the ceiling, and they did.' },
    { k: 'arms', t: 'Armory: 300 rounds', n: 300, dyn: S => Math.max(150, Math.min(450, Math.round((S.res.rounds + 120) / 10) * 10)), v: S => S.res.rounds, u: 'rounds', end: 'They set out to build an armory, and the rounds boxes went to the ceiling.' },
  ];
  const gtxt = (S, g, n) => { const v = n != null ? n : g.dyn ? g.dyn(S) : g.n; return g.k === 'grow' ? `Grow: ${v} people living here` : g.k === 'store' ? `Stockpile: ${v} food and ${v} water` : `Armory: ${v} rounds`; };
  EV.yeargoal = {
    view: (S, p) => {
      if (!p.ks) { const done = (S.goalsWon || []); p.ks = GOALS.filter(g => !done.includes(g.k) && !(g.k === 'grow' && E.lawOn && E.lawOn(S, 'sealed'))).map(g => g.k); p.by = p.by || 300; }
      const gs = p.ks.map(k => GOALS.find(g => g.k === k));
      return { title: p.again ? 'What next?' : 'What is this year for?', text: p.again ? `They did it, and it was not even day ${p.by - 30} yet. Somebody is already asking what is next. Pick another thing to work for, by day ${p.by}.` : `Day 150. Half the year gone. At supper somebody stands up and asks it out loud: what are we doing all this for? Pick one thing to work for. If you get there by day ${p.by}, everyone will know it was worth it. If you don't, everyone will know that too.`, art: {}, choices: gs.map(g => `${gtxt(S, g)} by day ${p.by}`) };
    },
    pick: (S, p, i) => { const g = GOALS.find(x => x.k === (p.ks || [])[i]) || GOALS.find(x => x.k === (p.ks || [])[0]); if (!g) return; S.goal = { k: g.k, done: 0, n: g.dyn ? g.dyn(S) : g.n, by: p.by || 300 }; E.log(S, `The goal: ${gtxt(S, g, S.goal.n)} by day ${S.goal.by}.`, 'good'); },
  };
  EV.goaldone = {
    view: (S, p) => { const g = GOALS.find(x => x.k === p.k) || GOALS[0]; return { title: 'We did it', text: `${g.t.split(':')[0]}. Somebody chalks it on the wall of the Common Room in letters a foot high. For one night nobody talks about the rain.\n\nWord gets out, too. Somebody good heard about this place and came to see it.`, art: {}, choices: ['Celebrate'] }; },
    pick: S => { home(S).forEach(o => { o.stress = Math.max(0, (o.stress || 0) - 2); }); S.res.scrap += 30; S.score = (S.score || 0) + 1500; try { if (E.roomFor(S) && E.addSurvivor && !(E.lawOn && E.lawOn(S, 'sealed'))) { const x = E.addSurvivor(S, { level: Math.min(9, 3 + Math.floor(S.day / 40)) }); E.say(S, `${x.name} ${x.last} joins you`, `${E.classNameOf(x)}. Level ${x.level}. "I heard what you did down here. I wanted to see it."`, { p: x.sprite }); } else S.res.rounds += 40; } catch (e) { } },
  };
  EV.goalfail = {
    view: (S, p) => ({ title: 'We didn\'t make it', text: `Day ${p.by}. ${p.what}: ${p.v} of ${p.n} ${p.u}. Somebody rubs the chalk off the Common Room wall before breakfast, and nobody says anything about it. That's worse.`, art: {}, choices: ['Understood'] }),
    pick: S => { home(S).forEach(o => E.addStress(S, o, 1)); },
  };
  const goalTick = S => {
    if (S.day === 150 && !S.goal && !S.stayed && !S.queue.some(q => q.k === 'yeargoal')) S.queue.push({ k: 'yeargoal', p: {} });
    const G = S.goal; if (!G || G.done) return;
    const g = GOALS.find(x => x.k === G.k); if (!g) return;
    const v = Math.floor(g.v(S)), N = G.n || g.n, by = G.by || 300;
    if (v >= N) { G.done = 1; G.day = S.day; S.goalsWon = (S.goalsWon || []).concat([g.k]); S.queue.push({ k: 'goaldone', p: { k: g.k } }); if (S.day <= 270 && !S.stayed && GOALS.some(x => !(S.goalsWon || []).includes(x.k) && !(x.k === 'grow' && E.lawOn && E.lawOn(S, 'sealed')))) S.queue.push({ k: 'yeargoal', p: { again: 1, by: Math.min(340, S.day + 75) } }); return; }
    if (S.day >= by) { G.done = -1; S.goalsLost = (S.goalsLost || []).concat([g.k]); S.queue.push({ k: 'goalfail', p: { by, what: g.t.split(':')[0], v, n: N, u: g.u } }); return; }
    if (S.day % 7 === 3) E.log(S, `The goal: ${v} of ${N} ${g.u}. ${by - S.day} days left.`, '');
  };

  // ---------- 7. the last week
  const best = (S, sk) => home(S).filter(o => !o.damned).sort((a, b) => E.pool(b, sk) - E.pool(a, sk));
  EV.lw_feast = {
    view: S => ({ title: 'One week left', text: 'Seven days. Everyone is counting now, out loud, at breakfast. Somebody suggests opening the last good crates and eating like people again. Somebody else says: keep it, and whoever stands the last watch goes up there fed.', art: {}, choices: [`${S.res.food < 20 ? '~' : ''}Open the last crates for a feast (20 food; everyone's stress drops)`, 'Ration to the very end (the last watch gets a better chance)'] }),
    pick: (S, p, i) => { S.lw = S.lw || {}; if (i === 0 && S.res.food >= 20) { S.res.food -= 20; home(S).forEach(o => { o.stress = Math.max(0, (o.stress || 0) - 2); }); S.lw.feast = 1; return E.log(S, 'The feast went on until the generator dimmed. Somebody found a guitar.', 'good'); } S.lw.feast = 0; E.log(S, 'Rations to the end. Nobody argued.', ''); },
  };
  const watchP = (S, x) => { let c = .1 + .065 * Math.max(E.pool(x, 'melee'), E.pool(x, 'ranged')) - .025 * Math.max(0, (x.stress || 0) - 2); if (E.maxHp && x.hp < E.maxHp(x) * .6) c -= .15; if (S.lw && S.lw.feast === 0) c += .15; return Math.max(.15, Math.min(.85, c)); };
  EV.lw_watch = {
    view: (S, p) => { if (!p.ids) { const b = best(S, 'melee'); p.ids = [b[0], b[Math.floor(b.length / 2)], b[b.length - 1]].filter((o, i, a) => o && a.indexOf(o) === i).map(o => o.id); } const odds = x => Math.round(10 * watchP(S, x)); const xs = p.ids.map(id => S.people.find(o => o.id === id)).filter(Boolean); return { title: 'Who stands the last watch?', text: 'Four nights left. Somebody has to be at the Gate when it ends, whatever it is. Everyone looks at the same few people.', art: {}, choices: xs.length ? xs.map(x => `${x.name} (about ${odds(x)} in 10 to hold it alone)`) : ['Everyone takes a turn'] }; },
    pick: (S, p, i) => { S.lw = S.lw || {}; const x = S.people.find(o => o.id === (p.ids || [])[i]); if (x) { S.lw.watch = x.name; x.stress = Math.max(0, (x.stress || 0) - 1); E.log(S, `${x.name} will stand the last watch.`, 'good'); } else S.lw.watch = ''; },
  };
  EV.lw_night = {
    view: S => ({ title: 'The last night', text: 'Tomorrow is day 365. Nobody is going to sleep anyway.', art: {}, choices: ['Everyone together in the Common Room, telling the old stories', 'Everyone at their posts, boots on, until it is over'] }),
    pick: (S, p, i) => { S.lw = S.lw || {}; S.lw.night = i; if (i === 0) { home(S).forEach(o => { o.stress = Math.max(0, (o.stress || 0) - 1); }); E.log(S, 'Everyone in one room. Somebody started with "Do you remember the first day?"', 'good'); } else { S.reinfOn = 1; E.log(S, 'Everyone at their posts. The whole shelter awake, listening.', ''); } },
  };
  const lastWeek = S => {
    if (S.over || S.lastNight != null) return;
    const q = k => { if (!S.queue.some(x => x.k === k)) S.queue.push({ k, p: {} }); };
    if (S.day === 358) q('lw_feast'); if (S.day === 361 && home(S).length) q('lw_watch');
    if (S.day === 364 && S.lw && S.lw.watch && S.lw.held == null) { const x = home(S).find(o => o.name === S.lw.watch); if (x) { S.lw.held = Math.random() < watchP(S, x) ? 1 : 0; if (S.lw.held) E.log(S, `${x.name} stood the last watch. Something came up the road in the dark, and ${x.name} sent it back.`, 'good'); else if (Math.random() < .5 && home(S).length > 3) { S.lw.died = x.name; E.kill(S, x, 'Held the Gate alone on the last watch.'); E.say(S, `${x.name} held the Gate`, `Something came up the road in the dark on the last watch. ${x.name} did not call for help. ${x.name} held it until it went away, and then sat down against the Gate and did not get up.`); } else { E.addStress(S, x, 2); E.log(S, `${x.name} stood the last watch. Something got past for a minute before ${x.name} drove it out. ${x.name} won't talk about it.`, 'bad'); } } }
  };
  const lwLines = S => {
    const L = [], w = S.lw || {};
    if (w.feast === 1) L.push((E.humans(S).filter(o => o.alive).length <= 10 ? 'A week before the end, the few who were left ate the last good food together, at a table built for many more.' : 'A week before the end, they ate the last good food together, and nobody regretted it.')); else if (w.feast === 0) L.push('They rationed to the very end, and there was food left for whatever came next.');
    if (w.died) L.push(`${w.died} stood the last watch, and is the last name on the Wall.`); else if (w.watch) L.push(`${w.watch} stood the last watch.`);
    (S.goalsWon || []).forEach(k => { const g = GOALS.find(x => x.k === k); if (g) L.push(g.end); });
    (S.goalsLost || []).forEach(k => { const g = GOALS.find(x => x.k === k); if (g) L.push(`They tried for ${({ grow: 'a bigger shelter', store: 'a full storeroom', arms: 'an armory' })[g.k] || 'a goal'} once, and fell short. Somebody still has the chalk.`); });
    if (S.qoff) L.push(`The box that was Q.U.E.S.T. sat cold in the Radio Room the whole time.`);
    if (S.tollGave) L.push(`Nobody ever said ${S.tollGave}'s name out loud again, the one they handed to the Toll Gang.`); else if (S.tollBeat) L.push('They beat the Toll Gang in the road, and nobody ever asked them for a toll again.');
    if (w.held === 1) L.push('Nothing got past.'); else if (w.held === 0 && w.watch && !w.died) L.push(`Something got past for a minute, and ${w.watch} has the scar to prove it.`);
    try { if (E.lawOn && E.lawOn(S, 'sealed')) L.push(`The hatch stayed welded shut to the end.${S.sealOut ? ` ${S.sealOut} people knocked on it and were not let in.` : ''}`); if (E.lawOn && E.lawOn(S, 'rations') && S.res.food < 80) L.push('They were still on half rations on the last day.'); } catch (e) { }
    return L;
  };
  if (E.END) Object.values(E.END).forEach(e => { const x0 = e.x; e.x = S => { let t = x0(S); try { const L = lwLines(S); if (L.length) t += `\n\n${L.join(' ')}`; } catch (er) { } return t; }; });

  // ---------- 5. no rounds, and every day of the year from here
  const ed = E.endDay;
  E.endDay = S => {
    S1 = S; const d0 = S.day;
    const r = ed(S);
    try {
      if (S.day !== d0 && !S.over) {
        S.zeroR = S.res.rounds < 1 ? (S.zeroR || 0) + 1 : 0;
        if (S.zeroR === 5 || (S.zeroR > 5 && S.zeroR % 30 === 5)) E.say(S, 'We can\'t hold the Gate', `${S.zeroR} days with no rounds in the box. The Gate is holding with knives and pipes, and everyone knows how that ends. Send a run to a gun shop, a police station or a military site, or trade for rounds.`);
        goalTick(S); lastWeek(S);
      }
      sweep(S);
    } catch (e) { }
    return r;
  };
})();

// ===== round 60: quiet run reports go to the log, the Toll Gang pays out if you beat them, laws stop nagging
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS; if (!E || !EV) return;
  const RN = { food: 'food', water: 'water', fuel: 'fuel', meds: 'Med', scrap: 'scrap', rounds: 'rounds' };
  // a run report pops up only when something happened: a fight lost or fled, a death, people found, or a first visit
  const quietRun = (S, r) => {
    if (!r || (r.dead && r.dead.length)) return false;
    return true;
  };
  const runLine = r => {
    const got = Object.entries(r.got || {}).filter(([k, v]) => v > 0 && RN[k]).map(([k, v]) => `${v} ${RN[k]}`);
    const gear = (r.gear || []).slice(0, 3);
    const won = (r.fights || []).length ? ` Won ${(r.fights || []).length > 1 ? `${r.fights.length} fights` : 'a fight'} on the way.` : '';
    return `${(r.team || []).join(' and ')} came back from ${E.placeName ? E.placeName(r.place) : r.place}: ${got.length || gear.length ? [...got, ...gear].join(', ') : 'nothing much'}.${won}`;
  };
  const sweep = S => {
    if (!S || !S.queue || !S.queue.length) return;
    const keep = [];
    for (const q of S.queue) { if (q && q.k === 'runreport' && quietRun(S, q.p)) { try { E.log(S, runLine(q.p), 'good'); } catch (e) { } } else keep.push(q); }
    if (keep.length !== S.queue.length) S.queue = keep;
  };
  // laws: two "Not yet" and the leader stops asking about that law until the Gate falls
  if (EV.lawprompt) {
    const lp = EV.lawprompt.pick;
    EV.lawprompt.pick = (S, p, i) => { if (i === 1 && p && p.k) { S.lawNo = S.lawNo || {}; const r = S.lawNo[p.k] || { n: 0, b: 0 }; r.n++; r.b = S.breachN || 0; S.lawNo[p.k] = r; } return lp(S, p, i); };
  }
  const nag = S => { if (!S.lawNo) return; S.queue = S.queue.filter(q => { if (q.k !== 'lawprompt' || !q.p) return true; const r = S.lawNo[q.p.k]; if (!r || r.n < 2) return true; if ((S.breachN || 0) > r.b) { r.n = 0; return true; } return false; }); };
  // the Toll Gang's raid: if the Gate held, they left a lot behind
  const tollLoot = S => {
    if (S.tollRaid == null || S.day - S.tollRaid < 2) return;
    const held = (S.breachN || 0) === (S.tollB || 0); S.tollRaid = null;
    if (held) { S.tollBeat = 1; S.res.rounds += 35; S.res.food += 25; S.res.fuel += 6; S.tollN = 0; E.say(S, 'The Toll Gang is finished', 'The Gate held. In the morning there were two trucks in the road with the doors open and nobody in them. 35 rounds, 25 food and 6 fuel came down the ladder. Nobody is going to ask you for a toll again for a long while.'); }
  };
  E.qsweep2 = S => { sweep(S); nag(S); };
  const dc = E.decide; E.decide = (S, i) => { const r = dc(S, i); try { sweep(S); nag(S); } catch (e) { } return r; };
  const ed = E.endDay; E.endDay = S => { const r = ed(S); try { tollLoot(S); sweep(S); nag(S); } catch (e) { } return r; };
})();

// ===== round 61: quiet cards are folded wherever they come from, a repeat of the same notice goes to the log, and no more than 4 cards a day
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS; if (!E || !EV) return;
  const KEEP = ['raid', 'body', 'losses', 'passing', 'runreport', 'lastnight', 'lastnight2', 'q_end', 'q_take', 'goaldone', 'goalfail', 'yeargoal', 'storewarn'];
  const DEATH = /dies|died|dead|grave|killed|gone|lost|last watch|held the gate|joins you/i;
  const first = t => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const m = s.match(/^.{20,170}?[.!?](\s|$)/); return m ? m[0].trim() : s.slice(0, 170); };
  // the same one-button notice twice in ten days: the second one is a log line
  const dedupe = S => {
    if (!S.queue || !S.queue.length) return;
    S.seenTitle = S.seenTitle || {};
    const keep = [];
    for (const q of S.queue) {
      let drop = false;
      if (q && !KEEP.includes(q.k) && EV[q.k] && EV[q.k].view) {
        try {
          const c = EV[q.k].view(S, q.p, E);
          if (c && c.choices && c.choices.length === 1 && !DEATH.test(String(c.title || ''))) {
            const t = String(c.title || '').replace(/\d+/g, 'N'), last = S.seenTitle[t];
            if (last != null && S.day - last < 10) { E.log(S, `${c.title}: ${first(c.text)}`, ''); if (EV[q.k].pick) EV[q.k].pick(S, q.p, 0, E); drop = true; }
          }
        } catch (e) { }
      }
      if (!drop) keep.push(q);
    }
    if (keep.length !== S.queue.length) S.queue = keep.concat(S.queue.slice(S.queue.length));
  };
  const all = S => { try { if (E.qsweep1) E.qsweep1(S); if (E.qsweep2) E.qsweep2(S); dedupe(S); } catch (e) { } };
  const sy = E.say; E.say = (S, title, text, art) => { if (/^(Someone from the road|New face)$/.test(String(title))) return E.log(S, `${title}: ${first(text)}`, 'good'); return sy(S, title, text, art); };
  let busy = 0;
  const cur = E.current;
  E.current = S => {
    if (!busy && S.queue && S.queue.length > 1) { const h = S.queue.shift(); all(S); S.queue.unshift(h); }
    const c = cur(S);
    try { if (c && c.choices && c.choices.length === 1) { S.seenTitle = S.seenTitle || {}; S.seenTitle[String(c.title || '').replace(/\d+/g, 'N')] = S.day; } } catch (e) { }
    return c;
  };
  const dc = E.decide; E.decide = (S, i) => { if (!S.queue || !S.queue.length) return; busy++; try { return dc(S, i); } finally { busy--; } };
  // a day holds at most 4 cards (2 in the first week); random events that do not fit wait a day
  const cap = S => {
    const n = S.day <= 7 ? 2 : 4;
    if (!S.queue || S.queue.length <= n) return;
    const keep = [], wait = [];
    S.queue.forEach((q, j) => { if (j >= n && q && EV[q.k] && EV[q.k].chance && !KEEP.includes(q.k)) wait.push({ q, d: S.day }); else keep.push(q); });
    if (wait.length) { S.queue = keep; S.deferQ = (S.deferQ || []).concat(wait); }
  };
  const ed = E.endDay;
  E.endDay = S => {
    const d0 = S.day; busy++; let r; try { r = ed(S); } finally { busy--; }
    try {
      if (S.day !== d0 && !S.over) {
        all(S);
        const back = (S.deferQ || []).filter(x => S.day - x.d <= 3).map(x => x.q); S.deferQ = [];
        if (back.length) S.queue = S.queue.concat(back);
        cap(S);
      }
    } catch (e) { }
    return r;
  };
})();

// ===== round 62: one card for a night's dead on the Wall, a line of life on empty days
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS; if (!E || !EV) return;
  const WALL = /^([A-Z][\w'-]*), \d+ days$/;
  const merge = S => {
    if (!S.queue) return;
    const ws = S.queue.filter(q => q && q.k === 'note' && q.p && WALL.test(String(q.p.title || '')));
    if (ws.length < 2) return;
    const names = ws.map(q => String(q.p.title).match(WALL)[1]);
    const text = ws.map(q => `${q.p.title}. ${String(q.p.text || '').split('\n')[0].slice(0, 160)}`).join('\n\n');
    const i = S.queue.indexOf(ws[0]);
    S.queue = S.queue.filter(q => !ws.includes(q));
    S.queue.splice(Math.min(i, S.queue.length), 0, { k: 'note', p: { title: `On the Wall: ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`, text, art: ws[0].p.art } });
  };
  const FLAV = ['Somebody fixed the squeak in the ladder. Nobody noticed until it was gone.', 'Cards in the Common Room until the lamp ran low. Somebody cheated. Everybody knew.', 'A kid drew the sun on the wall of the corridor, yellow, too big.', 'The rain sounded different tonight. Softer. Nobody trusts it.', 'Somebody cut somebody\'s hair with the kitchen scissors. It was not good. It was fine.', 'Two people argued about a song for an hour, then sang it together.', 'The generator coughed at midnight and everybody woke up and lay there listening.', 'Somebody found a jar of honey at the back of a shelf. It went round twice.', 'A long quiet day. Somebody said it was the best one in weeks.', 'The dogs got into the laundry. The laundry lost.', 'Somebody started teaching the others to knit. Three scarves, all different lengths.', 'An old radio played static all evening. People sat near it anyway.'];
  const ed = E.endDay;
  E.endDay = S => {
    const d0 = S.day, r = ed(S);
    try {
      if (S.day !== d0 && !S.over) {
        merge(S);
        if (!S.queue.length && S.day < 362) { S.flavI = ((S.flavI ?? Math.floor(Math.random() * FLAV.length)) + 5) % FLAV.length; E.log(S, FLAV[S.flavI], ''); }
      }
    } catch (e) { }
    return r;
  };
  const dc = E.decide; E.decide = (S, i) => { const r = dc(S, i); try { merge(S); } catch (e) { } return r; };
})();

// ===== round 63: nights the Gate held, streaks, game nights and hard weeks go to the log; a wrong call is said out loud; long streaks draw bigger raids
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS; if (!E || !EV) return;
  const first = t => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const m = s.match(/^.{20,170}?[.!?](\s|$)/); return m ? m[0].trim() : s.slice(0, 170); };
  const NOTE = /^(The Gate has held \d+ times in a row|Tower of Trials|Game night: Tower of Trials|The floor|First there|A lead|New faces|Things falling|.+ joins you)$/;
  const fold = (S, q) => {
    if (!q || !EV[q.k]) return false;
    if (q.k === 'raid') return !(q.p && q.p.breached);
    if (q.k === 'weekly') return true;
    if (q.k === 'note') return NOTE.test(String((q.p && q.p.title) || ''));
    return false;
  };
  const sweep = S => {
    if (!S || !S.queue || S.queue.length < 1) return;
    const keep = [];
    for (const q of S.queue) {
      if (fold(S, q)) {
        try { const c = EV[q.k].view(S, q.p, E); if (!c || !c.choices || c.choices.length !== 1) { keep.push(q); continue; } E.log(S, q.k === 'raid' ? `The Gate held. ${first(c.text)}` : `${c.title}: ${first(c.text)}`, q.k === 'raid' ? 'good' : ''); if (EV[q.k].pick) EV[q.k].pick(S, q.p, 0, E); } catch (e) { keep.push(q); }
      } else keep.push(q);
    }
    if (keep.length !== S.queue.length) S.queue = keep;
  };
  // a death on a run is the first thing on the card
  if (EV.runreport) { const rv = EV.runreport.view; EV.runreport.view = (S, r) => { const v = rv(S, r); try { if (r && r.dead && r.dead.length) v.title = `${v.title}: ${r.dead.length > 1 ? `${r.dead.slice(0, -1).join(', ')} and ${r.dead[r.dead.length - 1]} did not` : `${r.dead[0]} did not`} come back`; } catch (e) { } return v; }; }
  // the raid size: a wrong call is said out loud, and a long streak draws a bigger crowd
  let S2 = null;
  const pf = E.pickFoes;
  E.pickFoes = (groups, level, budget, maxN) => {
    let b = budget;
    try {
      if (S2 && (S2.holdRun || 0) >= 10 && !S2.stayed) { b = Math.round(b * 1.1); if (S2.streakSaid !== S2.day) { S2.streakSaid = S2.day; E.log(S2, `Word has got around about a Gate that never falls. ${S2.holdRun} nights in a row. Whatever came tonight came ready for it.`, 'bad'); } }
      if (S2 && S2.wrongDay != null && S2.day - S2.wrongDay <= 1 && S2.wrongSaid !== S2.wrongDay) { S2.wrongSaid = S2.wrongDay; E.log(S2, 'It was the wrong call. More of them came than anyone had counted, and they came angry.', 'bad'); }
    } catch (e) { }
    return pf(groups, level, b, maxN);
  };
  const ed = E.endDay; E.endDay = S => { S2 = S; const r = ed(S); try { sweep(S); } catch (e) { } return r; };
  const dc = E.decide; E.decide = (S, i) => { S2 = S; const r = dc(S, i); try { sweep(S); } catch (e) { } return r; };
  if (E.Q && E.Q.back) { const qb = E.Q.back; E.Q.back = S => { S2 = S; const r = qb(S); try { sweep(S); } catch (e) { } return r; }; }
  if (E.Q && E.Q.startRaid) { const sr = E.Q.startRaid; E.Q.startRaid = (S, ...a) => { S2 = S; return sr(S, ...a); }; }
})();

// ===== round 64: a new dog is one log line after the choice, and running dry is one warning, not seven
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS; if (!E || !EV) return;
  const first = t => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const m = s.match(/^.{20,170}?[.!?](\s|$)/); return m ? m[0].trim() : s.slice(0, 170); };
  const DOGIN = ['{n}, a {b}, came home with you and went straight for the warmest spot by the stove.', '{n}, a {b}, came down the ladder like it had always lived here.', '{n}, a {b}, ate a whole bowl, then checked every bunk twice.', '{n}, a {b}, would not stop shaking for an hour. Then it fell asleep on somebody\'s boots.', '{n}, a {b}, growled at the Gate all night. Good dog.'];
  const sweep = S => {
    if (!S || !S.queue || !S.queue.length) return;
    const keep = []; let n = 0;
    for (const q of S.queue) {
      const t = q && q.k === 'note' && q.p ? String(q.p.title || '') : '';
      const m = t.match(/^A dog: (.+)$/);
      if (m) { const b = (String(q.p.text || '').match(/, an? ([^,]+), came home/) || [])[1] || 'mutt'; S.dogLine = ((S.dogLine ?? -1) + 1) % DOGIN.length; E.log(S, DOGIN[S.dogLine].replace('{n}', m[1]).replace('{b}', b), 'good'); n++; continue; }
      if (t && S.queue.some(z => z !== q && z.k === 'note' && z.p && z.p.title === `A dog: ${t}`)) { E.log(S, first(q.p.text), 'good'); n++; continue; }
      if (t && (S.dogNames || []).includes(t) && /^Somebody named it/.test(String(q.p.text || ''))) { E.log(S, first(q.p.text), 'good'); n++; continue; }
      if (q && q.k === 'storewarn') {
        S.warnD = (S.warnD || []).filter(d => S.day - d < 21); S.warnLast = S.warnLast || {};
        const wk = (q.p && q.p.k) || 'food', need = E.needs ? (E.needs(S)[wk] || 0) : 0, left = need ? (S.res[wk] || 0) / need : 99;
        if (left > 3 && ((S.warnMute && S.day < S.warnMute) || (S.warnLast[wk] != null && S.day - S.warnLast[wk] < 7) || S.day < 10)) { try { const c = EV.storewarn.view(S, q.p, E); E.log(S, `${c.title}.`, 'bad'); } catch (e) { } n++; continue; }
        S.warnD.push(S.day); S.warnLast[wk] = S.day;
        if (S.warnD.length >= 3) { S.warnMute = S.day + 10; S.warnD = []; }
      }
      keep.push(q);
    }
    if (n) S.queue = keep;
  };
  // remember dog names so the naming card can be found
  const nd = E.newDog; if (nd) E.newDog = (S, o) => { const d = nd(S, o); try { S.dogNames = (S.dogNames || []).concat([d.name]); sweep(S); } catch (e) { } return d; };
  const ed = E.endDay; E.endDay = S => { const r = ed(S); try { sweep(S); } catch (e) { } return r; };
  const dc = E.decide; E.decide = (S, i) => { const r = dc(S, i); try { sweep(S); } catch (e) { } return r; };
})();

// ===== round 64b: a goal card with nothing left to pick goes away instead of locking the day
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS; if (!E || !EV || !EV.yeargoal) return;
  const cur = E.current;
  E.current = S => { let c = cur(S); for (let g = 0; c && c.key === 'yeargoal' && (!c.choices || !c.choices.length) && g < 3; g++) { S.queue.shift(); c = S.queue.length ? cur(S) : null; } return c; };
})();

// ===== round 65: a bad night is one card; "Gate is thin" and Q.U.E.S.T.'s late-night lines go to the log on a night with deaths; a hard cap of 6 cards a day
(() => {
  const E = globalThis.ShelterEngine, EV = globalThis.SHELTER_EVENTS; if (!E || !EV) return;
  const first = t => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const m = s.match(/^.{20,200}?[.!?"](\s|$)/); return m ? m[0].trim() : s.slice(0, 200); };
  const SOFT = /^(The Gate is thin|Q\.U\.E\.S\.T\., late at night|The shelter is failing|On the radio: Q\.U\.E\.S\.T\.|What we did)$/;
  const isDeath = q => q && ['body', 'losses', 'passing', 'lastnight', 'lastnight2'].includes(q.k);
  const sweep = S => {
    if (!S || !S.queue || S.queue.length < 2) return;
    const dead = S.queue.some(isDeath);
    const keep = []; let n = 0;
    for (const q of S.queue) {
      const t = q && q.k === 'note' && q.p ? String(q.p.title || '') : '';
      if (dead && t && SOFT.test(t)) { try { E.log(S, `${t}: ${first(q.p.text)}`, 'bad'); } catch (e) { } n++; continue; }
      keep.push(q);
    }
    if (n) S.queue = keep;
    // hard cap: past 6 cards today, any 1-button note waits for the log
    S.cardDay = S.cardDay === S.day ? S.cardDay : (S.cardN = 0, S.day);
    if (S.queue.length + (S.cardN || 0) > 6) {
      const k2 = []; let m = 0;
      S.queue.forEach((q, i) => {
        if (i > 0 && q && q.k === 'note' && q.p && (S.queue.length - m) + (S.cardN || 0) > 6) { try { const c = EV.note.view(S, q.p, E); if (c && c.choices && c.choices.length === 1) { E.log(S, `${q.p.title}: ${first(q.p.text)}`); m++; return; } } catch (e) { } }
        k2.push(q);
      });
      if (m) S.queue = k2;
    }
  };
  const ed = E.endDay; E.endDay = S => { const r = ed(S); try { sweep(S); } catch (e) { } return r; };
  const dc = E.decide; E.decide = (S, i) => { try { if (S.cardDay !== S.day) { S.cardDay = S.day; S.cardN = 0; } S.cardN = (S.cardN || 0) + 1; } catch (e) { } const r = dc(S, i); try { sweep(S); } catch (e) { } return r; };
  // raids grow with a big shelter, so 35 people behind one Gate is not safe
  const pf = E.pickFoes; let S3 = null;
  E.pickFoes = (groups, level, budget, maxN) => { let b = budget; try { const n = S3 ? E.humans(S3).filter(o => o.alive && !o.away).length : 0; if (n > 20) b = Math.round(b * (1 + Math.min(.35, (n - 20) * .02))); } catch (e) { } return pf(groups, level, b, maxN); };
  const ed2 = E.endDay; E.endDay = S => { S3 = S; return ed2(S); };
  if (E.Q && E.Q.startRaid) { const sr = E.Q.startRaid; E.Q.startRaid = (S, ...a) => { S3 = S; return sr(S, ...a); }; }
})();
