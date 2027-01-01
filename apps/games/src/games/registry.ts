import type { GameEntry } from './types';
import { MOONLIGHT_MAYHEM_ART, HAMSTER_HURL_ART, BUBBLE_BREW_ART, SATCHEL_OF_SPELLS_ART, TRADE_WINDS_ART, ARCADIA_DRIFT_ART } from './covers';
import coinFlipArt from './coin-flip/art/card.webp';

// Add new games here. Each one lives in its own folder under src/games/.
export const GAMES: GameEntry[] = [
  {
    id: 'keyboard-escape',
    title: 'Keyboard Escape ⚡',
    tagline: 'Run and jump over giant keyboard keys, past lava, traps and boulders, to the ESC key! Train on your treadmill to get faster and faster, until blue lasers shoot out behind you.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="ke-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#56b9ff"/><stop offset="1" stop-color="#d8f1ff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#ke-sky)"/><path d="M0 46h120v34H0z" fill="#ff6a22"/><path d="M4 54q8-4 16 0t16 0M84 52q8-4 16 0t16 0M2 72q8-4 16 0M98 70q8-4 16 0" stroke="#ffc247" stroke-width="2.500" fill="none"/>
      <g><circle cx="26" cy="33" r="17" fill="#8d8599"/><path d="M14 27l8 4 2 8M31 20l-3 8 8 5M20 45l6-4" stroke="#5f586b" stroke-width="2" fill="none"/></g>
      <g font-family="sans-serif" font-weight="900" text-anchor="middle"><path d="M24 58h24v14H24z" fill="#b9bddb"/><path d="M26 55h20v12H26z" fill="#fff"/><text x="36" y="65" font-size="9" fill="#5a5f8f">W</text><path d="M53 54h22v13H53z" fill="#b94873"/><path d="M55 51h18v11H55z" fill="#ff6fa5"/><text x="64" y="60" font-size="8" fill="#fff">RUN</text><path d="M82 47h30v17H82z" fill="#a3123c"/><path d="M84 43h26v16H84z" fill="#ff3d55"/><text x="97" y="55" font-size="11" fill="#fff">ESC</text></g>
      <g stroke="#2f7dff" stroke-width="2" stroke-linecap="round"><path d="M50 27H36M49 33H31M50 39H38"/></g>
      <g transform="translate(62 35) rotate(8)"><path d="M-5-4H6v11H-5z" fill="#5138b8"/><path d="M-7-17H8v13H-7z" fill="#f2c9a0"/><path d="M-8-20H9v6H-8z" fill="#5a3618"/><circle cx="2.500" cy="-10" r="1.400" fill="#23252e"/><circle cx="6.500" cy="-10" r="1.400" fill="#23252e"/><path d="M6-3l8-5 2 3-9 6zM-5-3l-7 5 2 3 6-4z" fill="#f2c9a0"/><path d="M1 7l8 4-2 3-9-4zM-4 7l-7 6 3 2 7-5z" fill="#2b3a6b"/></g>
      <text x="60" y="13" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" stroke="#3b2a86" stroke-width="3" paint-order="stroke" font-family="sans-serif">KEYBOARD ESCAPE</text><path d="M104 14l-7 11h5l-3 9 10-12h-5l4-8z" fill="#ffe14a" stroke="#3b2a86" stroke-width="1.500"/>
    </svg>`,
    load: () => import('./keyboard-escape/index'),
  },
  {
    id: 'snowball-town',
    title: 'Snowball Town',
    tagline: 'Roll a tiny snowball through town and everything sticks to it: mailboxes, cars, whole houses! Roll over smaller snowballs to take their stuff. Then your snowball stands up as a giant snowman, and the snowmen fight.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="sb-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fbcf5"/><stop offset="1" stop-color="#e3f4ff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#sb-sky)"/><path d="M0 52q30-8 60-3t60-4v35H0z" fill="#fff"/>
      <g><path d="M6 50V32h22v18z" fill="#f29b7a"/><path d="M3 33l14-13 14 13z" fill="#fff"/><path d="M12 38h8v8h-8z" fill="#ffd86a"/><path d="M94 48V28h20v20z" fill="#8fb7ea"/><path d="M91 29l13-12 13 12z" fill="#fff"/><path d="M100 34h8v8h-8z" fill="#ffd86a"/></g>
      <circle cx="60" cy="50" r="22" fill="#f4faff" stroke="#bcd3ee" stroke-width="1.500"/>
      <g transform="rotate(-24 46 46)"><path d="M38 42h17v7H38z" fill="#f25f4c"/><path d="M41 37h10v6H41z" fill="#8fd0f2"/><circle cx="42" cy="50" r="2.500" fill="#2c2f3a"/><circle cx="51" cy="50" r="2.500" fill="#2c2f3a"/></g>
      <path d="M70 62l-7-14 14 3z" fill="#3b8f5e"/><path d="M70 36h9v7h-9z" fill="#3f7de8"/><path d="M52 60l7 2-6 4z" fill="#ff8a2a"/>
      <g><path d="M54 18h12v11H54z" fill="#3c7be0"/><path d="M53 6h14v12H53z" fill="#f2c9a0"/><path d="M52 3h16v6H52z" fill="#e0443c"/><circle cx="57" cy="12" r="1.500" fill="#23252e"/><circle cx="63" cy="12" r="1.500" fill="#23252e"/><path d="M46 17l8 3v4l-9-4zM74 17l-8 3v4l9-4z" fill="#3c7be0"/></g>
      <text x="60" y="77.500" font-size="10.500" font-weight="900" text-anchor="middle" fill="#fff" stroke="#2b5fc0" stroke-width="2.800" paint-order="stroke" font-family="sans-serif">SNOWBALL TOWN</text>
    </svg>`,
    load: () => import('./snowball-town/index'),
  },
  {
    id: 'squeeze-street',
    title: 'Squeeze Street',
    tagline: 'Your lemonade stand only sells while you stand on it, until you hire someone to do it for you! Pick lemons, open more stands, build a whole lemonade factory and send a rocket to the moon.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="sq-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5cc4f2"/><stop offset="1" stop-color="#e2f8ff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#sq-sky)"/><path d="M0 50q30-10 60-4t60-4v38H0z" fill="#8ed35f"/>
      <g><path d="M78 50V28h34v22z" fill="#e8705a"/><path d="M83 28V12h7v16zM97 28V8h7v20z" fill="#c95540"/><path d="M82 11h9v3h-9zM96 7h9v3h-9zM76 27h38v3H76z" fill="#fff3dc"/><g fill="#bfe8ff"><path d="M82 34h7v7h-7zM92 34h7v7h-7zM102 34h7v7h-7z"/></g><g fill="#fff"><circle cx="87" cy="6" r="3.500"/><circle cx="92" cy="3" r="4"/><circle cx="102" cy="2" r="3.500"/></g></g>
      <g transform="translate(40 66)"><path d="M-23-38h3v36h-3zM20-38h3v36h-3z" fill="#fff6dc"/>
        <g transform="translate(-2 -9)"><path d="M-7-13h14v13H-7z" fill="#1a1a1a"/><rect x="-9" y="-31" width="18" height="17" rx="3" fill="#f6d7b8"/><path d="M-10-26v-4q0-6 6-6h8q6 0 6 6v4l-3-3-4 2-4-2-4 2z" fill="#5a3618"/><g fill="#241a26"><rect x="-5" y="-25" width="3" height="4.500" rx="1.200"/><rect x="3" y="-25" width="3" height="4.500" rx="1.200"/></g><path d="M-3-18q3.500 3 7 0" stroke="#8a4a30" stroke-width="1.400" fill="none" stroke-linecap="round"/></g>
        <path d="M-25-13h50v4h-50z" fill="#e8b173"/><path d="M-23-9h46V6h-46z" fill="#fff6dc"/><path d="M-23-9h7.700V6H-23zM-7.700-9H0V6h-7.700zM7.700-9h7.600V6H7.700z" fill="#ffd23f"/>
        <path d="M-27-46h54l3 8h-60z" fill="#fff"/><path d="M-27-46h9l-2 8h-10zM-9-46H0v8h-10zM9-46h9l2 8H10z" fill="#ffb21e"/><g fill="#ffb21e"><circle cx="-25" cy="-38" r="5"/><circle cx="-5" cy="-38" r="5"/><circle cx="15" cy="-38" r="5"/></g><g fill="#fff"><circle cx="-15" cy="-38" r="5"/><circle cx="5" cy="-38" r="5"/><circle cx="25" cy="-38" r="5"/></g>
        <path d="M-20-24h8l-1 11h-6z" fill="#ffe98a" stroke="#fff" stroke-width="1.200"/><path d="M13-21h6l-1 8h-4z" fill="#ffe98a" stroke="#fff"/><path d="M17-21l2-5" stroke="#ff5a5a" stroke-width="1.200"/></g>
      <g transform="translate(40 14) rotate(-14)"><ellipse rx="11" ry="8" fill="#ffd93b" stroke="#d99a10" stroke-width="1.200"/><circle cx="11" r="2.600" fill="#ffd93b" stroke="#d99a10" stroke-width="1.200"/><path d="M-10-2q-6-7 1-8 4 3-1 8z" fill="#4caf50"/><path d="M-4-4q3-2 6-1" stroke="#fff" stroke-width="1.800" fill="none" stroke-linecap="round"/></g>
      <text x="60" y="77.500" font-size="10.500" font-weight="900" text-anchor="middle" fill="#ffe14a" stroke="#8a4312" stroke-width="2.800" paint-order="stroke" font-family="sans-serif">SQUEEZE STREET</text>
    </svg>`,
    load: () => import('./squeeze-street/index'),
  },
  {
    id: 'shifter',
    title: 'Shifter',
    tagline: 'Your magic wand can turn you into any animal! Swim as a fish, soar as an eagle, dig as a mole. Every animal has its own abilities, and you need them when sharks, lions and wolves come hunting. Find 12 gems and beat Mixo, the rival shifter.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="sf-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4aa8f0"/><stop offset="1" stop-color="#d8f4ff"/></linearGradient><linearGradient id="sf-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2fa4d8"/><stop offset="1" stop-color="#0f4484"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#sf-sky)"/><path d="M62 48q14-8 28-4t30-4v40H62z" fill="#5cc048"/><path d="M62 53q14-8 28-4t30-4v35H62z" fill="#a06c40"/>
      <path d="M0 50q8-3 16 0t16 0 16 0 18 0l-4 30H0z" fill="url(#sf-sea)"/>
      <g transform="translate(24 65)" stroke="#8a3a08" stroke-width="1.3"><path d="M-10 0l-8-6v12z" fill="#ff9a3a"/><ellipse rx="12" ry="7.500" fill="#ff7a2a"/><path d="M-3-7q2 7 0 14M3-7q2 7 0 14" stroke="#fff" stroke-width="3" fill="none"/><circle cx="7.500" cy="-1.500" r="2" fill="#fff"/><circle cx="8" cy="-1.500" r="1" fill="#1a1020" stroke="none"/></g>
      <g transform="translate(92 21)" stroke="#33200f" stroke-width="1.4" stroke-linejoin="round"><path d="M-4 0Q-16-16-26-10-16-4-8 5zM4 0Q14-18 25-13 17-4 8 5z" fill="#7a5030"/><ellipse cy="2" rx="9" ry="6" fill="#6a4426"/><circle cx="8" cy="-2" r="5" fill="#fff"/><path d="M12-3q6 0 5 4l-5-1z" fill="#ffb820"/><circle cx="9.500" cy="-3" r="1" fill="#1a1020" stroke="none"/></g>
      <g transform="translate(98 45)" stroke="#5a3408" stroke-width="1.3"><path d="M-10-4v8M8-4v8M-6-4v8M4-4v8" stroke-width="3.500"/><ellipse cy="-7" rx="12" ry="5.500" fill="#dca048"/><circle cx="11" cy="-12" r="7.500" fill="#8a4a18"/><circle cx="12" cy="-11.500" r="5" fill="#dca048"/><circle cx="13" cy="-12.500" r="1" fill="#1a1020" stroke="none"/></g>
      <g transform="translate(58 42)"><circle r="17" fill="#c79bff" opacity=".45"/><path d="M-9 13L6-7" stroke="#3a2050" stroke-width="4.500" stroke-linecap="round"/><path d="M-9 13L6-7" stroke="#a070f0" stroke-width="2.200" stroke-linecap="round"/><path d="M8-18l2.600 5.600 6.100.700-4.500 4.200 1.200 6.100L8-4.500l-5.400 3.100 1.200-6.100-4.500-4.200 6.100-.700z" fill="#ffe14a" stroke="#a86a10" stroke-width="1.200"/><g fill="#fff"><circle cx="-12" cy="-8" r="1.500"/><circle cx="19" cy="6" r="1.500"/><circle cx="-3" cy="-17" r="1.200"/></g></g>
      <text x="38" y="16" font-size="14" font-weight="900" text-anchor="middle" fill="#ffe14a" stroke="#46208e" stroke-width="3.200" paint-order="stroke" font-family="sans-serif">SHIFTER</text>
    </svg>`,
    load: () => import('./shifter/index'),
  },
  {
    id: 'zero-to-king',
    title: 'Zero to King',
    tagline: 'You\'re the least popular villager in the kingdom, and everybody throws moldy food at you. Catch it, help people and put on shows until they love you. Then buy your own kingdom, upgrade it and beat the Moldy King.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="zk-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc8f2"/><stop offset="1" stop-color="#fdeab8"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#zk-sky)"/><path d="M0 48q30-14 60-4t60-6v42H0z" fill="#8cc45c"/>
      <g stroke="#3a2a2a" stroke-width="1"><path d="M82 48V24h28v24z" fill="#d8cfc4"/><path d="M78 48V20h9v28zM105 48V20h9v28z" fill="#c4bab0"/><path d="M76 20l6.500-10L89 20zM103 20l6.500-10L116 20z" fill="#d2553f"/><path d="M92 48v-9a4 4 0 0 1 8 0v9z" fill="#6b4526"/></g>
      <path d="M96 24V11l9 3-9 3" fill="#ffcf3a" stroke="#3a2a2a" stroke-width=".8"/>
      <path d="M0 62q40-10 120-4v22H0z" fill="#d9b988"/>
      <g transform="translate(50 66)"><rect x="-6" y="-9" width="5" height="9" fill="#6a5a42"/><rect x="1" y="-9" width="5" height="9" fill="#6a5a42"/><rect x="-8" y="-22" width="16" height="14" rx="1.500" fill="#8a7350"/><rect x="-3" y="-15" width="5" height="4" fill="#b09a68"/><rect x="-9" y="-39" width="18" height="17" rx="3" fill="#f2c9a0"/><path d="M-9-33v-5q0-3 3-3H6q3 0 3 3v5l-4-3H-5z" fill="#5a3618"/><rect x="-5" y="-33" width="2.500" height="4" rx="1" fill="#241a26"/><rect x="3" y="-33" width="2.500" height="4" rx="1" fill="#241a26"/><path d="M-3-25q3-2.500 6 0" stroke="#7a4a30" stroke-width="1.200" fill="none"/><path d="M-8-44v-7l4 3.500 4-5.500 4 5.500 4-3.500v7z" fill="#ffcf3a" stroke="#3a2a2a" stroke-width="1"/><ellipse cx="6" cy="-18" rx="4" ry="3" fill="#8aa84a"/></g>
      <g><circle cx="22" cy="28" r="7" fill="#e0483a" stroke="#3a2a2a"/><circle cx="20" cy="26" r="2.400" fill="#8aa84a"/><circle cx="25" cy="30" r="1.800" fill="#8aa84a"/><path d="M20 21l2-3 2 3" fill="#4f9a3a"/><path d="M12 22l-6-3M13 29H6M15 34l-5 4" stroke="#fff" stroke-width="1.500" stroke-linecap="round"/><path d="M66 24l13 4-11 6z" fill="#ffd23a" stroke="#3a2a2a"/><circle cx="71" cy="28" r="1.600" fill="#8aa84a"/></g>
      <text x="60" y="77.500" font-size="10" font-weight="900" text-anchor="middle" fill="#ffcf3a" stroke="#3a2a2a" stroke-width="2.200" paint-order="stroke" font-family="sans-serif">ZERO TO KING</text>
    </svg>`,
    load: () => import('./zero-to-king/index'),
  },
  {
    id: 'nest-raiders',
    title: 'Nest Raiders',
    tagline: 'Four birds, four nests, one pile of eggs! Grab eggs from the middle, sneak into rival nests to steal theirs, and dash into birds to knock their eggs loose. Golden eggs are worth 2. First nest to 8 points wins.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#78c257"/>
      <g fill="#8fd06a"><ellipse cx="20" cy="14" rx="16" ry="6"/><ellipse cx="98" cy="22" rx="18" ry="7"/><ellipse cx="62" cy="12" rx="14" ry="4"/></g>
      <path d="M28 52Q60 40 94 46" stroke="#d9b27a" stroke-width="9" fill="none" stroke-linecap="round" opacity=".7"/>
      <g><ellipse cx="26" cy="58" rx="22" ry="10" fill="#7a4c21"/><ellipse cx="26" cy="55" rx="17" ry="6" fill="#5a3512"/><path d="M6 56l10 6M14 65l12-3M30 66l12-6M46 56l-8 7" stroke="#a87235" stroke-width="2"/></g>
      <g stroke="#b9a88a"><ellipse cx="18" cy="51" rx="5" ry="6.5" fill="#fbf6ea"/><ellipse cx="34" cy="51" rx="5" ry="6.5" fill="#fbf6ea"/><ellipse cx="26" cy="49" rx="5.5" ry="7" fill="#ffd23a" stroke="#b58300"/></g>
      <g transform="translate(66 36)"><path d="M-30-5h10M-32 3h11M-28 11h9" stroke="#fff" stroke-width="2" stroke-linecap="round"/><ellipse cx="-13" cy="3" rx="8" ry="4.5" fill="#2458b8" transform="rotate(-24 -13 3)"/><circle r="14" fill="#2f6fe0" stroke="#1b4590" stroke-width="1.5"/><ellipse cx="2" cy="6" rx="8" ry="7" fill="#a9c8ff"/><path d="M-3-13q1-9 5-4 3-6 4 4z" fill="#2f6fe0"/><circle cx="2" cy="-4" r="4" fill="#fff"/><circle cx="10" cy="-4" r="4" fill="#fff"/><circle cx="3.5" cy="-4" r="2" fill="#1a1a1a"/><circle cx="11.5" cy="-4" r="2" fill="#1a1a1a"/><path d="M11 0l10 3-10 4z" fill="#ffa41b"/></g>
      <g transform="translate(98 46)"><circle r="12" fill="#e0342f" stroke="#8e1b18" stroke-width="1.5"/><ellipse cy="5" rx="7" ry="6" fill="#ffb3a8"/><g stroke="#1a1a1a" stroke-width="1.6"><circle cx="-4" cy="-3" r="3.4" fill="#fff" stroke="none"/><circle cx="4" cy="-3" r="3.4" fill="#fff" stroke="none"/><path d="M-6-5l4 4M-2-5l-4 4M2-5l4 4M6-5l-4 4"/></g><path d="M-3 2h6l-3 4z" fill="#ffa41b"/></g>
      <ellipse cx="92" cy="24" rx="5" ry="6.5" fill="#fbf6ea" stroke="#b9a88a" transform="rotate(25 92 24)"/>
      <text x="60" y="77" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" stroke="#3c2408" stroke-width="2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">NEST RAIDERS</text>
    </svg>`,
    load: () => import('./nest-raiders/index'),
  },
  {
    id: 'darkness-rising',
    title: 'Darkness Rising',
    tagline: 'A 3D open-world adventure. You wake with nothing. Find swords, spears and bats, climb cliffs, glide from mountains and freeze things in time. Free the four guardians, Zaptrose, Frostbeak, Heat Blast and Windor, then face the six-armed Darkness in the castle.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="dr-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1030"/><stop offset="1" stop-color="#c46a5a"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#dr-sky)"/>
      <path d="M0 58l18-22 14 14 16-26 20 30 18-18 34 26v18H0z" fill="#5a6a4a"/>
      <path d="M40 30l8-6 8 6z" fill="#f3f6fa"/>
      <g fill="#2a1520"><rect x="48" y="40" width="26" height="18"/><rect x="45" y="34" width="6" height="24"/><rect x="71" y="34" width="6" height="24"/><rect x="57" y="26" width="8" height="16"/><path d="M56 26l5-9 5 9z"/></g>
      <circle cx="61" cy="34" r="2.2" fill="#ff2a48"/>
      <path d="M38 32q8-10 18-4M66 28q10-6 18 4" stroke="#8e1b2a" stroke-width="2.4" fill="none"/>
      <rect y="62" width="120" height="18" fill="#3f7a35"/>
      <g transform="translate(30 66)"><rect x="-3" y="-11" width="6" height="9" rx="2" fill="#1e5f7a"/><circle cy="-14" r="3.2" fill="#e9b48a"/><path d="M-3.4-15.5a3.4 3.4 0 0 1 6.8 0z" fill="#5b2a1c"/><rect x="-3.4" y="-11" width="6.8" height="1.6" fill="#e8832f"/><path d="M3-8l8-9" stroke="#d6dde6" stroke-width="1.6"/><rect x="-2.6" y="-2" width="2" height="4" fill="#3b3430"/><rect x=".6" y="-2" width="2" height="4" fill="#3b3430"/></g>
      <text x="60" y="77" font-size="9" font-weight="900" text-anchor="middle" fill="#fff" stroke="#3a1030" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">DARKNESS RISING</text>
    </svg>`,
    load: () => import('./darkness-rising/index'),
  },
  {
    id: 'pet-simulator',
    title: 'Pet Simulator',
    tagline: 'You\'re a young wizard. Battle beside your pets through the Leaf, Ice, Fire, Water and Electric lands, rescue the pets you beat, and do power tasks to refill your magic. Win each keystone\'s crystal and bring all five together to fight Malvor the Dark Wizard.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="ps-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a5a"/><stop offset="1" stop-color="#7a4bc4"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#ps-sky)"/>
      <rect y="56" width="120" height="24" fill="#4cc25a"/>
      <g transform="translate(14 14) rotate(45)"><rect x="-4" y="-4" width="8" height="8" fill="#4cc25a"/></g>
      <g transform="translate(34 10) rotate(45)"><rect x="-4" y="-4" width="8" height="8" fill="#8fe3ff"/></g>
      <g transform="translate(60 8) rotate(45)"><rect x="-4" y="-4" width="8" height="8" fill="#ff6a2b"/></g>
      <g transform="translate(86 10) rotate(45)"><rect x="-4" y="-4" width="8" height="8" fill="#3a8dff"/></g>
      <g transform="translate(106 14) rotate(45)"><rect x="-4" y="-4" width="8" height="8" fill="#ffd635"/></g>
      <g transform="translate(36 60)"><path d="M-11 0q2-16 6-20h10q4 4 6 20z" fill="#4b5bd6" stroke="#232a6a" stroke-width="1.5"/><circle cy="-24" r="6" fill="#f4c9a0" stroke="#232a6a"/><path d="M-9-29q4-12 14-17q-4 8-2 17z" fill="#4b5bd6" stroke="#232a6a"/><path d="M7-14l9-10" stroke="#7a4a22" stroke-width="2"/><circle cx="17" cy="-25" r="3.5" fill="#fff6a8"/></g>
      <g transform="translate(78 60)"><ellipse cy="-10" rx="13" ry="12" fill="#ff7a2e" stroke="#8a3a10" stroke-width="1.5"/><path d="M-9-19l-2-9 7 5zM9-19l2-9-7 5z" fill="#ff7a2e" stroke="#8a3a10"/><ellipse cx="1" cy="-6" rx="7" ry="5.5" fill="#ffe0b0"/><circle cx="-4" cy="-13" r="2.3" fill="#1c1530"/><circle cx="5" cy="-13" r="2.3" fill="#1c1530"/></g>
      <g transform="translate(100 62)"><ellipse cy="-8" rx="9" ry="8.5" fill="#5fcf5a" stroke="#2c6a2a" stroke-width="1.5"/><circle cx="-3" cy="-10" r="1.8" fill="#1c1530"/><circle cx="3" cy="-10" r="1.8" fill="#1c1530"/><path d="M0-17v-4" stroke="#2c6a2a"/><ellipse cx="-3" cy="-21" rx="3" ry="1.5" fill="#6fdc5c"/><ellipse cx="3" cy="-21" rx="3" ry="1.5" fill="#6fdc5c"/></g>
      <text x="60" y="77" font-size="10" font-weight="900" text-anchor="middle" fill="#fff" stroke="#2a1a5a" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">PET SIMULATOR</text>
    </svg>`,
    load: () => import('./pet-simulator/index'),
  },
  {
    id: 'football',
    title: 'Football',
    tagline: 'Lead the Hometown Bolts against 8 rival teams. Drag back to throw a pass to an open receiver, then swipe sideways to juke, swipe up to dive, and hold to charge through tacklers and knock them down. Every win makes your team better.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2a8037"/>
      <g fill="#2f8b3d"><rect y="0" width="120" height="10"/><rect y="20" width="120" height="10"/><rect y="40" width="120" height="10"/><rect y="60" width="120" height="10"/></g>
      <g stroke="#fff" stroke-width="1.5" opacity=".9"><path d="M0 10h120M0 30h120M0 50h120M0 70h120"/></g>
      <rect y="0" width="120" height="8" fill="#8a5a3b"/>
      <path d="M0 44h120" stroke="#ffd400" stroke-width="2"/>
      <g transform="translate(40 30)"><ellipse rx="7" ry="4" fill="#8a5a3b"/><circle r="4.2" fill="#8a5a3b" stroke="#f2d7a6" stroke-width="1"/></g>
      <g transform="translate(82 26)"><ellipse rx="7" ry="4" fill="#8a5a3b"/><circle r="4.2" fill="#8a5a3b" stroke="#f2d7a6" stroke-width="1"/></g>
      <g transform="translate(52 40) rotate(80)"><ellipse rx="7" ry="4" fill="#8a5a3b"/><circle r="4.2" fill="#8a5a3b"/></g>
      <path d="M46 33l-3-4M58 33l3-4M52 30v-5" stroke="#ffc61a" stroke-width="1.6" stroke-linecap="round"/>
      <g transform="translate(60 54)"><circle r="12" fill="rgba(255,170,40,.45)"/><ellipse rx="7.5" ry="4.5" fill="#1d5fd1" stroke="#0b2a66"/><circle r="4.6" fill="#1d5fd1" stroke="#0b2a66"/><path d="M0-4.6v9.2" stroke="#ffc61a" stroke-width="1.4"/><ellipse cx="8" cy="-1" rx="2.6" ry="1.6" fill="#7a3e1d"/></g>
      <g transform="translate(44 62)"><ellipse rx="6.5" ry="4" fill="#1d5fd1"/><circle r="4" fill="#1d5fd1"/></g>
      <g transform="translate(76 62)"><ellipse rx="6.5" ry="4" fill="#1d5fd1"/><circle r="4" fill="#1d5fd1"/></g>
      <text x="60" y="78" font-size="10" font-weight="900" text-anchor="middle" fill="#fff" stroke="#0b2a66" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">FOOTBALL</text>
    </svg>`,
    load: () => import('./football/index'),
  },
  {
    id: 'big-little-life',
    title: 'Big Little Life',
    tagline: 'You\'re a little star watching over someone\'s whole life, from first word to 90th birthday. Walk them anywhere: around the house, out the door and all over a 3D town. At every big moment, you pick what happens, and your choices change the town.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#a9e0f5"/><circle cx="100" cy="16" r="9" fill="#fff3b8"/>
      <path d="M0 52q30-12 62-6t58-4v38H0z" fill="#8ed06a"/><path d="M50 80q2-16 14-22l8 0q-8 8-4 22z" fill="#e6cf9c"/>
      <rect x="56" y="34" width="36" height="24" fill="#ffe27a"/><path d="M51 36l23-17 23 17z" fill="#e0605a"/><rect x="70" y="44" width="9" height="14" rx="1" fill="#7a4a2b"/><rect x="60" y="42" width="7" height="7" fill="#dff4fb" stroke="#fff" stroke-width="1.4"/><rect x="82" y="42" width="7" height="7" fill="#dff4fb" stroke="#fff" stroke-width="1.4"/>
      <rect x="104" y="42" width="4" height="16" fill="#8a5a3a"/><circle cx="106" cy="38" r="10" fill="#ffb3cf"/><circle cx="112" cy="43" r="6" fill="#ffd0e2"/>
      <g transform="translate(18 66)"><rect x="-4.5" y="-6" width="9" height="7" rx="2" fill="#3c7be0"/><rect x="-6" y="-15" width="12" height="10" rx="3" fill="#e0a878"/><path d="M-6.5-11q0-6 6.5-6t6.5 6l-2-2h-9z" fill="#5a3618"/><circle cx="-2" cy="-9.5" r="1" fill="#2b1d12"/><circle cx="2.4" cy="-9.5" r="1" fill="#2b1d12"/></g>
      <g transform="translate(36 67)"><rect x="-6" y="-11" width="12" height="13" rx="3" fill="#f08a3a"/><rect x="-7.5" y="-25" width="15" height="13" rx="4" fill="#e0a878"/><path d="M-8-20q0-8 8-8t8 8l-2.5-2.5h-11z" fill="#5a3618"/><circle cx="-2.6" cy="-18" r="1.3" fill="#2b1d12"/><circle cx="3" cy="-18" r="1.3" fill="#2b1d12"/></g>
      <path d="M34 8l3.6 7.6 8.3 1-6.1 5.7 1.6 8.2-7.4-4-7.4 4 1.6-8.2-6.1-5.7 8.3-1z" fill="#ffd23f" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>
      <text x="60" y="77" font-size="9.4" font-weight="900" text-anchor="middle" fill="#fff" stroke="#4a2f3c" stroke-width="1.4" paint-order="stroke" font-family="sans-serif">BIG LITTLE LIFE</text>
    </svg>`,
    load: () => import('./big-little-life/index'),
  },
  {
    id: 'lifetime',
    title: 'Lifetime',
    tagline: 'You\'re a ghost watching over one guy\'s whole life, and he starts to notice! Flicker the lights or slide a cup, and one day he waves back. Pick his job, send him to bed, buy furniture, make friends, get married and raise kids. Speed time up or slow it down, and watch out for kitchen fires.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#1f6f78"/>
      <rect x="10" y="10" width="100" height="62" rx="4" fill="#d9b382" stroke="#3c2b24" stroke-width="3"/>
      <rect x="84" y="12" width="24" height="26" fill="#e6eef2"/>
      <rect x="16" y="15" width="12" height="24" rx="2" fill="#8b5a3c"/><rect x="18" y="17" width="8" height="5" rx="2" fill="#fff"/><rect x="18" y="26" width="8" height="11" rx="2" fill="#6c8ebf"/>
      <rect x="40" y="13" width="10" height="11" rx="2" fill="#eef2f5" stroke="#9aa6b0"/>
      <ellipse cx="98" cy="26" rx="5" ry="6" fill="#fff" stroke="#a9b4be"/>
      <rect x="44" y="34" width="20" height="8" rx="2" fill="#b07a4a"/>
      <g transform="translate(70 62)"><ellipse rx="6" ry="2" fill="rgba(0,0,0,.2)"/><rect x="-5" y="-16" width="10" height="11" rx="3" fill="#2f80ed"/><rect x="-4" y="-6" width="3" height="6" fill="#2f3b52"/><rect x="1" y="-6" width="3" height="6" fill="#2f3b52"/><circle cy="-21" r="5.5" fill="#f1c27d"/><path d="M-5.6-22a5.6 5.6 0 0 1 11.2 0z" fill="#4a2f1b"/><circle cx="-2" cy="-21" r=".9" fill="#222"/><circle cx="2" cy="-21" r=".9" fill="#222"/></g>
      <g transform="translate(92 54)" opacity=".85"><path d="M-7 8v-12a7 7 0 0 1 14 0v12l-3.5-3-3.5 3-3.5-3z" fill="#fff"/><circle cx="-2.5" cy="-3" r="1.3" fill="#1f6f78"/><circle cx="2.5" cy="-3" r="1.3" fill="#1f6f78"/></g>
      <text x="60" y="78" font-size="10" font-weight="900" text-anchor="middle" fill="#fff" stroke="#123c42" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">LIFETIME</text>
    </svg>`,
    load: () => import('./lifetime/index'),
  },
  {
    id: 'greatest-hits',
    title: 'Greatest Hits',
    tagline: 'The best bits of your most-played games in one! Drive a tank and pick super upgrades like Tanks, hold your Power Core against Zombie Invasion waves, grab Battle weapons from chests, click the Gold Mine like Cookies! Cookies!, buy War soldiers and towers, fight Smashtropolis giant monsters, and turn into one yourself.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="gh-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2060"/><stop offset=".6" stop-color="#6a3a8a"/><stop offset="1" stop-color="#ff8a50"/></linearGradient>
      <radialGradient id="gh-core"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#40c4ff"/><stop offset="1" stop-color="#40c4ff" stop-opacity="0"/></radialGradient></defs>
      <rect width="120" height="80" fill="url(#gh-sky)"/>
      <g fill="#3a2a5a"><rect x="0" y="40" width="14" height="40"/><rect x="16" y="34" width="12" height="46"/><rect x="92" y="30" width="14" height="50"/><rect x="108" y="42" width="12" height="38"/></g>
      <g fill="#ffd26a" opacity=".8"><rect x="3" y="45" width="3" height="3"/><rect x="8" y="51" width="3" height="3"/><rect x="19" y="40" width="3" height="3"/><rect x="95" y="36" width="3" height="3"/><rect x="100" y="44" width="3" height="3"/><rect x="111" y="48" width="3" height="3"/></g>
      <g transform="translate(78 30)"><path d="M-14 26 Q-20 0 -8 -10 Q0 -16 8 -10 Q14 -4 12 10 L16 26Z" fill="#43a047"/><path d="M-8 -10 L-12 -18 L-4 -13 L-2 -22 L3 -13 L8 -18 L8 -10Z" fill="#c5e1a5"/><circle cx="-3" cy="-4" r="2.5" fill="#fff"/><circle cx="5" cy="-4" r="2.5" fill="#fff"/><circle cx="-3" cy="-4" r="1.2" fill="#d50000"/><circle cx="5" cy="-4" r="1.2" fill="#d50000"/><path d="M-4 3 L0 6 L4 3" stroke="#1b5e20" stroke-width="1.5" fill="none"/></g>
      <rect y="62" width="120" height="18" fill="#6d7680"/><path d="M0 71h120" stroke="#ffe082" stroke-width="1.5" stroke-dasharray="7 6"/>
      <circle cx="60" cy="66" r="16" fill="url(#gh-core)"/>
      <g transform="translate(34 64)"><rect x="-13" y="-9" width="26" height="5" fill="#263238"/><rect x="-13" y="4" width="26" height="5" fill="#263238"/><rect x="-12" y="-6" width="24" height="12" rx="3" fill="#3c7be0" stroke="#1a2a4a"/><rect x="0" y="-2" width="16" height="4" fill="#37474f" transform="rotate(-25)"/><circle r="5" fill="#2f5fb0"/></g>
      <g transform="translate(96 66)"><circle r="6" fill="#7cb342"/><circle cx="3" cy="-2" r="1.3" fill="#fff"/><circle cx="3" cy="2" r="1.3" fill="#fff"/></g>
      <g transform="translate(14 68)"><circle r="5" fill="#ba68c8"/></g>
      <g fill="#ffd54f"><circle cx="50" cy="50" r="2.4"/><circle cx="70" cy="46" r="2"/><circle cx="58" cy="42" r="1.6"/></g>
      <text x="60" y="15" font-size="13" font-weight="900" text-anchor="middle" fill="#ffd54f" stroke="#2a1040" stroke-width="2.6" paint-order="stroke" font-family="system-ui, sans-serif" letter-spacing="1">GREATEST <tspan fill="#ff7043">HITS</tspan></text>
    </svg>`,
    load: () => import('./greatest-hits/index'),
  },
  {
    id: 'stack-siege',
    title: 'Castle Wars',
    tagline: 'Build your castle block by block out of wood, stone and iron, put your king inside, then fire cannons, catapults and fire mortars at 12 rival kingdoms. Walls crumble and towers topple for real. Every battle pays gold for bigger land and a bigger castle.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="sg-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4aa8f0"/><stop offset="1" stop-color="#d8f0ff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#sg-sky)"/>
      <path d="M0 62q30-8 60-2t60-2v22H0z" fill="#7ac46a"/><rect y="68" width="120" height="12" fill="#8a5a32"/><rect y="66" width="120" height="3" fill="#5aa83a"/>
      <g fill="#b4b0a8" stroke="#4a4640" stroke-width=".8"><rect x="6" y="38" width="8" height="28"/><rect x="14" y="54" width="8" height="12"/><rect x="30" y="46" width="8" height="20"/><rect x="38" y="46" width="8" height="20"/>
      <rect x="6" y="34" width="2.5" height="4"/><rect x="11.5" y="34" width="2.5" height="4"/><rect x="38" y="42" width="2.5" height="4"/><rect x="43.5" y="42" width="2.5" height="4"/></g>
      <rect x="22" y="58" width="8" height="8" fill="#c8894a" stroke="#6a3a14" stroke-width=".8"/>
      <g transform="translate(26 50)"><ellipse cy="3" rx="3.4" ry="2.6" fill="#3a8ae8"/><circle cy="-1" r="2.6" fill="#ffd8b0"/><path d="M-2 -3l-.3-2.4 1.2 1 1.1-1.6 1.1 1.6 1.2-1-.3 2.4z" fill="#ffd23a"/></g>
      <g transform="translate(42 40) rotate(-25)"><rect x="-2" y="-2" width="8" height="4" fill="#2a2a32"/></g><rect x="38" y="40" width="7" height="4" fill="#7a4a22"/>
      <path d="M10 34v-10" stroke="#6a4a2a" stroke-width="1"/><path d="M10 24l7 2-7 3z" fill="#3a8ae8"/>
      <g fill="#b4b0a8" stroke="#4a4640" stroke-width=".8"><rect x="96" y="42" width="8" height="24" transform="rotate(14 100 66)"/><rect x="104" y="50" width="8" height="16"/><rect x="82" y="56" width="8" height="10"/></g>
      <g fill="#c8894a" stroke="#6a3a14" stroke-width=".6"><rect x="90" y="30" width="5" height="5" transform="rotate(30 92 32)"/><rect x="100" y="22" width="4" height="4" transform="rotate(-20 102 24)"/></g>
      <path d="M48 36q20-26 44-4" stroke="#fff" stroke-width="1.2" stroke-dasharray="2 2.5" fill="none"/>
      <circle cx="92" cy="32" r="6" fill="#fff0a0" opacity=".8"/><circle cx="92" cy="32" r="2.6" fill="#1a1a22"/>
      <text x="60" y="14" font-size="12" font-weight="900" text-anchor="middle" fill="#ffd23a" stroke="#3a1a00" stroke-width="2.4" paint-order="stroke" font-family="sans-serif">CASTLE WARS</text>
    </svg>`,
    load: () => import('./stack-siege/index'),
  },
  {
    id: 'tidebound',
    title: 'Tidebound',
    tagline: 'A treasure-hunting pirate sandbox for up to 8. Crew the Second Chance, follow treasure maps to the X, dig up new sails, flags and keepsakes to paint your ship, fish, race barrels, sink ghost ships, and take on the Drowned Lantern whenever you dare.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="tb-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3a7a"/><stop offset=".55" stop-color="#e88a62"/><stop offset="1" stop-color="#ffc878"/></linearGradient>
      <linearGradient id="tb-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2aa8b8"/><stop offset="1" stop-color="#0b3a5a"/></linearGradient>
      <radialGradient id="tb-glow"><stop offset="0" stop-color="#8affd0"/><stop offset="1" stop-color="#8affd0" stop-opacity="0"/></radialGradient></defs>
      <rect width="120" height="80" fill="url(#tb-sky)"/>
      <circle cx="94" cy="44" r="9" fill="#fff0c0" opacity=".9"/>
      <path d="M78 46q8-16 20-10t18 10z" fill="#1c3a3c"/>
      <circle cx="92" cy="38" r="9" fill="url(#tb-glow)"/>
      <rect x="90" y="30" width="4" height="10" fill="#e8e8e0"/><rect x="90" y="33" width="4" height="2" fill="#c03a30"/><rect x="89.5" y="28" width="5" height="3" fill="#8affd0"/>
      <rect y="46" width="120" height="34" fill="url(#tb-sea)"/>
      <path d="M0 52q10-3 20 0t20 0 20 0 20 0 20 0 20 0" stroke="#bff4ff" stroke-width="1" fill="none" opacity=".7"/>
      <path d="M0 64q10-3 20 0t20 0 20 0 20 0 20 0 20 0" stroke="#bff4ff" stroke-width="1" fill="none" opacity=".5"/>
      <path d="M22 56h44l-6 9H30z" fill="#6b4226" stroke="#2a1606" stroke-width="1.2"/><path d="M24 57h40" stroke="#2a6f8a" stroke-width="1.6"/>
      <path d="M42 56V20M54 56V27" stroke="#4a2e18" stroke-width="1.6"/>
      <path d="M32 23q10 6 20 0v22q-10 4-20 0z" fill="#efe2c4" stroke="#7a5a30" stroke-width="1"/>
      <path d="M48 30q8 5 14 0v16q-7 3-14 0z" fill="#efe2c4" stroke="#7a5a30" stroke-width="1"/>
      <path d="M42 28l2 5 5 1-5 1-2 5-2-5-5-1 5-1z" fill="#ffbe46"/>
      <path d="M42 20l7 2-7 2z" fill="#2a6f8a"/>
      <text x="60" y="14" font-size="13" font-weight="900" text-anchor="middle" fill="#ffe2a0" stroke="#0a1a22" stroke-width="2.6" paint-order="stroke" font-family="Georgia, serif" letter-spacing="1.5">TIDEBOUND</text>
    </svg>`,
    load: () => import('./tidebound/index'),
  },
  {
    id: 'endless-library',
    title: 'The Endless Library',
    tagline: 'Write the story while you play it! Up to 8 Inkwardens fill in each book\'s blanks together (ride rubber ducks or baby dragons? rain shooting stars or hearts? what is the villain scared of?) and the book becomes what you wrote. Then surprise blanks pop up mid-adventure: "all of a sudden, everyone shrank!" Free the trapped story folk, beat the boss, and hear Quill read your story back. Plus Hearthpage Gardens and clock-free Story Night.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="el-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1e5a"/><stop offset=".6" stop-color="#8a5aa0"/><stop offset="1" stop-color="#f0c890"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#el-sky)"/>
      <g fill="#3a2412"><rect x="0" y="10" width="16" height="70"/><rect x="104" y="10" width="16" height="70"/></g>
      <g><rect x="2" y="14" width="3" height="9" fill="#8a2a2a"/><rect x="6" y="15" width="3" height="8" fill="#2a4a8a"/><rect x="10" y="13" width="3" height="10" fill="#2a6a3a"/><rect x="2" y="30" width="3" height="9" fill="#a8743a"/><rect x="6" y="29" width="4" height="10" fill="#6a3a8a"/><rect x="11" y="31" width="3" height="8" fill="#8a2a2a"/><rect x="106" y="14" width="3" height="9" fill="#2a6a3a"/><rect x="110" y="13" width="4" height="10" fill="#a83a5a"/><rect x="115" y="15" width="3" height="8" fill="#2a4a8a"/><rect x="106" y="30" width="4" height="9" fill="#8a2a2a"/><rect x="111" y="31" width="3" height="8" fill="#a8743a"/></g>
      <path d="M0 64h120v16H0z" fill="#6a4a30"/>
      <ellipse cx="60" cy="68" rx="30" ry="5" fill="none" stroke="#f2b544" stroke-width="1.2"/>
      <g transform="translate(60 40)"><path d="M-2 0 L-30 -4 L-30 18 L-2 22Z" fill="#f6f1e2" stroke="#a8743a" stroke-width="1.2"/><path d="M2 0 L30 -4 L30 18 L2 22Z" fill="#f6f1e2" stroke="#a8743a" stroke-width="1.2"/>
        <path d="M-28 6 L-20 -1 L-14 8 L-8 2 L-4 10 L-4 19 L-28 15Z" fill="#c86a3a"/><circle cx="-22" cy="3" r="2" fill="#ffd23a"/>
        <path d="M4 8 L12 0 L18 6 L24 -1 L28 6 L28 16 L4 19Z" fill="#e8f0fa"/><rect x="14" y="4" width="3" height="8" fill="#8ac0f0"/><path d="M13 4 L15.5 0 L18 4Z" fill="#4a6ab8"/>
        <path d="M-2 0 L2 0 L2 22 L-2 22Z" fill="#a8743a"/></g>
      <g transform="translate(60 52)" fill="#ffe6a0" opacity=".55"><path d="M-30 0 L30 0 L22 -30 L-22 -30Z"/></g>
      <g transform="translate(28 60)"><path d="M-6 6 Q0 -10 6 6Z" fill="#3a4a7a"/><circle cy="-6" r="5" fill="#a88a64"/><circle cx="-2" cy="-6.5" r="1.8" fill="#fff"/><circle cx="2" cy="-6.5" r="1.8" fill="#fff"/><circle cx="-2" cy="-6.5" r=".9" fill="#c8841a"/><circle cx="2" cy="-6.5" r=".9" fill="#c8841a"/><path d="M-1 -4 L0 -2 L1 -4Z" fill="#e8a03a"/></g>
      <g transform="translate(92 60)"><path d="M-6 6 Q-6 -6 0 -8 Q6 -6 6 6Z" fill="#14141e"/><circle cx="-2" cy="-1" r="1.6" fill="#fff"/><circle cx="2" cy="-1" r="1.6" fill="#fff"/></g>
      <g fill="#f6f1e2"><rect x="40" y="10" width="6" height="8" transform="rotate(-20 43 14)"/><rect x="76" y="6" width="6" height="8" transform="rotate(25 79 10)"/><rect x="88" y="22" width="5" height="7" transform="rotate(-10 90 25)"/></g>
      <text x="60" y="14" font-size="11" font-weight="900" text-anchor="middle" fill="#f2b544" stroke="#2a1410" stroke-width="2.6" paint-order="stroke" font-family="Georgia, serif">THE ENDLESS LIBRARY</text>
    </svg>`,
    load: () => import('./endless-library/index'),
  },
  {
    id: 'eight-crowns',
    title: 'Eight Crowns',
    tagline: 'The Crown of Aldermere shattered into eight pieces, one for each heir. Find the shards in Thornwood, rebuild your town in peace seasons, hold the Crown Altar against the Hollow King\'s iron golems in war, win feast-night party games and vote in the council. Up to 8 friends. Who is the Hollow King, really?',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="ec-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1240"/><stop offset=".6" stop-color="#5a3a7a"/><stop offset="1" stop-color="#e08a5a"/></linearGradient>
      <radialGradient id="ec-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2b0" stop-opacity=".9"/><stop offset="1" stop-color="#fff2b0" stop-opacity="0"/></radialGradient></defs>
      <rect width="120" height="80" fill="url(#ec-sky)"/>
      <g fill="#fff"><circle cx="12" cy="8" r=".8"/><circle cx="40" cy="5" r=".7"/><circle cx="104" cy="9" r=".9"/><circle cx="84" cy="4" r=".6"/></g>
      <g fill="#2a1a3a"><path d="M0 62 L10 44 L14 50 L22 36 L30 52 L40 46 L48 60Z"/><path d="M74 60 L86 30 L90 38 L96 22 L102 40 L108 34 L120 56 L120 62Z"/></g>
      <rect y="60" width="120" height="20" fill="#3a5a34"/>
      <g fill="#cfc4b0"><rect x="34" y="48" width="52" height="14"/><rect x="30" y="40" width="8" height="22"/><rect x="82" y="40" width="8" height="22"/><rect x="54" y="36" width="12" height="26"/></g>
      <g fill="#3a5a9a"><path d="M29 40 L34 32 L39 40Z"/><path d="M81 40 L86 32 L91 40Z"/><path d="M53 36 L60 26 L67 36Z"/></g>
      <rect x="57" y="52" width="6" height="10" rx="3" fill="#4a2a1a"/>
      <circle cx="60" cy="24" r="20" fill="url(#ec-glow)"/>
      <g transform="translate(60 24)">
        <path d="M-15 6 L-15 -4 L-9 1 L-4 -8 L-1 -2" fill="#f2c45a" stroke="#8a5410" stroke-width="1"/>
        <path d="M2 -3 L5 -8 L9 1 L15 -4 L15 6 L3 6Z" fill="#f2c45a" stroke="#8a5410" stroke-width="1" transform="rotate(12) translate(2 -2)"/>
        <rect x="-15" y="4" width="14" height="4" fill="#d8a030"/>
      </g>
      <g><path d="M30 22 l3 -4 3 4 -3 4z" fill="#ff5040"/><path d="M88 20 l3 -4 3 4 -3 4z" fill="#6aa8ff"/><path d="M22 34 l2.5 -3.5 2.5 3.5 -2.5 3.5z" fill="#6aff7a"/><path d="M96 34 l2.5 -3.5 2.5 3.5 -2.5 3.5z" fill="#c080ff"/><path d="M42 10 l2.5 -3.5 2.5 3.5 -2.5 3.5z" fill="#ffd860"/><path d="M74 8 l2.5 -3.5 2.5 3.5 -2.5 3.5z" fill="#50fff0"/><path d="M14 24 l2 -3 2 3 -2 3z" fill="#fff6d0"/><path d="M104 26 l2 -3 2 3 -2 3z" fill="#b8d0ff"/></g>
      <text x="60" y="75" font-size="11" font-weight="900" text-anchor="middle" fill="#f2c45a" stroke="#2a1606" stroke-width="2.5" paint-order="stroke" font-family="Georgia, serif" letter-spacing="1">EIGHT CROWNS</text>
    </svg>`,
    load: () => import('./eight-crowns/index'),
  },
  {
    id: 'arcadia-drift',
    title: 'Arcadia Drift',
    tagline: 'Every forgotten game lives on in a hidden arcade, and every cabinet is a different game. Up to 8 friends: dig Blockdeep Caverns, climb the side-scrolling Glitch Tower, trap worms as neon serpents, then save the Glitch Heart in Milo\'s unfinished brick breaker. No clocks, nobody is ever out.',
    art: ARCADIA_DRIFT_ART,
    load: () => import('./arcadia-drift/index'),
  },
  {
    id: 'mythmash',
    title: 'Mythmash Academy',
    tagline: 'A floating school where every tower is a different game! Get sorted into a house and win the House Cup: smash golems, race through rings, catch runaway critters, guard the Golden Egg, play Spell Ball, hunt gears, keep the beat and pop targets. Plus a story: the Jade Ruins, the Grand Tourney and Vesper. Up to 8 players.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="mm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a90e0"/><stop offset=".6" stop-color="#a8d4ff"/><stop offset="1" stop-color="#ffe8c8"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#mm-sky)"/>
      <g fill="#fff" opacity=".9"><ellipse cx="18" cy="70" rx="22" ry="7"/><ellipse cx="100" cy="72" rx="26" ry="8"/><ellipse cx="60" cy="76" rx="30" ry="6"/></g>
      <path d="M22 50h76l-10 14q-28 10-56 0z" fill="#8a7a6a"/><path d="M22 50h76v3H22z" fill="#6dbb4a"/>
      <g stroke="#3a2a1a" stroke-width=".8"><rect x="30" y="28" width="9" height="22" fill="#e8dcc4"/><path d="M28 28l6.5-12 6.5 12z" fill="#4a8cff"/>
      <rect x="81" y="28" width="9" height="22" fill="#e8dcc4"/><path d="M79 28l6.5-12 6.5 12z" fill="#a96bff"/>
      <rect x="52" y="20" width="16" height="30" fill="#e8dcc4"/><path d="M50 20l10-16 10 16z" fill="#f2b544"/>
      <rect x="42" y="34" width="7" height="16" fill="#e8dcc4"/><path d="M41 34l4.5-8 4.5 8z" fill="#3fcf6a"/>
      <rect x="71" y="34" width="7" height="16" fill="#e8dcc4"/><path d="M70 34l4.5-8 4.5 8z" fill="#ff6fb0"/></g>
      <path d="M57 50v-8a3 3 0 0 1 6 0v8z" fill="#6a4422"/>
      <path d="M60 30l3 5-3 5-3-5z" fill="#7ae8ff" stroke="#2a8ac8" stroke-width=".6"/>
      <g fill="#ffd88a"><rect x="33" y="34" width="3" height="4"/><rect x="84" y="34" width="3" height="4"/><rect x="58" y="26" width="4" height="5"/></g>
      <text x="60" y="13" font-size="10.5" font-weight="900" text-anchor="middle" fill="#fff" stroke="#3a1f6a" stroke-width="2.2" paint-order="stroke" font-family="Georgia, serif">MYTHMASH</text>
    </svg>`,
    load: () => import('./mythmash/index'),
  },
  {
    id: 'plaque-invader',
    title: 'Plaque Invader',
    tagline: 'One player is the toothbrush, everyone else is plaque trying to give the tooth 4 cavities. Click the glowing weak spots to scrub plaque off (it\'s back in 10 seconds) and brush the tooth for a 10 second shield. Play with friends or against bots.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#5a1422"/>
      <path d="M0 66q15-8 30 0t30 0 30 0 30 0v14H0z" fill="#e07a8c"/>
      <path d="M38 70c-3-14-3-34-2-42 1-9 11-11 16-6 5-4 11-4 14 0 5-5 15-3 16 6 1 8 1 28-2 42z" fill="#fffaf0" stroke="#b9a98a" stroke-width="2"/>
      <circle cx="52" cy="40" r="7" fill="#2a1608"/><circle cx="68" cy="52" r="7" fill="none" stroke="#7ad8ff" stroke-width="2.5"/><circle cx="68" cy="52" r="7" fill="#7ad8ff" opacity=".3"/>
      <g transform="translate(22 30)"><circle r="11" fill="#c8d84a" stroke="#4a5a10" stroke-width="1.5"/><circle cx="-3.5" cy="-2" r="2.6" fill="#fff"/><circle cx="3.5" cy="-2" r="2.6" fill="#fff"/><circle cx="-3" cy="-1.5" r="1.2"/><circle cx="4" cy="-1.5" r="1.2"/><path d="M-6-6l4 2M6-6l-4 2" stroke="#1a1a08" stroke-width="1.4"/><circle cx="5" cy="6" r="2.4" fill="#ff3a6a" stroke="#fff3a0"/><circle cx="-6" cy="5" r="2.4" fill="#ff3a6a" stroke="#fff3a0"/></g>
      <g transform="translate(96 46)"><circle r="10" fill="#e0b83a" stroke="#5a4a10" stroke-width="1.5"/><circle cx="-3" cy="-2" r="2.4" fill="#fff"/><circle cx="3" cy="-2" r="2.4" fill="#fff"/><circle cx="-3" cy="-1.5" r="1.1"/><circle cx="3.5" cy="-1.5" r="1.1"/><circle cx="-4" cy="5" r="2.2" fill="#ff3a6a" stroke="#fff3a0"/></g>
      <g transform="translate(84 18) rotate(-30)"><rect x="8" y="-4" width="40" height="8" rx="4" fill="#3aa0e8" stroke="#1a5a90" stroke-width="1.2"/><rect x="-14" y="-5" width="26" height="10" rx="3" fill="#3aa0e8" stroke="#1a5a90" stroke-width="1.2"/><g fill="#fff"><rect x="-12" y="-15" width="3" height="10"/><rect x="-7" y="-15" width="3" height="10"/><rect x="-2" y="-15" width="3" height="10"/><rect x="3" y="-15" width="3" height="10"/><rect x="8" y="-15" width="3" height="10"/></g></g>
      <text x="60" y="13" font-size="11" font-weight="900" text-anchor="middle" fill="#9fe0ff" stroke="#0a3a60" stroke-width="2" paint-order="stroke" font-family="sans-serif">PLAQUE INVADER</text>
    </svg>`,
    load: () => import('./plaque-invader/index'),
  },
  {
    id: 'popcorn',
    title: 'P.C.',
    tagline: 'You\'re a popcorn kernel on a hot pan! The butter in the middle shoots everywhere. Pick Shield, Throw or Heal, play with real people who join and bots who fill in, and survive Butter, Salt, Fire and Microwave without popping.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#3b3632"/>
      <circle cx="60" cy="44" r="40" fill="#4a4540"/><circle cx="60" cy="44" r="28" fill="none" stroke="#5a554f" stroke-width="2"/>
      <rect x="44" y="4" width="32" height="12" fill="#ffd84a"/><rect x="44" y="4" width="32" height="3" fill="#fff0a0"/><ellipse cx="60" cy="17" rx="20" ry="3" fill="#ffd84a"/>
      <g fill="#ffd84a"><ellipse cx="38" cy="34" rx="4" ry="3"/><ellipse cx="84" cy="40" rx="4" ry="3"/><ellipse cx="66" cy="28" rx="3.5" ry="2.8"/></g>
      <g transform="translate(58 54)"><path d="M0 14C-12 6-13-9 0-11 13-9 12 6 0 14z" fill="#f0a01e" stroke="#6a3a08" stroke-width="1.6"/><path d="M0 14q-5-3-3-6 3 2 6 0 2 3-3 6z" fill="#fff1c4"/><circle cx="-4" cy="-2" r="3" fill="#fff"/><circle cx="4" cy="-2" r="3" fill="#fff"/><circle cx="-3.5" cy="-2.6" r="1.5" fill="#2a1606"/><circle cx="4.5" cy="-2.6" r="1.5" fill="#2a1606"/><path d="M-3 4q3 3 6 0" stroke="#2a1606" stroke-width="1.3" fill="none"/></g>
      <circle cx="58" cy="54" r="20" fill="none" stroke="#7ad8ff" stroke-width="2" opacity=".8"/>
      <g transform="translate(96 64)" fill="#fffaf0"><circle r="7"/><circle cx="-6" cy="-4" r="5"/><circle cx="6" cy="-4" r="5"/><circle cy="-8" r="5"/></g>
      <g transform="translate(20 66)" fill="#fffaf0"><circle r="5"/><circle cx="-4" cy="-3" r="4"/><circle cx="4" cy="-3" r="4"/></g>
      <text x="22" y="22" font-size="17" font-weight="900" text-anchor="middle" fill="#ffd84a" stroke="#a2470e" stroke-width="1.8" paint-order="stroke" font-family="sans-serif">P.C.</text>
    </svg>`,
    load: () => import('./popcorn/index'),
  },
  {
    id: 'mine',
    title: 'Mine',
    tagline: 'Step into one of 3 portals to start a round with whoever is in it. Dig through a 300 × 300 block map full of ore, sell it for blocks, pickaxes, swords, bows, armor and TNT, and fight to be the last one standing. The map shrinks every 5 minutes. Knocked out? Grab a soda or chips from the vending machine and watch the round on TV (Shift steals the remote).',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fc8ff"/>
      <rect y="30" width="120" height="6" fill="#5fae3e"/><rect y="36" width="120" height="10" fill="#8a5a36"/><rect y="46" width="120" height="34" fill="#8b8f96"/>
      <g fill="#6f737a"><rect x="8" y="52" width="6" height="3"/><rect x="40" y="66" width="7" height="3"/><rect x="92" y="58" width="6" height="3"/><rect x="70" y="72" width="8" height="3"/></g>
      <g><rect x="18" y="60" width="6" height="6" fill="#4ee0d8"/><rect x="24" y="66" width="5" height="5" fill="#4ee0d8"/><rect x="100" y="68" width="6" height="6" fill="#e0244a"/><rect x="56" y="54" width="5" height="5" fill="#ffd23a"/><rect x="61" y="58" width="5" height="5" fill="#ffd23a"/><rect x="80" y="48" width="5" height="5" fill="#2b2b2b"/></g>
      <path d="M34 46h14v34H34z" fill="#3a2a1a" opacity=".55"/>
      <g transform="translate(90 26)"><rect x="-6" y="-14" width="3" height="16" fill="#2a1a40"/><rect x="9" y="-14" width="3" height="16" fill="#2a1a40"/><rect x="-6" y="-16" width="18" height="3" fill="#2a1a40"/><rect x="-3" y="-13" width="12" height="14" fill="#b070ff" opacity=".75"/></g>
      <g transform="translate(30 20) rotate(-35)"><rect x="-1.5" y="-2" width="3" height="20" fill="#6b4a2a"/><path d="M-11 -1q11-8 22 0l-2 2q-9-5-18 0z" fill="#5fe8e0" stroke="#1c4a48" stroke-width=".8"/></g>
      <text x="60" y="18" font-size="16" font-weight="900" text-anchor="middle" fill="#ffb23a" stroke="#3a1a06" stroke-width="2.6" paint-order="stroke" font-family="sans-serif">MINE</text>
    </svg>`,
    load: () => import('./mine/index'),
  },
  {
    id: 'miners-go',
    title: 'Miners Go',
    tagline: 'Place TNT on the mine wall, take its string to the starter and BOOM! Carry the rocks to the right ore line (stone, iron, copper, gold, diamond, ruby, topaz, uranium), process and polish them, build museum statues, buy deeper mines and try to reach a 1 with 100 zeros.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#c9a26b"/>
      <path d="M0 0h120v30q-10 4-20 0t-20 2-20-2-20 2-20-2-20 0z" fill="#7a5a3a"/>
      <g fill="#ffd23f"><circle cx="14" cy="10" r="2"/><circle cx="88" cy="16" r="2"/></g><circle cx="40" cy="8" r="2" fill="#4aa8ff"/><circle cx="104" cy="6" r="2" fill="#8aff4a"/><circle cx="66" cy="20" r="2" fill="#ff3a5c"/>
      <path d="M22 32q2-16 12-17 10 1 12 17z" fill="#20160e"/>
      <g stroke="#1e1a12" stroke-width="1"><rect x="28" y="20" width="4" height="12" rx="1" fill="#e8302a"/><rect x="33" y="20" width="4" height="12" rx="1" fill="#e8302a"/></g>
      <path d="M35 20q8-6 20 4t22 18" stroke="#f4ead0" stroke-width="1.6" fill="none"/>
      <circle cx="44" cy="17" r="3" fill="#ffdf4a"/><circle cx="44" cy="17" r="6" fill="#ff8a22" opacity=".35"/>
      <g stroke="#1e1a12" stroke-width="1"><rect x="74" y="42" width="14" height="8" rx="1" fill="#7a4e24"/><rect x="79" y="34" width="4" height="8" fill="#555"/><rect x="75" y="32" width="12" height="3" rx="1" fill="#e8302a"/></g>
      <rect x="6" y="60" width="74" height="8" rx="3" fill="#3a3a40"/>
      <g stroke="#1e1a12" stroke-width="1"><path d="M2 54h16l-4 10H6z" fill="#ef8a3c"/><rect x="30" y="52" width="12" height="7" rx="2" fill="#5a9ad8"/><rect x="52" y="52" width="12" height="7" rx="2" fill="#f0d060"/></g>
      <path d="M18 62l4-3h6l2 3-6 3z" fill="#ef8a3c" stroke="#1e1a12" stroke-width=".8"/><path d="M66 62l4-3h6l3 3-5 4z" fill="#ffd23f" stroke="#1e1a12" stroke-width=".8"/>
      <g transform="translate(100 66)" stroke="#1e1a12" stroke-width="1"><rect x="-5" y="-8" width="4" height="8" fill="#3a3a5a"/><rect x="1" y="-8" width="4" height="8" fill="#3a3a5a"/><rect x="-6" y="-19" width="12" height="12" rx="3" fill="#3a7ad8"/><circle cy="-24" r="6" fill="#f1c9a0"/><path d="M-7-26a7 7 0 0 1 14 0z" fill="#ffcc22"/><path d="M-5-34l3 3 3-2 3 2" fill="none"/><path d="M-7-38l4-4 5 3 4-2 3 4-6 3z" fill="#9a9aa0"/><circle cx="-2" cy="-40" r="1.6" fill="#7ee8ff"/></g>
      <text x="100" y="76" font-size="6" font-weight="900" text-anchor="middle" fill="#2a8a2a" font-family="sans-serif">$$$</text>
    </svg>`,
    load: () => import('./miners-go/index'),
  },
  {
    id: 'boing-up',
    title: 'Boing Up!',
    tagline: 'Bounce up and up forever as your own blocky character! Hop across grassy, moving, jelly and crumbly platforms, hit springs, grab rocket boots and bubble shields, bop the buzzing Grumbugs, and see how high you can go.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="busky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a6a"/><stop offset=".5" stop-color="#8fd3ff"/><stop offset="1" stop-color="#d6f1ff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#busky)"/>
      <g fill="#fff" opacity=".85"><circle cx="18" cy="20" r="7"/><circle cx="27" cy="17" r="8"/><circle cx="36" cy="21" r="6"/><circle cx="94" cy="54" r="6"/><circle cx="102" cy="51" r="7"/></g>
      <rect x="8" y="68" width="34" height="7" rx="3" fill="#8a5a2b"/><rect x="8" y="66" width="34" height="4" rx="2" fill="#5ec44a"/>
      <rect x="74" y="36" width="32" height="7" rx="3.5" fill="#2f6fd0"/>
      <ellipse cx="34" cy="40" rx="14" ry="4" fill="#ff6fb5"/>
      <rect x="82" y="68" width="28" height="6" rx="2" fill="#c9a06a"/><path d="M90 68l2 3-2 3M101 68l-2 3 2 3" stroke="#7a5530" fill="none"/>
      <path d="M50 12l1.6 3.4 3.7.4-2.8 2.5.8 3.7-3.3-1.9-3.3 1.9.8-3.7-2.8-2.5 3.7-.4z" fill="#ffe14a" stroke="#c9971a" stroke-width=".6"/>
      <g transform="translate(82 18)"><circle r="6" fill="#7b45c9"/><circle cx="-2" cy="0" r="1.8" fill="#fff"/><circle cx="2" cy="0" r="1.8" fill="#fff"/><ellipse cx="-5" cy="-5" rx="4" ry="2" fill="#e6f5ff" opacity=".9"/><ellipse cx="5" cy="-5" rx="4" ry="2" fill="#e6f5ff" opacity=".9"/></g>
      <g transform="translate(60 20) scale(.42)">
        <path d="M27 50 L-2 22" stroke="#e0443c" stroke-width="10" stroke-linecap="round"/><path d="M73 50 L102 22" stroke="#e0443c" stroke-width="10" stroke-linecap="round"/>
        <rect x="38" y="74" width="10" height="36" fill="#2c3e66"/><rect x="52" y="74" width="10" height="36" fill="#2c3e66"/>
        <rect x="36" y="110" width="14" height="6" rx="2" fill="#3a3f4a"/><rect x="51" y="110" width="14" height="6" rx="2" fill="#3a3f4a"/>
        <rect x="32" y="44" width="36" height="32" rx="2" fill="#e0443c"/>
        <rect x="34" y="14" width="32" height="30" rx="3" fill="#f2c9a0"/>
        <rect x="41" y="26" width="5" height="5" fill="#222"/><rect x="54" y="26" width="5" height="5" fill="#222"/>
        <path d="M44 36 Q50 41 56 36" stroke="#a0724a" stroke-width="2" fill="none"/>
        <path d="M31 20 L31 12 Q34 4 40 9 Q44 2 50 8 Q55 1 60 8 Q66 3 69 12 L69 20 Q66 15 63 18 Q60 13 56 16 Q52 11 48 15 Q44 11 40 16 Q36 13 34 18 Z" fill="#5a3618"/>
      </g>
    </svg>`,
    load: () => import('./boing-up/index'),
  },
  {
    id: 'diamond-mine',
    title: 'Diamond Mine',
    tagline: 'You know a secret spot in the mine where the diamonds never run out! Sell them without looking suspicious, block the curious miners and fight off the angry ones. Then buy your way out and build a tiny kingdom with walls, townspeople, mines, pipes, a refinery and troops.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><radialGradient id="dmi-g" cx=".68" cy=".5" r=".6"><stop offset="0" stop-color="#3aa8d8"/><stop offset=".5" stop-color="#2a3a5a"/><stop offset="1" stop-color="#1a1424"/></radialGradient></defs>
      <rect width="120" height="80" fill="url(#dmi-g)"/>
      <path d="M0 0h120v10l-9 7-12-5-13 8-16-7-14 6-15-5-12 9-14-4L0 26z" fill="#4a3c3a"/><path d="M0 80h120V67l-16-4-20 3-22-3-24 4-20-4-18 5z" fill="#5d4a40"/>
      <g><path d="M70 66V44l9-13 9 13v22z" fill="#8ff4ff"/><path d="M79 31l9 13v22h-9z" fill="#3cb8e8"/><path d="M92 66V52l6-10 6 10v14z" fill="#a8f8ff"/><path d="M98 42l6 10v14h-6z" fill="#4ac0ec"/><path d="M59 66V55l5-8 5 8v11z" fill="#a8f8ff"/><path d="M64 47l5 8v11h-5z" fill="#4ac0ec"/><path d="M73 46l3-5v20h-3z" fill="#fff" opacity=".7"/></g>
      <path d="M94 24l1.500 4.500 4.500 1.500-4.500 1.500-1.500 4.500-1.500-4.500-4.500-1.500 4.500-1.500zM62 30l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="#fff"/>
      <g transform="translate(35 67)"><rect x="-7" y="-13" width="6" height="13" fill="#2c3e66"/><rect x="1" y="-13" width="6" height="13" fill="#2c3e66"/><rect x="-8" y="-28" width="16" height="16" rx="2" fill="#e0443c"/><rect x="-9" y="-45" width="18" height="17" rx="3" fill="#f2c9a0"/><rect x="-1" y="-39" width="3" height="4" fill="#241a26"/><rect x="5" y="-39" width="3" height="4" fill="#241a26"/><path d="M0-32q3 2 6 0" stroke="#a0724a" stroke-width="1.300" fill="none"/><path d="M-10-42q0-9 10-9t10 9z" fill="#e8b83a"/><rect x="-11" y="-43" width="22" height="2.500" rx="1" fill="#b88a1a"/><circle cx="6" cy="-46" r="2.600" fill="#fffbd0"/><g transform="translate(11 -20) rotate(38)"><rect x="-1.500" y="-20" width="3" height="25" rx="1" fill="#8a5a2b"/><path d="M-11-14Q0-25 11-14" stroke="#c8d0dc" stroke-width="4" fill="none" stroke-linecap="round"/></g></g>
      <text x="60" y="76.500" font-size="10.500" font-weight="900" text-anchor="middle" fill="#fff" stroke="#17445e" stroke-width="2.800" paint-order="stroke" font-family="sans-serif">DIAMOND MINE</text>
    </svg>`,
    load: () => import('./diamond-mine/index'),
  },
  {
    id: 'build-royale',
    title: 'Build Royale',
    tagline: 'Surf until a huge wave throws you over a big island, parachute down, and find guns, swords, bombs and rockets. Build walls, floors, ramps and cones, cut doors in them, slide, and climb ledges. Press 1 to 5 to switch what you\'re holding. Stay ahead of the tsunami and be the last one standing against friends and bots, or pick 9 vs 1 in the lobby: a whole team against one powerful player.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="ri-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b8fe0"/><stop offset="1" stop-color="#d5f0fb"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#ri-sky)"/>
      <rect y="58" width="120" height="22" fill="#35a5dc"/>
      <path d="M8 64q10-10 24-10l14-16 8-3 9 5 13 14q22 0 34 10-50 12-102 0z" fill="#74b84e"/><path d="M8 64q50 12 102 0l-4 5q-46 9-94 0z" fill="#f2dea4"/><path d="M46 38l8-3 9 5 5 6-9-2-6 4-5-5-7 3z" fill="#f4f9fc"/>
      <g transform="translate(26 58)"><rect x="-6" y="-7" width="12" height="8" fill="#d97b5b"/><rect x="-7" y="-9" width="14" height="2.4" fill="#4c5560"/><rect x="-2" y="-4" width="4" height="5" fill="#33251c"/></g>
      <g fill="#3f9444"><circle cx="84" cy="54" r="5"/><circle cx="91" cy="56" r="4"/></g>
      <path d="M120 6q-26-6-32 10-3 9 4 14-3-11 6-13 8 0 7 12-2 22-21 33h36z" fill="#1f7fc0"/><path d="M120 6q-26-6-32 10-3 9 4 14-3-11 6-13 6-8 22-6z" fill="#fff"/><path d="M112 20q0 24-14 42h5q14-18 13-42z" fill="#8fe0f2" opacity=".7"/>
      <g transform="translate(24 24) rotate(-14)"><ellipse cx="0" cy="13" rx="15" ry="2.600" fill="#ffd34d" stroke="#8a5a10" stroke-width=".8"/><path d="M-3 12l1-7h4l2 7" stroke="#2c4a9a" stroke-width="3" fill="none"/><rect x="-3.500" y="-2" width="7" height="8" rx="2.500" fill="#3f9dff"/><path d="M-3 0l-7-3M3 0l7-4" stroke="#f2c9a0" stroke-width="2.600" stroke-linecap="round"/><circle cy="-6" r="4.400" fill="#f2c9a0"/><path d="M-4.600-6.500a4.600 4.600 0 0 1 9.200 0z" fill="#5a3618"/></g>
      <g transform="translate(66 24)"><path d="M-13-5L-2 15M13-5L2 15M-4-5L-1 9M4-5L1 9" stroke="#fff" stroke-width=".7"/><path d="M-14-5a14 13 0 0 1 28 0z" fill="#ff6a5a"/><path d="M-5-5q0-9 5-13 5 4 5 13z" fill="#fff"/><circle cy="12" r="4.4" fill="#f2c9a0"/><path d="M-4.6 11.500a4.600 4.600 0 0 1 9.200 0z" fill="#5a3618"/><rect x="-3.500" y="16" width="7" height="6" rx="2.500" fill="#e0443c"/><path d="M2 18h11v2.600H7l-1 3H4z" fill="#23262b"/></g>
      <text x="60" y="76" font-size="10.500" font-weight="900" text-anchor="middle" fill="#fff" stroke="#1c4f8c" stroke-width="2.800" paint-order="stroke" font-family="sans-serif">BUILD ROYALE</text>
    </svg>`,
    load: () => import('./build-royale/index'),
  },
  {
    id: 'battle',
    title: 'Battle',
    tagline: 'Join a fight on one of 20 maps! You start with nothing: grab swords, guns, crossbows, flamethrowers, bazookas and rocket launchers off the ground or out of chests. One kind of ammo for everything. Last one standing wins. Play as your own character against friends and bots.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="bt-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a90d9"/><stop offset="1" stop-color="#cfe8ff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#bt-sky)"/>
      <path d="M0 56q30-6 60 0t60 0v24H0z" fill="#6fae4f"/>
      <circle cx="96" cy="16" r="40" fill="none" stroke="#9a3aff" stroke-width="3" opacity=".45"/>
      <g transform="translate(46 50)"><rect x="-11" y="-6" width="22" height="14" rx="2" fill="#9a5a2a" stroke="#4a2a10" stroke-width="1.5"/><path d="M-11 -6q11-10 22 0" fill="#b06a32" stroke="#4a2a10" stroke-width="1.5"/><rect x="-9" y="-6" width="3" height="14" fill="#f0c040"/><rect x="6" y="-6" width="3" height="14" fill="#f0c040"/><circle cx="0" cy="-2" r="2" fill="#f0c040"/></g>
      <g stroke-linecap="round"><path d="M14 58l22-26" stroke="#dfe8f0" stroke-width="4"/><path d="M12 54l8 6" stroke="#e0b040" stroke-width="3"/></g>
      <g transform="translate(84 46) rotate(-18)"><rect x="-16" y="-4" width="32" height="8" rx="2" fill="#4a5a32"/><rect x="14" y="-5" width="5" height="10" fill="#2a2d31"/><rect x="-4" y="3" width="4" height="7" fill="#2a2d31"/></g>
      <path d="M106 40q8-2 12 2q-4 3-12 2z" fill="#ff8a30"/><circle cx="104" cy="42" r="2.4" fill="#ffd23f"/>
      <text x="60" y="18" font-size="15" font-weight="900" text-anchor="middle" fill="#fff" stroke="#7a3a06" stroke-width="2.6" paint-order="stroke" font-family="sans-serif">BATTLE</text>
    </svg>`,
    load: () => import('./battle/index'),
  },
  {
    id: 'war',
    title: 'War',
    tagline: 'You and 1 to 4 opponents! Buy gold extractors and lines of soldiers that never stop coming: dwarves, swarms of tiny dwarfs, warriors, archers, mages, menders, knights, assassins, giants and dragons. Grow your castle, turn crossbow towers into cannons and rail guns, and ride into battle as the hero. Send raids to any castle you pick. Your castle is blue, theirs are red. Play bots or friends online.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="warsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6b26b"/><stop offset="1" stop-color="#ffe2a8"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#warsky)"/>
      <path d="M0 52q30-8 60 0t60 0v28H0z" fill="#6fae4f"/><path d="M0 62q40-6 80 0t40-2v20H0z" fill="#5c9842"/>
      <g fill="#a59d90"><rect x="4" y="30" width="26" height="26"/><rect x="2" y="24" width="6" height="8"/><rect x="26" y="24" width="6" height="8"/><rect x="12" y="20" width="10" height="12"/></g>
      <path d="M17 20v-10l10 3-10 3" fill="#2f7de0"/><rect x="14" y="44" width="6" height="12" rx="3" fill="#4a3020"/>
      <g fill="#a59d90"><rect x="90" y="30" width="26" height="26"/><rect x="88" y="24" width="6" height="8"/><rect x="112" y="24" width="6" height="8"/><rect x="98" y="20" width="10" height="12"/></g>
      <path d="M103 20v-10l10 3-10 3" fill="#e0443c"/><rect x="100" y="44" width="6" height="12" rx="3" fill="#4a3020"/>
      <g stroke="#1e1a12" stroke-width="1"><circle cx="40" cy="60" r="4" fill="#2f7de0"/><circle cx="48" cy="64" r="4" fill="#2f7de0"/><circle cx="44" cy="54" r="4" fill="#2f7de0"/><circle cx="76" cy="60" r="4" fill="#e0443c"/><circle cx="70" cy="65" r="4" fill="#e0443c"/><circle cx="80" cy="53" r="4" fill="#e0443c"/></g>
      <path d="M52 52l10-8M58 46l6 6" stroke="#e8eef4" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M68 52l-10-8M62 46l-6 6" stroke="#e8eef4" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="60" cy="40" r="5" fill="#ffd23f" opacity=".85"/>
      <text x="60" y="16" font-size="14" font-weight="900" text-anchor="middle" fill="#fff" stroke="#7a1e16" stroke-width="2.4" paint-order="stroke" font-family="sans-serif">WAR</text>
    </svg>`,
    load: () => import('./war/index'),
  },
  {
    id: 'zombie-invasion',
    title: 'Zombie Invasion',
    tagline: 'Once a wave you can cure a zombie: it turns back into a grandma with a bat, a chef, a builder or somebody else who stays to help! Hold the platform against zombies that keep getting tougher. Knock them out for money, buy auto turrets, bombs and barricades, and level up from a bat and crossbow to the Death Scythe and a bazooka. Play as your own character with friends.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="zi-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1422"/><stop offset=".7" stop-color="#3a4656"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#zi-sky)"/>
      <circle cx="98" cy="14" r="7" fill="#e8ecd8"/>
      <g fill="#1a1d22"><rect x="4" y="30" width="12" height="28"/><rect x="18" y="38" width="9" height="20"/><rect x="100" y="34" width="14" height="24"/></g>
      <path d="M0 58 L120 58 L120 80 L0 80Z" fill="#8a8c88"/><path d="M0 58 L120 58 L120 61 L0 61Z" fill="#5d6064"/>
      <path d="M8 58 L8 46 L30 46 L44 58Z" fill="#9a9c98"/><path d="M8 46 L30 46" stroke="#e8b81c" stroke-width="1.5"/>
      <g transform="translate(70 34)"><ellipse cx="6" cy="2" rx="4" ry="4.6" fill="#8fa070"/><circle cx="4.6" cy="1.6" r=".9" fill="#f4ffb0"/><circle cx="7.4" cy="1.6" r=".9" fill="#f4ffb0"/><rect x="2" y="6" width="8" height="10" rx="2" fill="#4b5563"/><rect x="9" y="7" width="10" height="2.2" rx="1" fill="#8fa070"/><rect x="9" y="10.5" width="9" height="2.2" rx="1" fill="#8fa070"/><rect x="3" y="16" width="2.6" height="8" fill="#3d4b3a"/><rect x="6.6" y="16" width="2.6" height="8" fill="#3d4b3a"/></g>
      <g transform="translate(88 30) scale(1.25)"><ellipse cx="6" cy="2" rx="4" ry="4.6" fill="#7f8f6a"/><circle cx="4.6" cy="1.6" r=".9" fill="#ff5a3a"/><circle cx="7.4" cy="1.6" r=".9" fill="#ff5a3a"/><rect x="2" y="6" width="8" height="10" rx="2" fill="#5b4636"/><rect x="9" y="7" width="10" height="2.2" rx="1" fill="#7f8f6a"/><rect x="3" y="16" width="2.6" height="8" fill="#2f3b52"/><rect x="6.6" y="16" width="2.6" height="8" fill="#2f3b52"/></g>
      <g transform="translate(36 36)"><circle cx="5" cy="2" r="3.6" fill="#f2c9a0"/><path d="M1.4 1 Q5 -3 8.6 1Z" fill="#e0443c"/><rect x="1" y="6" width="8" height="10" rx="2" fill="#3c7be0"/><rect x="3" y="16" width="2.6" height="8" fill="#2c3e66"/><rect x="5.8" y="16" width="2.6" height="8" fill="#2c3e66"/><path d="M8 9 L22 9" stroke="#6b4a2a" stroke-width="2"/><path d="M20 3 Q24 9 20 15" stroke="#2a2d31" stroke-width="1.4" fill="none"/></g>
      <path d="M58 46 L64 46" stroke="#d8c090" stroke-width="1"/>
      <g transform="translate(50 50)"><rect x="0" y="4" width="10" height="4" fill="#4f5a3a"/><path d="M1 8 L-1 12 M5 8 L5 12 M9 8 L11 12" stroke="#5d646c" stroke-width="1"/><rect x="9" y="5" width="7" height="1.4" fill="#25282c"/></g>
      <text x="60" y="14" font-size="13" font-weight="900" text-anchor="middle" fill="#b8e05a" stroke="#0d1422" stroke-width="3" paint-order="stroke" font-family="sans-serif">ZOMBIE INVASION</text>
    </svg>`,
    load: () => import('./zombie-invasion/index'),
  },
  {
    id: 'emberwake',
    title: 'Emberwake',
    tagline: 'The sun is a dragon, and as she fades the color drains out of the world. Up to 8 Lightbearers paint it back: your lantern colors every step, Ember Lamps flood whole hills with color, smash Gloom Hearts, climb, glide, light three shrines and free the Umbral King. No timers.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="ew-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a6a"/><stop offset=".55" stop-color="#c8604a"/><stop offset="1" stop-color="#ffb060"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#ew-sky)"/>
      <circle cx="92" cy="22" r="13" fill="#ffd27a" opacity=".35"/>
      <g transform="translate(92 22)" fill="#ffb347"><ellipse rx="9" ry="3"/><path d="M-2-1L-14-9L-6 0ZM2-1L14-9L6 0Z"/><circle cx="9" cy="-1" r="2.4"/></g>
      <path d="M0 58L18 44L34 52L52 38L70 50L88 40L120 52V80H0Z" fill="#3a3460"/>
      <g fill="#2a2448"><rect x="44" y="30" width="7" height="22"/><rect x="43" y="27" width="9" height="4"/><rect x="74" y="36" width="5" height="16"/></g>
      <path d="M0 66Q30 58 60 64T120 62V80H0Z" fill="#4a7a3a"/>
      <g transform="translate(26 40)"><path d="M-12 -6Q0 -12 12 -6L10 -3Q0 -8 -10 -3Z" fill="#3c7be0"/><path d="M-9 -4L-1 6M9 -4L1 6" stroke="#6a4a2a" stroke-width=".8"/><circle cx="0" cy="7" r="2.2" fill="#f2c9a0"/><rect x="-2" y="9" width="4" height="6" rx="1.5" fill="#9a5ae0"/></g>
      <g transform="translate(60 60)"><circle r="6" fill="#ffd27a" opacity=".35"/><rect x="-2" y="-3" width="4" height="5" rx="1" fill="#c8963a"/><circle cy="-.5" r="1.4" fill="#fff3c0"/></g>
      <g fill="#1a1428"><ellipse cx="100" cy="64" rx="2.6" ry="4"/><ellipse cx="108" cy="66" rx="2.4" ry="3.6"/></g>
      <g fill="#d6a8ff"><circle cx="99.2" cy="62.6" r=".6"/><circle cx="100.8" cy="62.6" r=".6"/><circle cx="107.3" cy="64.8" r=".55"/><circle cx="108.7" cy="64.8" r=".55"/></g>
    </svg>`,
    load: () => import('./emberwake/index'),
  },
  {
    id: 'zomby-defender',
    title: 'Zomby Defender Calvin\'s Edition',
    tagline: 'YOU are the mob! Defend the Mob Heart from waves of players in a blocky world. Be a Groaner, Rattlebones, Fizzlump, Brewbeak, Blinkstalk or Rumblor. Mine trees for apples, mine ore for gems, upgrades and power-ups, and beat bosses with 100x health. Friends join as mobs or players.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#6c69bf"/>
      <circle cx="100" cy="14" r="8" fill="#fff6c0"/>
      <g fill="#fff"><circle cx="14" cy="8" r=".9"/><circle cx="44" cy="5" r=".8"/><circle cx="72" cy="11" r="1"/></g>
      <rect y="56" width="120" height="24" fill="#7a5a36"/><rect y="52" width="120" height="6" fill="#5cb247"/>
      <rect x="6" y="40" width="12" height="12" fill="#5cb247"/><rect x="6" y="44" width="12" height="8" fill="#7a5a36"/>
      <g transform="translate(96 30)"><rect x="3" y="0" width="5" height="22" fill="#6e4a26"/><rect x="-4" y="-10" width="19" height="13" fill="#3f8f3a"/><rect x="5" y="-6" width="3" height="3" fill="#e0443c"/></g>
      <ellipse cx="60" cy="40" rx="9" ry="12" fill="#5a2a7a" stroke="#30ff80" stroke-width="1.2"/><circle cx="57" cy="36" r="2" fill="#9a5ae0"/><circle cx="63" cy="44" r="2.2" fill="#9a5ae0"/>
      <g transform="translate(30 24)"><rect x="0" y="26" width="4" height="8" fill="#5a3e2a"/><rect x="5" y="26" width="4" height="8" fill="#5a3e2a"/><rect x="-1" y="14" width="11" height="12" fill="#e07a2a"/><rect x="-1" y="3" width="11" height="11" fill="#8f86a8"/><rect x="1" y="6" width="3" height="3" fill="#fff6a0"/><rect x="6" y="7" width="2" height="2" fill="#fff6a0"/><rect x="10" y="15" width="10" height="3" fill="#8f86a8"/></g>
      <g transform="translate(80 18)"><rect x="1" y="18" width="2" height="18" fill="#241f36"/><rect x="5" y="18" width="2" height="18" fill="#241f36"/><rect x="0" y="6" width="8" height="12" fill="#241f36"/><rect x="0" y="-2" width="8" height="8" fill="#241f36"/><rect x="1" y="1" width="2" height="1" fill="#60f8ff"/><rect x="5" y="1" width="2" height="1" fill="#60f8ff"/></g>
      <g transform="translate(106 40)"><rect x="0" y="0" width="5" height="5" fill="#f2c9a0"/><rect x="0" y="5" width="5" height="6" fill="#3c7be0"/><rect x="-3" y="3" width="3" height="1" fill="#dfe6ee"/></g>
      <text x="60" y="15" font-size="12" font-weight="900" text-anchor="middle" fill="#9dff9d" stroke="#1a1030" stroke-width="3" paint-order="stroke" font-family="sans-serif">ZOMBY DEFENDER</text>
      <text x="60" y="76" font-size="7" font-weight="900" text-anchor="middle" fill="#fff" stroke="#1a1030" stroke-width="2" paint-order="stroke" font-family="sans-serif">CALVIN'S EDITION</text>
    </svg>`,
    load: () => import('./zomby-defender/index'),
  },
  {
    id: 'haunted-house',
    title: 'Haunted House',
    tagline: 'Turn a little house into the scariest haunted house in town! Buy spider webs, bats, ghosts and zombies with g.coins, pick the ticket price, put up posters and signs, and move into bigger houses. Goal: 10,000,000,000 g.coins.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#1a1238"/>
      <g fill="#fff"><circle cx="10" cy="8" r="1"/><circle cx="34" cy="14" r=".8"/><circle cx="96" cy="6" r="1"/><circle cx="110" cy="22" r=".8"/></g>
      <circle cx="20" cy="20" r="10" fill="#fff8d0"/>
      <rect y="62" width="120" height="18" fill="#20301f"/>
      <rect x="40" y="34" width="44" height="30" fill="#5c5a6c"/>
      <path d="M34 35L62 14L90 35Z" fill="#2a2438"/>
      <rect x="76" y="22" width="14" height="42" fill="#5c5a6c"/><path d="M73 23L83 6L93 23Z" fill="#2a2438"/>
      <rect x="45" y="40" width="9" height="10" fill="#9dff6a"/><rect x="80" y="30" width="6" height="8" fill="#9dff6a"/>
      <rect x="57" y="50" width="10" height="14" fill="#05030a"/><rect x="57" y="50" width="6" height="14" fill="#4a2a1c"/>
      <circle cx="62" cy="26" r="4" fill="#ffad4a"/>
      <path d="M40 34l9 0M40 34l0 9M40 34l7 7" stroke="#ddd" stroke-width=".6"/>
      <g transform="translate(100 44)"><path d="M-8 4a8 8 0 0 1 16 0v10l-3-2-2.6 2-2.6-2-2.6 2-2.6-2-2.6 2z" fill="#fff" opacity=".9"/><circle cx="-3" cy="3" r="1.3" fill="#222"/><circle cx="3" cy="3" r="1.3" fill="#222"/></g>
      <path d="M28 52q3-3 6 0q-3-1-6 0zM92 14q3-3 6 0q-3-1-6 0z" fill="#111"/>
      <g transform="translate(26 70)"><circle r="5" fill="#ff8a2a"/><path d="M-2-1l1 1M2-1l-1 1M-2 2h4" stroke="#3a1a00" stroke-width="1"/></g>
      <g transform="translate(14 64)"><ellipse rx="5" ry="6" fill="#7a5a10"/><ellipse cy="-.4" rx="4.2" ry="5.2" fill="#ffd23a"/></g>
    </svg>`,
    load: () => import('./haunted-house/index'),
  },
  {
    id: 'ship-wars',
    title: 'Ship Wars',
    tagline: 'Pick a ship, hop in your tiny boat and smash the other ships with your bat! Break 60% of a ship to sink it. Earn money for planes, bazookas and golden hammers. 2, 4 or 6 ships, bots fill in.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fd3ff"/>
      <rect y="52" width="120" height="28" fill="#2a8fd0"/>
      <path d="M0 54q6-3 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0" stroke="#bfe6ff" stroke-width="1.5" fill="none"/>
      <g transform="translate(8 34)"><rect x="0" y="12" width="46" height="10" fill="#e0443c"/><rect x="2" y="10" width="42" height="3" fill="#b07d45"/><rect x="4" y="4" width="10" height="7" fill="#a0703c"/><rect x="26" y="-22" width="3" height="33" fill="#5e3b1c"/><rect x="29" y="-18" width="2" height="18" fill="#f6f1e3"/><rect x="29" y="-24" width="6" height="4" fill="#e0443c"/><g stroke="#6b4423" stroke-width="1"><path d="M2 8h42M6 8v4M14 8v4M22 8v4M30 8v4M38 8v4"/></g><path d="M46 12l6 0-6 10z" fill="#e0443c"/></g>
      <g transform="translate(70 36)"><rect x="0" y="10" width="44" height="10" fill="#3c7be0"/><rect x="2" y="8" width="40" height="3" fill="#b07d45"/><rect x="30" y="2" width="10" height="7" fill="#a0703c"/><rect x="16" y="-20" width="3" height="29" fill="#5e3b1c"/><rect x="12" y="-16" width="2" height="16" fill="#f6f1e3"/><rect x="10" y="-22" width="6" height="4" fill="#3c7be0"/><path d="M-6 10l6 0 0 10z" fill="#3c7be0"/><rect x="6" y="14" width="4" height="4" fill="#2a8fd0"/><rect x="12" y="16" width="3" height="3" fill="#2a8fd0"/></g>
      <g transform="translate(58 58)"><path d="M-7 0h14l-3 4h-8z" fill="#8a5a2b"/><rect x="-2" y="-7" width="4" height="7" fill="#e0443c"/><rect x="-2" y="-11" width="4" height="4" fill="#f2c9a0"/><rect x="2" y="-12" width="2" height="9" fill="#c08a4a" transform="rotate(35 3 -8)"/></g>
      <text x="60" y="18" font-size="15" font-weight="900" text-anchor="middle" fill="#ffd23f" stroke="#14365a" stroke-width="3" paint-order="stroke" font-family="sans-serif">SHIP WARS</text>
    </svg>`,
    load: () => import('./ship-wars/index'),
  },
  {
    id: 'being-santa',
    title: 'Being Santa',
    tagline: 'Fly your sleigh to houses, sneak down the chimney, leave presents for nice kids and coal for naughty ones, and eat the cookies without getting caught. Or be a kid with a flashlight and catch Santa! Up to 6 players.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#0b1a3a"/>
      <g fill="#fff"><circle cx="12" cy="10" r="1"/><circle cx="40" cy="6" r="1.2"/><circle cx="70" cy="12" r="1"/><circle cx="100" cy="8" r="1.3"/></g>
      <circle cx="98" cy="16" r="8" fill="#fdf6d0"/>
      <rect x="0" y="36" width="120" height="44" fill="#6a5a86"/>
      <rect x="0" y="34" width="120" height="4" fill="#2b2236"/><rect x="58" y="34" width="4" height="46" fill="#2b2236"/>
      <path d="M18 78L48 52L34 78Z" fill="#ffec8a" opacity=".35"/>
      <g transform="translate(18 74)"><circle r="6" fill="#5aa0ff"/><circle cx="1" r="3.2" fill="#f2c9a0"/></g>
      <g transform="translate(88 58)"><circle r="13" fill="#2a7a3e"/><circle r="9" fill="#36924c"/><circle cx="-5" cy="-3" r="1.6" fill="#ff4b4b"/><circle cx="4" cy="4" r="1.6" fill="#ffd23f"/><circle cx="3" cy="-6" r="1.6" fill="#4bc8ff"/><path d="M0-4l1.5 3h3l-2.5 2 1 3-3-2-3 2 1-3-2.5-2h3z" fill="#ffe066"/></g>
      <rect x="74" y="70" width="7" height="7" fill="#e33"/><rect x="96" y="70" width="7" height="7" fill="#38f"/>
      <g transform="translate(50 60)"><circle cx="-6" r="5" fill="#7a5230"/><circle r="8" fill="#d42a2a" stroke="#fff" stroke-width="1.8"/><circle cx="2" r="3.8" fill="#f5c9a2"/><path d="M3.5-3.8a3.8 3.8 0 0 1 0 7.6z" fill="#fff"/><path d="M0-3.6L-8 1.5L0 3.6z" fill="#d42a2a"/><circle cx="-8" cy="1.5" r="1.6" fill="#fff"/></g>
      <text x="60" y="26" font-size="13" font-weight="900" text-anchor="middle" fill="#ff5a5a" stroke="#3a0a10" stroke-width="2.4" paint-order="stroke" font-family="sans-serif">BEING SANTA</text>
    </svg>`,
    load: () => import('./being-santa/index'),
  },
  {
    id: 'moonlight-mayhem',
    title: 'Moonlight Mayhem',
    tagline: 'Survive a spooky night as your weapons fire by themselves. Level up, pick powers, beat the boss at 10:00, then unlock heroes, places and forever upgrades.',
    art: MOONLIGHT_MAYHEM_ART,
    load: () => import('./moonlight-mayhem/index'),
  },
  {
    id: 'hamster-hurl',
    title: 'Hamster Hurl',
    tagline: 'Fling a hamster in a ball off a slingshot! Bounce on mushrooms, pop balloons, buy a rocket and wings, and fly all the way to the Cheese Moon.',
    art: HAMSTER_HURL_ART,
    load: () => import('./hamster-hurl/index'),
  },
  {
    id: 'bubble-brew',
    title: 'Bubble & Brew',
    tagline: 'Run a potion shop in the woods. Mix ingredients to discover 32 secret recipes, grow a garden, serve critter customers and brew the Potion of Everything.',
    art: BUBBLE_BREW_ART,
    load: () => import('./bubble-brew/index'),
  },
  {
    id: 'satchel-of-spells',
    title: 'Satchel of Spells',
    tagline: 'A card adventure! Build a deck as a bunny knight, toad witch or squirrel rogue, collect charms, cross 3 lands and beat King Grimble. Unlock new cards every run.',
    art: SATCHEL_OF_SPELLS_ART,
    load: () => import('./satchel-of-spells/index'),
  },
  {
    id: 'trade-winds',
    title: 'Trade Winds',
    tagline: 'Sail between 8 island ports: buy cheap, sell where it\'s wanted, take jobs, blast pirates, buy bigger ships, sink the Pirate Queen and buy the Golden Lighthouse.',
    art: TRADE_WINDS_ART,
    load: () => import('./trade-winds/index'),
  },
  {
    id: 'school-life',
    title: 'School Life',
    tagline: 'Name your kid and live through school, from kindergarten (in muddy, torn clothes) to the 9,004,000,000th year of college: classes, friends, bullies, skipping class from teachers, field day, love, and an Apocalypse mode with zombies.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#f3ead2"/>
      <g fill="#7cc4b8"><rect x="0" y="52" width="15" height="14"/><rect x="30" y="52" width="15" height="14"/><rect x="60" y="52" width="15" height="14"/><rect x="90" y="52" width="15" height="14"/><rect x="15" y="66" width="15" height="14"/><rect x="45" y="66" width="15" height="14"/><rect x="75" y="66" width="15" height="14"/><rect x="105" y="66" width="15" height="14"/></g>
      <rect x="0" y="0" width="120" height="52" fill="#f0e3c4"/>
      <g stroke="#1a2448" stroke-width="1.2"><rect x="4" y="12" width="12" height="40" fill="#3f7fd6"/><rect x="16" y="12" width="12" height="40" fill="#3f7fd6"/><rect x="92" y="12" width="12" height="40" fill="#d64545"/><rect x="104" y="12" width="12" height="40" fill="#d64545"/></g>
      <g fill="#1a2448"><rect x="7" y="16" width="6" height="1.5"/><rect x="7" y="19" width="6" height="1.5"/><rect x="19" y="16" width="6" height="1.5"/><rect x="19" y="19" width="6" height="1.5"/><rect x="95" y="16" width="6" height="1.5"/><rect x="107" y="16" width="6" height="1.5"/></g>
      <circle cx="60" cy="12" r="8" fill="#fff" stroke="#2a2a30" stroke-width="2"/><path d="M60 12V7M60 12l3 2" stroke="#2a2a30" stroke-width="1.5"/>
      <path d="M78 66L100 40L104 66Z" fill="#ffe14a" opacity=".55"/>
      <g transform="translate(104 48)"><rect x="-5" y="0" width="10" height="16" rx="3" fill="#e33b3b" stroke="#21182b" stroke-width="1.2"/><circle cy="-6" r="7" fill="#e8b48f" stroke="#21182b" stroke-width="1.2"/><path d="M-7-8a7 7 0 0 1 14 0" fill="#3b2414"/><circle cx="-5" cy="-6" r="2" fill="none" stroke="#21182b"/><circle cx="2" cy="-6" r="2" fill="none" stroke="#21182b"/></g>
      <g transform="translate(46 50)"><rect x="-6" y="0" width="12" height="16" rx="3" fill="#e9643a" stroke="#21182b" stroke-width="1.2"/><circle cx="-3" cy="5" r="1.8" fill="#6b4a2b"/><circle cx="3" cy="11" r="2" fill="#6b4a2b"/><path d="M-6 16l2-3 2 3 2-3 2 3 2-3 2 3" fill="#e9643a" stroke="#21182b" stroke-width=".8"/><circle cy="-7" r="8.5" fill="#f6d2b3" stroke="#21182b" stroke-width="1.2"/><path d="M-9-9a9 9 0 0 1 18 0l-3-2-3 3-3-3-3 3-3-3z" fill="#c88a3a"/><circle cx="-3" cy="-7" r="1.4" fill="#21182b"/><circle cx="3" cy="-7" r="1.4" fill="#21182b"/><path d="M-3-3q3 3 6 0" fill="none" stroke="#7a1f2a" stroke-width="1.3"/><circle cx="5" cy="-4" r="1.6" fill="#6b4a2b"/></g>
      <text x="60" y="34" font-size="11" font-weight="900" text-anchor="middle" fill="#ffd23f" stroke="#3a2416" stroke-width="2.4" paint-order="stroke" font-family="sans-serif">SCHOOL LIFE</text>
    </svg>`,
    load: () => import('./school-life/index'),
  },
  {
    id: 'my-character',
    title: 'My Character',
    tagline: 'Make your own blocky character: shirt, pants, colors, background, hats, necklaces, capes and glasses. It\'s you in the games, like Ship Wars.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2a3f66"/>
      <g transform="translate(36 4) scale(.56)"><rect x="0" y="-8" width="100" height="128" rx="10" fill="#4fc3f7"/><path d="M32 44 L68 44 L76 112 L24 112 Z" fill="#c23a32"/><rect x="38" y="74" width="10" height="28" fill="#2c3e66"/><rect x="52" y="74" width="10" height="28" fill="#2c3e66"/><rect x="36" y="102" width="13" height="6" fill="#3a3f4a"/><rect x="51" y="102" width="13" height="6" fill="#3a3f4a"/><rect x="22" y="46" width="10" height="28" fill="#3cb85a"/><rect x="68" y="46" width="10" height="28" fill="#3cb85a"/><rect x="32" y="44" width="36" height="32" fill="#3cb85a"/><rect x="34" y="14" width="32" height="30" rx="3" fill="#f2c9a0"/><rect x="41" y="26" width="5" height="5" fill="#222"/><rect x="54" y="26" width="5" height="5" fill="#222"/><path d="M38 44 Q50 58 62 44" fill="none" stroke="#ffd23f" stroke-width="2.5"/><path d="M34 16 L34 4 L40 10 L45 2 L50 10 L55 2 L60 10 L66 4 L66 16 Z" fill="#ffd23f"/></g>
      <text x="96" y="30" font-size="16" text-anchor="middle">🎩</text><text x="96" y="52" font-size="16" text-anchor="middle">👕</text><text x="22" y="40" font-size="16" text-anchor="middle">🦸</text>
    </svg>`,
    load: () => import('./my-character/index'),
  },
  {
    id: 'pixel-art',
    title: 'Pixel Art',
    tagline: 'A screen-sized page of 800 × 600 tiny squares. Click or drag to paint, save your art, and use it as your avatar or background.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#3a3150"/>
      <rect x="14" y="10" width="92" height="62" fill="#fff"/>
      <g shape-rendering="crispEdges">
        <g fill="#29adff"><rect x="14" y="10" width="92" height="22"/></g>
        <g fill="#00e436"><rect x="14" y="58" width="92" height="14"/></g>
        <g fill="#ffec27"><rect x="86" y="14" width="12" height="12"/></g>
        <g fill="#ff004d"><rect x="46" y="38" width="4" height="4"/><rect x="50" y="34" width="4" height="4"/><rect x="54" y="38" width="4" height="4"/><rect x="58" y="34" width="4" height="4"/><rect x="62" y="38" width="4" height="4"/><rect x="46" y="42" width="20" height="4"/><rect x="50" y="46" width="12" height="4"/><rect x="54" y="50" width="4" height="4"/></g>
        <g fill="#000"><rect x="22" y="46" width="4" height="4"/><rect x="26" y="42" width="4" height="4"/><rect x="30" y="46" width="4" height="4"/><rect x="26" y="50" width="4" height="8"/></g>
      </g>
      <g transform="translate(92 56) rotate(35)"><rect x="-3" y="-22" width="6" height="18" fill="#ffa300" stroke="#1a1426" stroke-width="1"/><path d="M-3 -4L0 3L3 -4Z" fill="#f1c9a0" stroke="#1a1426" stroke-width="1"/><rect x="-3" y="-25" width="6" height="3" fill="#ff77a8" stroke="#1a1426" stroke-width="1"/></g>
      <text x="60" y="8" font-size="7.5" font-weight="900" text-anchor="middle" fill="#ffd84a" font-family="sans-serif" letter-spacing="1">PIXEL ART</text>
    </svg>`,
    load: () => import('./pixel-art/index'),
  },
  {
    id: 'deep-sneak',
    title: 'Deep Sneak',
    tagline: 'Sea critters run a submarine, but a secret Sneak is inking the crew! Do tasks, find splats, call meetings and vote out the Sneak. Up to 6 players with bots, join by QR code.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="dssea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1679a8"/><stop offset="1" stop-color="#061a33"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#dssea)"/>
      <g fill="none" stroke="#bfefff" stroke-opacity=".5" stroke-width="1"><circle cx="14" cy="20" r="2"/><circle cx="18" cy="12" r="1.4"/><circle cx="104" cy="16" r="2.4"/><circle cx="98" cy="8" r="1.2"/></g>
      <rect y="70" width="120" height="10" fill="#7d6a4a"/>
      <path d="M8 72q3-10 0-16M114 72q-3-9 1-14" stroke="#2f7a4a" stroke-width="3" fill="none"/>
      <g transform="translate(0 2)">
        <rect x="18" y="30" width="84" height="30" rx="15" fill="#f2c84b" stroke="#8a6a1c" stroke-width="2"/>
        <rect x="52" y="20" width="20" height="12" rx="3" fill="#e0b23a" stroke="#8a6a1c" stroke-width="2"/>
        <path d="M62 20V12h6" stroke="#8a6a1c" stroke-width="2.5" fill="none"/>
        <path d="M18 45l-8-8v16z" fill="#c9a24a" stroke="#8a6a1c" stroke-width="1.5"/>
        <g stroke="#c9a24a" stroke-width="2.5" fill="#9fe6ff"><circle cx="36" cy="45" r="8"/><circle cx="60" cy="45" r="8"/><circle cx="84" cy="45" r="8"/></g>
        <circle cx="36" cy="46" r="5" fill="#9a6a44"/><circle cx="34.5" cy="45" r="1.1" fill="#111"/><circle cx="37.5" cy="45" r="1.1" fill="#111"/>
        <circle cx="60" cy="46" r="5" fill="#f49ac1"/><circle cx="58.5" cy="45" r="1.1" fill="#111"/><circle cx="61.5" cy="45" r="1.1" fill="#111"/>
        <circle cx="84" cy="46" r="5" fill="#5b2a86"/><path d="M81 44l2 1M87 44l-2 1" stroke="#ff4d6d" stroke-width="1.4"/><path d="M82 48q2 1 4 0" stroke="#fff" stroke-width="1" fill="none"/>
      </g>
      <text x="60" y="15" font-size="12" font-weight="900" text-anchor="middle" fill="#fff" stroke="#3b1b5a" stroke-width="2" paint-order="stroke" font-family="sans-serif">DEEP SNEAK</text>
    </svg>`,
    load: () => import('./deep-sneak/index'),
  },
  {
    id: 'party',
    title: 'Party',
    tagline: 'Get up to 6 friends together once with a QR code, make your avatar, then pick games together: everyone gets asked to join you, no codes needed.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="ptsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1f6b"/><stop offset="1" stop-color="#9a3a6a"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#ptsky)"/>
      <g fill="#ffd23f"><rect x="10" y="10" width="3" height="6" transform="rotate(30 11 13)"/><rect x="100" y="14" width="3" height="6" transform="rotate(-30 101 17)"/><rect x="60" y="6" width="3" height="6" transform="rotate(60 61 9)"/></g>
      <g fill="#4fc3f7"><rect x="30" y="8" width="3" height="6" transform="rotate(-40 31 11)"/><rect x="86" y="6" width="3" height="6" transform="rotate(20 87 9)"/></g>
      <g fill="#ff6b9d"><circle cx="46" cy="12" r="2"/><circle cx="76" cy="16" r="2"/><circle cx="18" cy="26" r="2"/><circle cx="108" cy="30" r="2"/></g>
      <rect y="64" width="120" height="16" fill="#2a1a4a"/>
      <g transform="translate(14 36)"><circle cx="8" cy="20" r="9" fill="#f4f8ff"/><circle cx="8" cy="8" r="6" fill="#f4f8ff"/><rect x="3" y="0" width="10" height="3" fill="#26263a"/><path d="M8 9l5 1-5 1z" fill="#ff8c1a"/></g>
      <g transform="translate(34 40)"><ellipse cx="10" cy="14" rx="11" ry="12" fill="#ff8c1a"/><path d="M4 11l3-3 3 3zM11 11l3-3 3 3z" fill="#ffd84a"/><path d="M3 16q7 7 14 0z" fill="#ffd84a"/><path d="M10 2v-3" stroke="#4f7a2a" stroke-width="3"/></g>
      <g transform="translate(58 34)"><path d="M0 30q0-22 12-22t12 22z" fill="#5fd35f"/><circle cx="8" cy="20" r="2" fill="#1b1b26"/><circle cx="16" cy="20" r="2" fill="#1b1b26"/></g>
      <g transform="translate(84 30)"><path d="M2 34l4-18h12l4 18z" fill="#5b2a86"/><circle cx="12" cy="12" r="5" fill="#cdb7a0"/><path d="M4 9h16l-4-3-4-8-4 8z" fill="#5b2a86"/><circle cx="10" cy="12" r="1" fill="#ff3b3b"/><circle cx="14" cy="12" r="1" fill="#ff3b3b"/></g>
      <text x="60" y="76" font-size="11" font-weight="900" text-anchor="middle" fill="#ffd23f" stroke="#3a1f6b" stroke-width="1.2" paint-order="stroke" font-family="sans-serif">PARTY</text>
    </svg>`,
    load: () => import('./party/index'),
  },
  {
    id: 'escape-the-room',
    title: 'Escape the Room',
    tagline: 'Six locked-room missions against Doctor Crowe: keys, levers, secret codes in hidden ink, pneumatic tubes, traps, assassins and telekinesis. Up to 6 agents.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#1b1726"/>
      <rect x="6" y="8" width="108" height="64" fill="#7a5636"/>
      <g fill="#3b2a1e"><rect x="6" y="8" width="108" height="6"/><rect x="6" y="66" width="108" height="6"/><rect x="6" y="8" width="6" height="64"/><rect x="108" y="8" width="6" height="64"/></g>
      <rect x="54" y="8" width="14" height="6" fill="#6b4a2b"/><circle cx="61" cy="11" r="2" fill="#e04848"/>
      <rect x="18" y="20" width="16" height="16" fill="#b07a3e" stroke="#6e4620" stroke-width="2"/><path d="M19 21L33 35M33 21L19 35" stroke="#6e4620" stroke-width="2"/>
      <rect x="86" y="52" width="16" height="12" rx="2" fill="#123a1c"/><rect x="88" y="54" width="12" height="8" fill="#5aff8c" opacity=".7"/>
      <g transform="translate(58 46)"><circle r="8" fill="#22252e" stroke="#4aa8ff" stroke-width="2"/><circle cx="2" r="4" fill="#f1c9a5"/><circle cx="-6" cy="-8" r="3" fill="#9b7bff"/><circle cx="-6" cy="8" r="3" fill="#9b7bff"/></g>
      <path d="M36 28Q46 34 52 42" stroke="#b9a6ff" stroke-width="2" stroke-dasharray="3 2" fill="none"/>
      <g transform="translate(92 30)"><circle r="7" fill="#17151c"/><path d="M-5 -2A6 6 0 0 1 5 -2" stroke="#e04848" stroke-width="2" fill="none"/><circle cx="-2" cy="2" r="1" fill="#ffeb6b"/><circle cx="2" cy="2" r="1" fill="#ffeb6b"/></g>
      <text x="60" y="78" font-size="9" font-weight="900" text-anchor="middle" fill="#fff" stroke="#1b1726" stroke-width="2" paint-order="stroke" font-family="sans-serif">ESCAPE THE ROOM</text>
      <text x="96" y="20" font-size="10">🔑</text>
    </svg>`,
    load: () => import('./escape-the-room/index'),
  },
  {
    id: 'cook',
    title: 'Cook',
    tagline: 'Build a blocky bakery on your patch of gray wool, bake crops into food, sell it to villagers for emeralds, hire workers and steal from rival bakeries. Up to 6 players.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fc8ff"/>
      <rect y="56" width="120" height="24" fill="#5fae3e"/><rect y="62" width="120" height="18" fill="#8a5a35"/>
      <rect x="30" y="54" width="44" height="4" fill="#7d7f86"/>
      <rect x="32" y="26" width="40" height="28" fill="#a65a42"/><rect x="28" y="20" width="48" height="7" fill="#b88a4f"/>
      <rect x="47" y="38" width="10" height="16" fill="#9c6b35"/><rect x="54" y="45" width="2" height="2" fill="#f2d13a"/>
      <rect x="35" y="32" width="8" height="7" fill="#cfe8ff"/><rect x="61" y="32" width="8" height="7" fill="#cfe8ff"/>
      <rect x="44" y="21" width="16" height="5" fill="#e04848"/><text x="52" y="25.3" font-size="4.4" font-weight="900" text-anchor="middle" fill="#fff" font-family="sans-serif">OPEN</text>
      <rect x="88" y="34" width="22" height="22" fill="#f2c63a"/><rect x="86" y="30" width="26" height="5" fill="#d8d8dc"/><rect x="96" y="44" width="5" height="12" fill="#9c6b35"/>
      <g transform="translate(20 56)"><rect x="-3" y="-11" width="6" height="8" fill="#e0453a"/><rect x="-3" y="-16" width="6" height="5" fill="#f1c9a5"/><rect x="-3" y="-18" width="6" height="2" fill="#fff"/><rect x="-3" y="-3" width="2.5" height="3" fill="#9a2620"/><rect x="0.5" y="-3" width="2.5" height="3" fill="#9a2620"/></g>
      <text x="13" y="16" font-size="12">🍞</text><text x="94" y="22" font-size="9">💎</text>
      <text x="60" y="13" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" stroke="#8a4b1c" stroke-width="1.2" paint-order="stroke" font-family="sans-serif">COOK</text>
    </svg>`,
    load: () => import('./cook/index'),
  },
  {
    id: 'stick-man-wars',
    title: 'Stick Man Wars',
    tagline: 'Stick men battle! Fight bots or friends (join by QR code), grab weapon crates, earn Stick Bucks and buy better weapons. Up to 6 players.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="smwsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2b53"/><stop offset="1" stop-color="#f08a5d"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#smwsky)"/>
      <g fill="#2b2f55"><rect x="0" y="40" width="16" height="40"/><rect x="18" y="30" width="14" height="50"/><rect x="88" y="34" width="16" height="46"/><rect x="106" y="44" width="14" height="36"/></g>
      <rect x="8" y="64" width="104" height="6" fill="#9aa0c8"/><rect x="8" y="70" width="104" height="10" fill="#555b85"/>
      <g stroke-linecap="round" stroke-linejoin="round" fill="none">
        <g stroke="#1b1b26" stroke-width="5"><path d="M38 64L42 52L46 64M42 52L42 38M42 42L52 36M42 42L34 48"/><path d="M82 64L78 54L74 64M78 54L80 40M80 44L70 40M80 44L88 50"/></g>
        <g stroke="#e64545" stroke-width="3"><path d="M38 64L42 52L46 64M42 52L42 38M42 42L52 36M42 42L34 48"/></g>
        <g stroke="#2f7de0" stroke-width="3"><path d="M82 64L78 54L74 64M78 54L80 40M80 44L70 40M80 44L88 50"/></g>
        <path d="M52 36L64 22" stroke="#d8dde6" stroke-width="3"/>
      </g>
      <circle cx="42" cy="32" r="6" fill="#e64545" stroke="#1b1b26" stroke-width="2"/><circle cx="81" cy="34" r="6" fill="#2f7de0" stroke="#1b1b26" stroke-width="2"/>
      <g fill="#ffd23f"><path d="M66 38l3 3 4-2-2 4 3 3-4 0-1 4-2-3-4 1 2-4-3-3 4 0z"/></g>
      <text x="60" y="15" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" stroke="#1b1b26" stroke-width="2" paint-order="stroke" font-family="sans-serif">STICK MAN WARS</text>
    </svg>`,
    load: () => import('./stick-man-wars/index'),
  },
  {
    id: 'ctf',
    title: 'CTF',
    tagline: 'Capture the flag, and the flags are alive! Tiptoe or they scream for help. Bonk enemies on your side into jail with your bat, and hide in bushes. Play as Ghostly, Zip or Blocker. Up to 10 players with bots.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="60" height="80" fill="#7dbb52"/><rect x="60" width="60" height="80" fill="#5fb86a"/>
      <rect width="60" height="80" fill="#e53935" opacity=".1"/><rect x="60" width="60" height="80" fill="#1e88e5" opacity=".1"/>
      <path d="M60 4V76" stroke="#fff" stroke-width="2" stroke-dasharray="5 4"/>
      <g fill="#2f8a3a"><circle cx="30" cy="16" r="6"/><circle cx="38" cy="16" r="6"/><circle cx="34" cy="10" r="6"/><circle cx="90" cy="16" r="6"/><circle cx="82" cy="16" r="6"/><circle cx="86" cy="10" r="6"/></g>
      <circle cx="14" cy="44" r="9" fill="#e53935" opacity=".35" stroke="#e53935" stroke-width="1.5"/><circle cx="106" cy="44" r="9" fill="#1e88e5" opacity=".35" stroke="#1e88e5" stroke-width="1.5"/>
      <g transform="translate(14 46)"><rect x="-1" y="-18" width="2" height="18" fill="#eee"/><path d="M1-18h11l-2 4 2 4H1z" fill="#e53935"/></g>
      <g transform="translate(70 50)"><rect x="-1" y="-18" width="2" height="18" fill="#eee"/><path d="M1-18h11l-2 4 2 4H1z" fill="#1e88e5"/></g>
      <g transform="translate(64 52)"><ellipse cx="0" cy="-6" rx="6" ry="6.5" fill="#ffd23f" stroke="#c49a00"/><rect x="-6" y="-11" width="12" height="2.5" fill="#e53935"/><path d="M1-9l-3 4h2l-1 4 3-5h-2z" fill="#fff"/></g>
      <g transform="translate(44 50)" opacity=".8"><path d="M-6 6V-3A6 6 0 0 1 6-3V6L3 4L0 6L-3 4L-6 6Z" fill="#eef1ff" stroke="#b9bfe0"/><rect x="-6" y="0" width="12" height="2" fill="#e53935"/><circle cx="-2" cy="-3" r="1.1"/><circle cx="2" cy="-3" r="1.1"/></g>
      <g transform="translate(88 50)"><rect x="-7" y="-10" width="14" height="14" rx="2" fill="#8d6e63" stroke="#4e342e"/><rect x="-7.5" y="-11" width="15" height="5" rx="2" fill="#1e88e5"/><rect x="-4" y="-5" width="8" height="2" fill="#1b1b2a"/><path d="M-8-2L-20-12" stroke="#a8743d" stroke-width="3" stroke-linecap="round"/></g>
      <text x="60" y="74" font-size="13" font-weight="900" text-anchor="middle" fill="#fff" stroke="#1b1b2a" stroke-width="2" paint-order="stroke" font-family="sans-serif" letter-spacing="2">CTF</text>
    </svg>`,
    load: () => import('./ctf/index'),
  },
  {
    id: 'tanks',
    title: 'Tanks',
    tagline: 'Drive a cartoon tank on a giant yellow map: break blocks for XP, level up, pick super upgrades like Fire, Ice and Multi-shot, and blast other tanks for diamonds. Team or 1 Player, up to 10 players with bots.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#f6d65a"/>
      <g stroke="rgba(150,110,0,.18)" stroke-width="1"><path d="M0 20H120M0 40H120M0 60H120M20 0V80M40 0V80M60 0V80M80 0V80M100 0V80"/></g>
      <rect x="54" y="6" width="10" height="34" fill="#8d7b68" stroke="#4a3a2a" stroke-width="2"/>
      <g transform="translate(96 60)"><rect x="-8" y="-8" width="16" height="16" rx="2" fill="#d6914a" stroke="#5e3510" stroke-width="2"/><path d="M-5-5L5 5M5-5L-5 5" stroke="#5e3510" stroke-width="1.5"/></g>
      <g transform="translate(14 14)"><rect x="-7" y="-7" width="14" height="14" rx="3" fill="#ffd23f" stroke="#a77a00" stroke-width="2"/></g>
      <circle cx="58" cy="52" r="4" fill="#2f7df6" stroke="#1a4fa8" stroke-width="1.5"/><circle cx="72" cy="48" r="4" fill="#2f7df6" stroke="#1a4fa8" stroke-width="1.5"/>
      <g transform="translate(32 54) rotate(-12)">
        <rect x="-17" y="-16" width="34" height="9" rx="4" fill="#3a3a44"/><rect x="-17" y="7" width="34" height="9" rx="4" fill="#3a3a44"/>
        <rect x="-14" y="-11" width="28" height="22" rx="6" fill="#2f7df6" stroke="#1a4fa8" stroke-width="2"/>
        <rect x="0" y="-4" width="24" height="8" rx="2" fill="#9aa0aa" stroke="#3d4048" stroke-width="1.5"/>
        <circle r="9" fill="#2a70de" stroke="#1a4fa8" stroke-width="2"/>
        <circle cx="2" cy="-4" r="3" fill="#fff" stroke="#222"/><circle cx="2" cy="4" r="3" fill="#fff" stroke="#222"/><circle cx="3" cy="-4" r="1.3"/><circle cx="3" cy="4" r="1.3"/>
      </g>
      <g transform="translate(92 26) rotate(160)">
        <rect x="-14" y="-13" width="28" height="7" rx="3" fill="#3a3a44"/><rect x="-14" y="6" width="28" height="7" rx="3" fill="#3a3a44"/>
        <rect x="-12" y="-9" width="24" height="18" rx="5" fill="#e8413c" stroke="#9c2522" stroke-width="2"/>
        <rect x="0" y="-3" width="20" height="6" rx="2" fill="#9aa0aa" stroke="#3d4048" stroke-width="1.5"/>
        <circle r="7" fill="#d63a35" stroke="#9c2522" stroke-width="2"/>
      </g>
      <text x="60" y="76" font-size="9" font-weight="900" text-anchor="middle" fill="#1a4fa8" font-family="sans-serif" letter-spacing="2">TANKS</text>
    </svg>`,
    load: () => import('./tanks/index'),
  },
  {
    id: 'tanks2',
    title: 'Tanks 2 Never-Ending Destruction',
    tagline: 'Every shot cracks the ground until the whole map breaks and everybody falls to a crazier map below, forever! Drive an epic tank. Sprint or dash, grind enemies with Grinder, and pick from 61 super upgrades, each with weird upgrades of its own. Up to 10 players with bots.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#36302f"/>
      <path d="M0 0H62L48 30L70 52L56 80H0Z" fill="#4f9a3f"/><path d="M62 0H120V34L92 40L70 52L48 30Z" fill="#2a2152"/>
      <path d="M70 52L92 40L120 34V80H56Z" fill="#36302f"/>
      <path d="M76 62l8-4 6 5 8-3" stroke="#ff5a1a" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M76 62l8-4 6 5 8-3" stroke="#ffd36b" stroke-width="1" fill="none" stroke-linecap="round"/>
      <g fill="#7df9ff" stroke="#1aa7c2" stroke-width=".8"><path d="M96 16l3-9 3 9z"/><path d="M101 18l4-7 2 8z"/><path d="M106 26l2-6 3 6z" fill="#ff7ef5" stroke="#b02aa5"/></g>
      <g stroke="#2e6a2a" stroke-width="1.2" stroke-linecap="round"><path d="M12 14l-1-4M15 14l1-4M30 30l-1-4M33 30l1-4M10 60l-1-4M13 60l1-4"/></g>
      <rect x="64" y="8" width="20" height="9" fill="#4a5160" stroke="#5ef2ff" stroke-width="1.2"/>
      <g transform="translate(46 46) rotate(-20)">
        <path d="M-34-6q-10 6 0 12" fill="none"/>
        <path d="M-24-8L-40-6-24-4z" fill="#ffb21a"/><path d="M-24 4L-40 6-24 8z" fill="#ffb21a"/>
        <rect x="-23" y="-21" width="46" height="13" rx="6" fill="#1d1d22"/><rect x="-23" y="8" width="46" height="13" rx="6" fill="#1d1d22"/>
        <g fill="#6b707a"><circle cx="-14" cy="-14.5" r="3"/><circle cx="-4" cy="-14.5" r="3"/><circle cx="6" cy="-14.5" r="3"/><circle cx="16" cy="-14.5" r="3"/><circle cx="-14" cy="14.5" r="3"/><circle cx="-4" cy="14.5" r="3"/><circle cx="6" cy="14.5" r="3"/><circle cx="16" cy="14.5" r="3"/></g>
        <path d="M22-8L16-13H-18L-21-10V10L-18 13H16L22 8Z" fill="#2f7df6" stroke="#0f2f6e" stroke-width="1.8"/>
        <path d="M-10-11H14M-10 11H14" stroke="#cfe3ff" stroke-width="1.5"/>
        <rect x="6" y="-3.5" width="30" height="7" rx="2" fill="#8a929e" stroke="#2c313c" stroke-width="1.4"/><rect x="32" y="-4.5" width="5" height="9" rx="1.5" fill="#ff7a1a" stroke="#2c313c"/>
        <path d="M10-5L5-11H-5L-11-5V5L-5 11H5L10 5Z" fill="#2a6ce0" stroke="#0f2f6e" stroke-width="1.8"/>
        <path d="M6-5A7 7 0 0 1 6 5" stroke="#d8fbff" stroke-width="2.2" fill="none"/>
      </g>
      <g fill="#ffd23f"><circle cx="96" cy="56" r="2"/><circle cx="100" cy="50" r="1.5"/></g>
      <text x="60" y="76" font-size="10" font-weight="900" text-anchor="middle" fill="#ff7a1a" stroke="#1b2333" stroke-width="2.4" paint-order="stroke" font-family="sans-serif" letter-spacing="2">TANKS 2</text>
    </svg>`,
    load: () => import('./tanks2/index'),
  },
  {
    id: 'hide-and-seek',
    title: 'H&S',
    tagline: 'Hide and seek where hiders have to make a noise now and then: a tiny squeak is safe, but a GIANT BURP is worth way more points! Join by QR code or code, pick Spook the Ghost or Moss Monster, and hide from the seekers and their bats.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#6fb24e"/>
      <path d="M0 50H120V60H0Z" fill="#c9b48a"/>
      <rect x="8" y="12" width="28" height="22" fill="#c0533a"/><rect x="8" y="30" width="28" height="9" fill="#efe2c6"/><rect x="19" y="32" width="6" height="7" fill="#7a4a26"/>
      <circle cx="104" cy="16" r="12" fill="#2e7a3a"/><circle cx="96" cy="26" r="9" fill="#357f33"/>
      <g transform="translate(56 30)"><rect x="-8" y="-8" width="16" height="16" fill="#c08a4a" stroke="#7a5226" stroke-width="1.5"/><path d="M-7-7L7 7M7-7L-7 7" stroke="#7a5226" stroke-width="1.5"/></g>
      <g transform="translate(74 30)"><rect x="-8" y="-6" width="16" height="13" rx="3" fill="#e9c45a" stroke="#b48a2c" stroke-width="1.2"/></g>
      <g transform="translate(74 47)"><ellipse rx="9" ry="8" fill="#4f9a3a"/><circle cx="-3" cy="-1" r="2" fill="#fff"/><circle cx="3" cy="-1" r="2" fill="#fff"/><circle cx="-3" cy="-1" r="1"/><circle cx="3" cy="-1" r="1"/></g>
      <g transform="translate(46 50)" opacity=".75"><path d="M-7 6V-2A7 7 0 0 1 7-2V6L4 4L1 6L-2 4L-5 6Z" fill="#f4f6ff" stroke="#c9cde8"/><circle cx="-2.5" cy="-2" r="1.3"/><circle cx="2.5" cy="-2" r="1.3"/></g>
      <g transform="translate(24 60)"><circle r="7" fill="#e64545"/><rect x="-7" y="-6" width="14" height="2.5" fill="#b71c1c"/><circle cx="-2.5" cy="-1" r="1.6" fill="#fff"/><circle cx="2.5" cy="-1" r="1.6" fill="#fff"/><path d="M5 2L18 -10" stroke="#d8a35a" stroke-width="3.5" stroke-linecap="round"/></g>
      <text x="60" y="76" font-size="13" font-weight="900" text-anchor="middle" fill="#fff" stroke="#3b2a12" stroke-width="1.5" paint-order="stroke" font-family="sans-serif" letter-spacing="2">H&amp;S</text>
    </svg>`,
    load: () => import('./hide-and-seek/index'),
  },
  {
    id: 'citys',
    title: 'Citys',
    tagline: 'Walk out of the desert into a town. Farm, pick up trash, shake bushes, make friends, upgrade your house, marry and start a family.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="ctsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffa95a"/><stop offset="1" stop-color="#ffe2a0"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#ctsky)"/>
      <circle cx="98" cy="16" r="9" fill="#fff6c8"/>
      <rect x="40" y="30" width="20" height="22" fill="#f6e3b0"/><rect x="38" y="26" width="24" height="6" rx="2" fill="#5ea04a"/>
      <rect x="62" y="22" width="22" height="30" fill="#e8d7c0"/><rect x="60" y="18" width="26" height="6" rx="2" fill="#4a6fb5"/>
      <rect x="86" y="34" width="18" height="18" fill="#fbe0d0"/><rect x="84" y="30" width="22" height="6" rx="2" fill="#e86a8a"/>
      <g fill="#9fd3ea"><rect x="44" y="36" width="5" height="6"/><rect x="52" y="36" width="5" height="6"/><rect x="66" y="28" width="5" height="6"/><rect x="75" y="28" width="5" height="6"/><rect x="90" y="40" width="5" height="5"/></g>
      <path d="M33 52Q35 34 32 24" stroke="#8a5a32" stroke-width="2.5" fill="none"/><g fill="#3f9a4a"><ellipse cx="26" cy="24" rx="7" ry="2.4" transform="rotate(20 26 24)"/><ellipse cx="38" cy="24" rx="7" ry="2.4" transform="rotate(-20 38 24)"/><ellipse cx="32" cy="20" rx="2.4" ry="6"/></g>
      <path d="M0 52Q30 46 60 52T120 52V80H0Z" fill="#e7b866"/>
      <g transform="translate(14 64)" fill="#8b5a3c"><rect width="10" height="8" rx="1.5"/><rect x="12" width="10" height="8" rx="1.5"/></g>
      <text x="19" y="66" font-size="7" text-anchor="middle">🍓</text><text x="31" y="66" font-size="7" text-anchor="middle">🥕</text>
      <g transform="translate(62 72)"><ellipse rx="5" ry="1.8" fill="rgba(0,0,0,.2)"/><rect x="-3.5" y="-11" width="7" height="7" rx="2" fill="#2fa59a"/><circle cy="-14" r="4" fill="#f0c8a0"/><ellipse cy="-17" rx="6" ry="1.6" fill="#e8d9a8"/><path d="M-3 -17a3 3 0 0 1 6 0z" fill="#e8d9a8"/></g>
      <g transform="translate(78 72)"><ellipse rx="5" ry="1.8" fill="rgba(0,0,0,.2)"/><rect x="-3.5" y="-11" width="7" height="7" rx="2" fill="#e86a8a"/><circle cy="-14" r="4" fill="#f2c7a5"/><circle cy="-18.5" r="2" fill="#7a3b1e"/></g>
      <text x="71" y="56" font-size="7" text-anchor="middle">❤️</text>
      <text x="60" y="14" font-size="14" font-weight="900" text-anchor="middle" fill="#fff" stroke="#b5653a" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="2">CITYS</text>
    </svg>`,
    load: () => import('./citys/index'),
  },
  {
    id: 'tower-defence',
    title: 'Tower Defence',
    tagline: '6 kinds of thieves come for your orbs. Build turrets, infernos, lasers, comets, meteorites and teslas to stop them.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#86cf5e"/>
      <path d="M-4 22H40V60H96V40H124" stroke="#2b1d3a" stroke-width="15" fill="none" stroke-linejoin="round"/>
      <path d="M-4 22H40V60H96V40H124" stroke="#ecd29a" stroke-width="11" fill="none" stroke-linejoin="round"/>
      <path d="M0 8Q16 8 14 22Q16 36 0 36Z" fill="#7d7468" stroke="#2b1d3a" stroke-width="1.5"/><path d="M0 14Q9 14 8 22Q9 30 0 30Z" fill="#1b1324"/>
      <ellipse cx="106" cy="44" rx="13" ry="5" fill="#b9a6d9" stroke="#2b1d3a" stroke-width="1.5"/>
      <g stroke="#2b1d3a" stroke-width=".8" fill="#9ff4ff"><circle cx="101" cy="40" r="3"/><circle cx="107" cy="40" r="3"/><circle cx="113" cy="40" r="3"/><circle cx="104" cy="35" r="3"/><circle cx="110" cy="35" r="3"/><circle cx="107" cy="30" r="3"/></g>
      <g transform="translate(40 40)"><path d="M-5-4l-6-5 4 6M5-4l6-5-4 6" fill="#6fcf4f" stroke="#2b1d3a" stroke-width="1.2"/><circle r="6.5" fill="#6fcf4f" stroke="#2b1d3a" stroke-width="1.5"/><circle cx="-1.5" cy="-1.5" r="1.6" fill="#fff"/><circle cx="2.5" cy="-1.5" r="1.6" fill="#fff"/><circle cx="-1.2" cy="-1.3" r=".8"/><circle cx="2.8" cy="-1.3" r=".8"/><circle cy="-12" r="3" fill="#9ff4ff" stroke="#2b1d3a" stroke-width=".8"/></g>
      <g transform="translate(66 60)"><circle r="6" fill="#ff5d5d" stroke="#2b1d3a" stroke-width="1.5"/><circle cx="2" cy="-1" r="1.4" fill="#fff"/></g>
      <g transform="translate(24 46)"><rect x="-9" y="-7" width="18" height="16" rx="4" fill="#c9b89a" stroke="#2b1d3a" stroke-width="1.5"/><rect x="0" y="-3" width="12" height="4" rx="1.5" fill="#3b6fb0" stroke="#2b1d3a" stroke-width="1.2" transform="rotate(-20)"/><circle r="5.5" fill="#5aa9ff" stroke="#2b1d3a" stroke-width="1.5"/></g>
      <g transform="translate(68 30)"><rect x="-9" y="-5" width="18" height="16" rx="4" fill="#c9b89a" stroke="#2b1d3a" stroke-width="1.5"/><path d="M-4 8l2-14h4l2 14z" fill="#9a6a3a" stroke="#2b1d3a" stroke-width="1.2"/><circle cy="-9" r="4" fill="#7ae8ff" stroke="#2b1d3a" stroke-width="1.3"/></g>
      <path d="M71 21L77 34L72 38L66 54" stroke="#7ae8ff" stroke-width="2.2" fill="none"/><path d="M71 21L77 34L72 38L66 54" stroke="#fff" stroke-width=".8" fill="none"/>
      <text x="60" y="12" font-size="11" font-weight="900" text-anchor="middle" fill="#ffe066" stroke="#2b1d3a" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">TOWER DEFENCE</text>
    </svg>`,
    load: () => import('./tower-defence/index'),
  },
  {
    id: 'booty-man',
    title: 'Booty Man',
    tagline: 'Owen and Remy (1 or 2 players) walk 250 tiles with wands to get the Great Booty back from the Dark Wizard. Earn O-coins for buffs.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2e1f5c"/>
      <path d="M0 58L60 28L120 58L60 88Z" fill="#7cc65a"/><path d="M20 58L60 38L100 58L60 78Z" fill="#72bd52"/>
      <path d="M38 66L84 43L90 46L44 69Z" fill="#d9bf8a"/>
      <rect x="92" y="6" width="14" height="40" fill="#2a2240"/><path d="M89 6L99 -6L109 6Z" fill="#1a1430"/><rect x="97" y="16" width="4" height="5" fill="#c27aff"/>
      <g transform="translate(40 60)"><ellipse rx="6" ry="2.4" fill="rgba(0,0,0,.25)"/><rect x="-3" y="-8" width="2" height="5" fill="#f1c9a0"/><rect x="1" y="-8" width="2" height="5" fill="#f1c9a0"/><rect x="-3.4" y="-11" width="6.8" height="4" fill="#c9a56a"/><rect x="-4" y="-19" width="8" height="9" rx="2" fill="#3fae5a"/><circle cy="-23" r="4.6" fill="#f1c9a0"/><g fill="#7a4a22"><circle cx="-3.5" cy="-25.5" r="2"/><circle cx="0" cy="-27.5" r="2"/><circle cx="3.5" cy="-25.5" r="2"/><circle cx="-4.3" cy="-22.5" r="1.6"/></g><path d="M4 -17L13 -24" stroke="#7a4a22" stroke-width="1.4"/><circle cx="13.5" cy="-24.5" r="2" fill="#fff3a0"/></g>
      <g transform="translate(58 66)"><ellipse rx="6" ry="2.4" fill="rgba(0,0,0,.25)"/><rect x="-3" y="-11" width="2.4" height="10" fill="#2f4f8f"/><rect x=".6" y="-11" width="2.4" height="10" fill="#2f4f8f"/><rect x="-4" y="-21" width="8" height="10" rx="2" fill="#e0603a"/><circle cy="-26" r="4.8" fill="#f1c9a0"/><path d="M-5 -26a5 5 0 0 1 10 0v-1.5h-10z" fill="#16141a"/><rect x="-5" y="-29.5" width="10" height="2.5" fill="#16141a"/><rect x="-1" y="-27" width="2.6" height="2" fill="none" stroke="#000" stroke-width=".8"/><rect x="2.2" y="-27" width="2.6" height="2" fill="none" stroke="#000" stroke-width=".8"/><path d="M4 -18L12 -26" stroke="#7a4a22" stroke-width="1.4"/><circle cx="12.5" cy="-26.5" r="2" fill="#9fe8ff"/></g>
      <path d="M71 40L94 22" stroke="#9fe8ff" stroke-width="2.5" opacity=".8"/>
      <circle cx="18" cy="14" r="6" fill="#ff9a1f" stroke="#a24d00" stroke-width="1.3"/><circle cx="18" cy="14" r="2.6" fill="none" stroke="#fff6d8" stroke-width="1.6"/>
      <text x="56" y="16" font-size="14" font-weight="900" text-anchor="middle" fill="#ffcf3a" stroke="#9a4a0a" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">BOOTY MAN</text>
    </svg>`,
    load: () => import('./booty-man/index'),
  },
  {
    id: 'bauk-bauk',
    title: 'Bauk, bauk!',
    tagline: 'Make your farmer, collect eggs off the belt, sell them, buy chickens and merge them into better ones.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fd3ff"/>
      <circle cx="104" cy="14" r="16" fill="#ffe77a" opacity=".5"/><circle cx="104" cy="14" r="9" fill="#ffd84a"/>
      <ellipse cx="30" cy="14" rx="12" ry="5" fill="#fff"/><ellipse cx="40" cy="12" rx="8" ry="4" fill="#fff"/>
      <rect y="30" width="120" height="50" fill="#7cc75a"/>
      <rect x="6" y="46" width="92" height="9" rx="3" fill="#3a3f47"/>
      <path d="M14 48l3 2.5-3 2.5M30 48l3 2.5-3 2.5M46 48l3 2.5-3 2.5M62 48l3 2.5-3 2.5M78 48l3 2.5-3 2.5" stroke="#f2b51c" stroke-width="1.5" fill="none"/>
      <ellipse cx="38" cy="50" rx="2.5" ry="3.2" fill="#fbf6ea"/><ellipse cx="70" cy="50" rx="2.5" ry="3.2" fill="#d9a06a"/>
      <rect x="96" y="40" width="20" height="16" rx="2" fill="#9c6a36"/><rect x="95" y="36" width="22" height="7" rx="3" fill="#b57d42"/><rect x="104" y="42" width="4" height="4" fill="#e0b040"/>
      <g transform="translate(26 38)"><path d="M-8 0l-5-6-1 6z" fill="#e3e0d4"/><ellipse rx="8" ry="6" fill="#fbfaf4"/><circle cx="6" cy="-5" r="4" fill="#fbfaf4"/><circle cx="6" cy="-9" r="1.8" fill="#e8302a"/><path d="M9-6l4 1-4 1z" fill="#f5a623"/><circle cx="7" cy="-6" r=".8" fill="#111"/></g>
      <g transform="translate(58 38)"><path d="M-8 0l-5-6-1 6z" fill="#8f5428"/><ellipse rx="8" ry="6" fill="#b8733c"/><circle cx="6" cy="-5" r="4" fill="#b8733c"/><circle cx="6" cy="-9" r="1.8" fill="#e8302a"/><path d="M9-6l4 1-4 1z" fill="#f5a623"/><circle cx="7" cy="-6" r=".8" fill="#111"/></g>
      <g transform="translate(40 74)"><rect x="-5" y="-14" width="10" height="11" rx="3" fill="#e74c3c"/><circle cy="-18" r="5" fill="#f1c9a0"/><ellipse cy="-22" rx="9" ry="2.2" fill="#e8c46a"/><ellipse cy="-24" rx="5" ry="3" fill="#f0d27c"/><rect x="-7" y="-9" width="14" height="6" rx="2" fill="#b7803e"/></g>
      <text x="82" y="72" font-size="12" font-weight="900" text-anchor="middle" fill="#fff" stroke="#c0392b" stroke-width="1.2" paint-order="stroke" font-family="sans-serif">BAUK!</text>
    </svg>`,
    load: () => import('./bauk-bauk/index'),
  },
  {
    id: 'lavalanche',
    title: 'Lavalanche',
    tagline: 'Scoop lava from a volcano, hire salamanders, golems and dragons to make more, and set off Mega Eruptions. Numbers go up!',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#3a1f4a"/><rect y="40" width="120" height="40" fill="#5a2a3a" opacity=".5"/>
      <circle cx="18" cy="12" r="1" fill="#fff8e0"/><circle cx="96" cy="8" r="1.2" fill="#fff8e0"/><circle cx="108" cy="30" r=".9" fill="#fff8e0"/>
      <path d="M14 68Q36 46 50 22H70Q84 46 106 68Z" fill="#6e5046" stroke="#2a1a16" stroke-width="2"/>
      <path d="M54 23Q50 44 38 68" stroke="#ff9a2a" stroke-width="4" fill="none"/><path d="M66 23Q72 44 84 68" stroke="#ff9a2a" stroke-width="4" fill="none"/>
      <ellipse cx="60" cy="22" rx="10" ry="3" fill="#ffe36b"/>
      <circle cx="56" cy="10" r="3" fill="#ffcf3a"/><circle cx="66" cy="6" r="2.5" fill="#ff7a1a"/><circle cx="62" cy="14" r="2" fill="#ffcf3a"/><circle cx="50" cy="4" r="2" fill="#ff5a1a"/>
      <rect y="68" width="120" height="12" fill="#2a1a14"/><ellipse cx="60" cy="69" rx="40" ry="3" fill="#ff6a1a"/>
      <text x="20" y="78" font-size="10" text-anchor="middle">🦎</text><text x="100" y="78" font-size="10" text-anchor="middle">🗿</text>
      <text x="92" y="22" font-size="13" text-anchor="middle">🐉</text>
      <text x="22" y="34" font-size="11" font-weight="900" fill="#ffd24a" stroke="#7a2400" stroke-width="1" paint-order="stroke" font-family="sans-serif">+999</text>
    </svg>`,
    load: () => import('./lavalanche/index'),
  },
  {
    id: 'factori-owen',
    title: 'Factori-owen',
    tagline: 'Mine Owen ore, smelt Owen plates and automate everything.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#4f7a43"/>
      <rect x="0" y="36" width="120" height="12" fill="#2c3138"/>
      <g stroke="#3fc1b0" stroke-width="2.5" fill="none" opacity=".8">
        <path d="M14 38l5 4-5 4M34 38l5 4-5 4M54 38l5 4-5 4M74 38l5 4-5 4M94 38l5 4-5 4"/>
      </g>
      <circle cx="28" cy="42" r="4" fill="#4f63b8"/><circle cx="64" cy="42" r="4" fill="#9fb0e6"/><circle cx="100" cy="42" r="4" fill="#4f63b8"/>
      <rect x="6" y="6" width="28" height="26" rx="4" fill="#7b6a58"/><circle cx="20" cy="18" r="7" fill="#c9b79c"/>
      <rect x="80" y="54" width="30" height="22" rx="4" fill="#8f8173"/><rect x="88" y="64" width="14" height="8" rx="3" fill="#ffb347"/>
      <circle cx="56" cy="16" r="9" fill="none" stroke="#e3b341" stroke-width="5" stroke-dasharray="4 3"/>
      <text x="56" y="20" font-size="10" font-weight="900" text-anchor="middle" fill="#dbe3ff" font-family="sans-serif">O</text>
    </svg>`,
    load: () => import('./factori-owen/index'),
  },
  {
    id: 'space-defender',
    title: 'Space Defender',
    tagline: 'Hold out on a platform in space: shoot asteroids, catch their stone and build.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#05060f"/>
      <g fill="#fff8e0"><circle cx="10" cy="10" r="1"/><circle cx="34" cy="68" r="1.2"/><circle cx="104" cy="12" r="1"/><circle cx="112" cy="58" r="1.3"/><circle cx="62" cy="6" r=".8"/><circle cx="8" cy="50" r=".9"/></g>
      <g transform="translate(38 30)">
        <rect width="44" height="34" rx="2" fill="#5d6577"/>
        <path d="M11 0V34M22 0V34M33 0V34M0 11H44M0 22H44" stroke="#3e4454" stroke-width="1.2"/>
        <rect x="16" y="11" width="12" height="12" rx="2" fill="#a0713f" stroke="#6b4626" stroke-width="1.5"/>
        <circle cx="10" cy="27" r="3.5" fill="#e9eef7"/><circle cx="10" cy="27" r="2" fill="#6fb6ff"/>
      </g>
      <path d="M82 40L104 22" stroke="#c9b79c" stroke-width="2"/><circle cx="105" cy="21" r="3" fill="none" stroke="#c9b79c" stroke-width="1.5"/>
      <path d="M20 22l4-5 5 1 2 5-3 4-6 0z" fill="#8a7d70"/><path d="M90 66l3-4 4 1 1 4-3 2z" fill="#8a7d70"/>
      <path d="M48 30L30 18" stroke="#ffe066" stroke-width="1.5" stroke-dasharray="3 2"/>
    </svg>`,
    load: () => import('./space-defender/index'),
  },
  {
    id: 'north-pole',
    title: 'North Pole Village',
    tagline: 'Chop trees, build fences and keep the polar bears out of your village.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#eaf2fa"/>
      <g fill="#245c43"><path d="M10 40l9-22 9 22z"/><path d="M96 36l8-20 8 20z"/><path d="M100 70l7-16 7 16z"/></g>
      <g fill="#fff"><path d="M19 18l3 8h-6z"/><path d="M104 16l3 7h-6z"/></g>
      <path d="M44 34l16-14 16 14z" fill="#b8362c"/><rect x="47" y="34" width="26" height="18" fill="#7a4a28"/>
      <rect x="57" y="42" width="7" height="10" fill="#3e2412"/><rect x="50" y="38" width="5" height="5" fill="#ffd27a"/>
      <g stroke="#8a5a32" stroke-width="3"><path d="M34 60H86M34 66H86"/></g>
      <g fill="#5a3a20"><rect x="33" y="56" width="4" height="13"/><rect x="51" y="56" width="4" height="13"/><rect x="69" y="56" width="4" height="13"/><rect x="85" y="56" width="4" height="13"/></g>
      <g transform="translate(18 66)"><ellipse rx="11" ry="7" fill="#f6f6f0" stroke="#b8bcc4"/><circle cx="10" cy="-3" r="5" fill="#f6f6f0" stroke="#b8bcc4"/><circle cx="13" cy="-3" r="1.2" fill="#111"/></g>
      <g fill="#fff"><circle cx="30" cy="10" r="1.5"/><circle cx="80" cy="8" r="1.2"/><circle cx="64" cy="70" r="1.3"/><circle cx="90" cy="48" r="1"/></g>
    </svg>`,
    load: () => import('./north-pole/index'),
  },
  {
    id: 'hoardfire',
    title: 'Hoardfire',
    tagline: 'Tap a cave full of gold, hatch 9 kinds of dragons that hoard it for you, tap one to ride it, catch flying treasure chests and grow the biggest hoard.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2a1830"/>
      <path d="M0 0H120V8L112 20L104 8L92 16L84 6L70 22L60 6L48 18L38 6L26 14L16 4L8 18L0 8Z" fill="#150c1c"/>
      <circle cx="60" cy="66" r="40" fill="#ffb02e" opacity=".22"/>
      <path d="M20 80Q36 46 60 44Q84 46 100 80Z" fill="#ffc22e" stroke="#6b4108" stroke-width="2"/>
      <g fill="#ffe27a" stroke="#a8700c" stroke-width="1"><ellipse cx="44" cy="66" rx="4" ry="2.4"/><ellipse cx="62" cy="56" rx="4" ry="2.4"/><ellipse cx="74" cy="68" rx="4" ry="2.4"/><ellipse cx="54" cy="74" rx="4" ry="2.4"/></g>
      <path d="M58 50l3-6 3 6-3 3z" fill="#ff4f6a" stroke="#2a1a10"/><path d="M82 72l2-4 2 4-2 2z" fill="#4fb8ff" stroke="#2a1a10"/>
      <g transform="translate(64 26)" stroke="#2a1a10" stroke-width="1.4" stroke-linejoin="round">
        <path d="M-6 0Q-16 8 -22 0" fill="none" stroke-width="4"/><path d="M-6 0Q-16 8 -22 0" fill="none" stroke="#ff6a2b" stroke-width="2"/>
        <path d="M-2-3L-10-16Q-2-10 6-14L4-3Z" fill="#c2341a"/>
        <ellipse rx="10" ry="6.5" fill="#ff6a2b"/><ellipse cx="2" cy="3" rx="7" ry="3" fill="#ffd27a" stroke="none"/>
        <path d="M6-4Q10-7 11-11L15-8Q12-3 8 1Z" fill="#ff6a2b"/>
        <path d="M10-14l-3-6 5 5" fill="#ffd27a"/><ellipse cx="14" cy="-11" rx="5.5" ry="4.5" fill="#ff6a2b"/>
        <circle cx="14" cy="-12" r="1.6" fill="#fff" stroke="none"/><circle cx="14.6" cy="-12" r=".8" fill="#2a1a10" stroke="none"/>
        <path d="M19-10Q26-12 30-8Q25-6 19-8Z" fill="#ffd84a" stroke="#ff7a1a"/>
      </g>
      <g transform="translate(22 34)" stroke="#2a1a10" stroke-width="1.2"><ellipse rx="6" ry="4" fill="#7fd7ff"/><path d="M-1-2L-6-10L4-4Z" fill="#3f8fd9"/><circle cx="7" cy="-4" r="3.4" fill="#7fd7ff"/></g>
      <text x="46" y="14" font-size="11" font-weight="900" text-anchor="middle" fill="#ffd84a" stroke="#6b2a08" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1.5">HOARDFIRE</text>
    </svg>`,
    load: () => import('./hoardfire/index'),
  },
  {
    id: 'jobville',
    title: 'Jobville',
    tagline: 'Explore a huge village, pick a job off the job board and spend your $ on shop upgrades.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#7cc35b"/>
      <rect x="0" y="50" width="120" height="8" fill="#cdb994"/><rect x="56" y="0" width="8" height="80" fill="#cdb994"/>
      <rect x="6" y="8" width="20" height="16" fill="#f2d7b6"/><rect x="4" y="6" width="24" height="11" fill="#b5483a"/>
      <rect x="32" y="8" width="20" height="16" fill="#c9dcef"/><rect x="30" y="6" width="24" height="11" fill="#3f6aa1"/>
      <rect x="70" y="6" width="44" height="26" fill="#ffe08a"/><rect x="68" y="4" width="48" height="16" fill="#d04a7a"/>
      <rect x="80" y="8" width="24" height="8" rx="2" fill="#fff"/><text x="92" y="15" font-size="7" font-weight="900" text-anchor="middle" fill="#d04a7a" font-family="sans-serif">SHOP</text>
      <rect x="14" y="32" width="28" height="12" fill="#9a6435" stroke="#5a3418" stroke-width="1.5"/>
      <rect x="17" y="35" width="6" height="6" fill="#fff8dc"/><rect x="25" y="34" width="6" height="6" fill="#e0f0ff"/><rect x="33" y="35" width="6" height="6" fill="#ffe0e0"/>
      <circle cx="88" cy="66" r="9" fill="#1f8a4c" stroke="#fff" stroke-width="2"/><text x="88" y="70" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" font-family="sans-serif">$</text>
      <circle cx="60" cy="64" r="4" fill="#f1c27d"/><rect x="56" y="67" width="8" height="7" rx="2" fill="#e74c3c"/>
      <circle cx="10" cy="68" r="7" fill="#2e7d32"/><circle cx="110" cy="44" r="6" fill="#2e7d32"/>
    </svg>`,
    load: () => import('./jobville/index'),
  },
  {
    id: 'survivle',
    title: 'Survivle',
    tagline: 'Explore a huge land and beat the Dark Beast before the world goes black.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2a2140"/>
      <path d="M0 60L30 45L60 60L30 75Z" fill="#63b04b"/><path d="M0 60L30 75V80H0Z" fill="#8a6c4c"/>
      <path d="M50 40L80 25L110 40L80 55Z" fill="#918c84"/><path d="M50 40L80 55V80H50Z" fill="#77726b"/><path d="M80 55L110 40V80H80Z" fill="#5f5b55"/>
      <rect x="70" y="14" width="20" height="18" fill="#8c8996"/><path d="M68 14h4v-4h4v4h4v-4h4v4h4v-4h4v4h-24z" fill="#8c8996"/>
      <circle cx="80" cy="10" r="9" fill="#1a0b28"/><circle cx="80" cy="10" r="9" fill="none" stroke="#9b3ad6" stroke-width="2" opacity=".7"/>
      <circle cx="77" cy="9" r="1.5" fill="#ff4fd8"/><circle cx="83" cy="9" r="1.5" fill="#ff4fd8"/>
      <g transform="translate(28 58)">
        <rect x="-4" y="-6" width="3" height="7" fill="#2f7d31"/><rect x="1" y="-6" width="3" height="7" fill="#2f7d31"/>
        <rect x="-5" y="-15" width="10" height="10" rx="3" fill="#3e9b3a"/>
        <circle cx="0" cy="-19" r="5" fill="#f0c7a0"/><path d="M-6-17Q-6-26 0-25Q6-26 6-17L4-20Q0-23-4-20Z" fill="#1b4a20"/>
        <rect x="6" y="-24" width="2" height="12" fill="#b98b52" transform="rotate(25 7 -14)"/>
      </g>
      <g transform="translate(12 44)"><rect x="-1.5" y="0" width="3" height="8" fill="#6b4424"/><circle cx="0" cy="-3" r="6" fill="#3f9440"/></g>
    </svg>`,
    load: () => import('./survivle/index'),
  },
  {
    id: 'robopoculeps',
    title: 'Robopoculeps',
    tagline: 'Dig in a mine and build flying robots that mine for you.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#3e332b"/>
      <rect width="120" height="14" fill="#1d1714"/><rect y="10" width="120" height="5" fill="#4a3c33"/>
      <rect x="10" y="2" width="30" height="20" fill="#2b1b10" stroke="#5b3a1f" stroke-width="2"/><rect x="8" y="20" width="34" height="5" fill="#8a5a2b"/>
      <circle cx="25" cy="13" r="4" fill="#f1c9a0"/><path d="M20 10h10l-3-7z" fill="#1b2a6b"/><circle cx="25" cy="6" r="1" fill="#ffe36b"/>
      <path d="M78 58l8-12 14 2 6 12-10 8-16-2z" fill="#8b8580"/><circle cx="88" cy="56" r="2" fill="#b9b3ad"/><circle cx="96" cy="60" r="2" fill="#b9b3ad"/>
      <path d="M100 66l4-6 8 1 2 6-6 4z" fill="#6f665c"/><circle cx="107" cy="65" r="1.6" fill="#ffd23f"/>
      <g transform="translate(70 34)"><path d="M0-11v-4" stroke="#d9dde3" stroke-width="1.5"/><ellipse cy="-15" rx="10" ry="1.5" fill="#d9dde3"/>
        <ellipse rx="11" ry="9" fill="#b8c0cc"/><ellipse cx="1" cy="-1" rx="7" ry="4" fill="#16222c"/><rect x="-3" y="-3" width="2" height="2" fill="#e0e0e0"/><rect x="2" y="-3" width="2" height="2" fill="#e0e0e0"/>
        <path d="M0 8L10 20" stroke="#ff7a50" stroke-width="1.5" stroke-dasharray="2 1.5"/></g>
      <rect x="6" y="62" width="40" height="10" fill="#3a3f45"/><path d="M12 64l4 3-4 3M24 64l4 3-4 3M36 64l4 3-4 3" stroke="#e8b33a" stroke-width="1.5" fill="none"/>
      <rect x="48" y="60" width="14" height="14" fill="#2f8a4c"/><text x="55" y="71" font-size="10" font-weight="900" text-anchor="middle" fill="#d4ffda" font-family="sans-serif">$</text>
    </svg>`,
    load: () => import('./robopoculeps/index'),
  },
  {
    id: 'survivle-long',
    title: 'Survivle (Long Edition)',
    tagline: 'Survivle, but bigger: a 3× tougher Dark Beast, the Sword of Light, raider camps and 25 more things to find.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#1d2140"/>
      <path d="M0 62L34 46L68 62L34 78Z" fill="#63b04b"/><path d="M0 62L34 78V80H0Z" fill="#8a6c4c"/>
      <path d="M58 44L88 30L118 44L88 58Z" fill="#a8895a"/>
      <g transform="translate(88 44)">
        <path d="M-6 2l-3-9M6 2l3-9M-6-6l-3 9M6-6l3 9" stroke="#6b4424" stroke-width="1.6"/>
        <circle cx="-9" cy="-7" r="2" fill="#e0302a"/><circle cx="9" cy="-7" r="2" fill="#e0302a"/>
        <ellipse cx="0" cy="0" rx="5" ry="2.5" fill="#6a6460"/>
        <path d="M0-1q-4-4 0-10q4 6 0 10z" fill="#ffa530"/><path d="M0-1q-2-3 0-6q2 3 0 6z" fill="#ffe27a"/>
      </g>
      <g transform="translate(60 40)">
        <rect x="-14" y="-4" width="28" height="6" rx="2" fill="#6e6a78"/>
        <rect x="-1.5" y="-30" width="3" height="27" fill="#fff7c8"/><rect x="-6" y="-31" width="12" height="2.5" fill="#e0b53c"/><rect x="-1.2" y="-38" width="2.4" height="7" fill="#3b6fcb"/>
        <path d="M-8-38L8-38L4 0L-4 0Z" fill="#fff2a0" opacity=".25"/>
      </g>
      <g transform="translate(30 62)">
        <rect x="-4" y="-6" width="3" height="7" fill="#2f7d31"/><rect x="1" y="-6" width="3" height="7" fill="#2f7d31"/>
        <rect x="-5" y="-15" width="10" height="10" rx="3" fill="#dfe5ec"/>
        <circle cx="0" cy="-19" r="5" fill="#f0c7a0"/><path d="M-6-17Q-6-26 0-25Q6-26 6-17L4-20Q0-23-4-20Z" fill="#1b4a20"/>
        <ellipse cx="-7" cy="-10" rx="4" ry="5" fill="#3b6fcb" stroke="#e0b53c" stroke-width="1.2"/>
      </g>
      <text x="60" y="14" font-size="9" font-weight="900" text-anchor="middle" fill="#fff2a0" font-family="sans-serif" letter-spacing="2">LONG EDITION</text>
    </svg>`,
    load: () => import('./survivle-long/index'),
  },
  {
    id: 'emberwild',
    title: 'Emberwild',
    tagline: 'Roam a wild land, mine and build with blocks, and automate drills, belts and furnaces to relight four lost beacons.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2b3a5a"/>
      <path d="M0 52L30 38L60 50L92 30L120 44V80H0Z" fill="#4f9440"/>
      <path d="M0 62L40 52L80 64L120 54V80H0Z" fill="#72b54e"/>
      <rect x="84" y="26" width="16" height="14" fill="#b9b1a0"/><rect x="82" y="23" width="20" height="4" fill="#857d6b"/>
      <path d="M86 23q0-10 6-15q6 5 6 15z" fill="#ff7a1a"/><path d="M89 23q0-5 3-8q3 3 3 8z" fill="#ffe27a"/>
      <path d="M86 23L80 0H104L98 23Z" fill="rgba(255,190,80,.2)"/>
      <rect x="10" y="56" width="11" height="11" fill="#d39a3a"/><rect x="10" y="53" width="11" height="4" fill="#e8b860"/>
      <rect x="21" y="60" width="34" height="6" fill="#33383e"/><path d="M26 61l3 2-3 2M36 61l3 2-3 2M46 61l3 2-3 2" stroke="#d9a632" stroke-width="1.2" fill="none"/>
      <rect x="55" y="54" width="13" height="13" fill="#a19b92"/><rect x="58" y="61" width="7" height="4" rx="1" fill="#ff8a2a"/>
      <rect x="104" y="58" width="10" height="10" fill="#a39f97"/><rect x="104" y="55" width="10" height="4" fill="#c4c0b8"/><rect x="107" y="60" width="3" height="2" fill="#e8803e"/>
      <circle cx="30" cy="40" r="7" fill="#3f8a3a"/><rect x="29" y="44" width="2.5" height="6" fill="#6b4424"/>
      <g transform="translate(74 60)"><rect x="-3" y="-8" width="6" height="7" rx="1.5" fill="#2f8a74"/><circle cy="-11" r="3.2" fill="#f0c7a0"/><path d="M-3.4 -11.5a3.4 3.4 0 0 1 6.8 0z" fill="#e0b04a"/><path d="M-3 -8L-4 -1H4L3 -8Z" fill="#c4462f" opacity=".85"/></g>
      <g fill="#fff8e0"><circle cx="14" cy="10" r=".9"/><circle cx="48" cy="6" r="1"/><circle cx="66" cy="16" r=".8"/></g>
    </svg>`,
    load: () => import('./emberwild/index'),
  },
  {
    id: 'md',
    title: 'M.D.',
    tagline: 'Monster Dungeons: a blocky dungeon crawler with traders, many weapons, dungeon maps and five guardians to beat.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#0e0b14"/>
      <path d="M60 30L110 55L60 80L10 55Z" fill="#4a534d"/><path d="M60 30L85 42.5L60 55L35 42.5Z" fill="#56605a"/>
      <path d="M10 55L60 30V18L10 43Z" fill="#6d7a68"/><path d="M60 30L110 55V43L60 18Z" fill="#3d4a3a"/>
      <path d="M10 43L60 18L110 43" stroke="#8a9a84" stroke-width="1" fill="none"/>
      <rect x="28" y="30" width="3" height="6" fill="#5a3418"/><rect x="27" y="25" width="5" height="6" fill="#ffb347"/><circle cx="29.5" cy="28" r="9" fill="#ffb347" opacity=".18"/>
      <g transform="translate(46 52)"><rect x="-4" y="-2" width="3" height="6" fill="#3a3a52"/><rect x="1" y="-2" width="3" height="6" fill="#3a3a52"/><rect x="-5" y="-10" width="10" height="9" fill="#3f7a5a"/><rect x="-4.5" y="-18" width="9" height="8" fill="#e8b890"/><rect x="-5" y="-19" width="10" height="3" fill="#6b3a1e"/><path d="M5 -8L16 -18" stroke="#b0a090" stroke-width="2.5"/></g>
      <g transform="translate(78 50)"><rect x="-6" y="-12" width="12" height="11" fill="#77806e"/><rect x="-6.5" y="-13" width="13" height="3" fill="#5f9a3a"/><rect x="-4" y="-8" width="2.5" height="2" fill="#ffe24a"/><rect x="1.5" y="-8" width="2.5" height="2" fill="#ffe24a"/></g>
      <g transform="translate(92 36)"><rect x="-4" y="-4" width="8" height="7" fill="#3a2a4a"/><rect x="-11" y="-3" width="7" height="2" fill="#5a3a6e"/><rect x="4" y="-3" width="7" height="2" fill="#5a3a6e"/><rect x="-2.5" y="-2" width="1.6" height="1.6" fill="#ff3a5a"/><rect x="1" y="-2" width="1.6" height="1.6" fill="#ff3a5a"/></g>
      <circle cx="100" cy="68" r="2.5" fill="#ffd84a"/><circle cx="20" cy="64" r="2" fill="#ffd84a"/>
      <text x="60" y="13" font-size="12" font-weight="900" text-anchor="middle" fill="#ffd04a" stroke="#2a1206" stroke-width="1" paint-order="stroke" font-family="sans-serif" letter-spacing="1">M.D.</text>
    </svg>`,
    load: () => import('./md/index'),
  },
  {
    id: 'explorer',
    title: 'Explorer',
    tagline: 'A whole round 3D earth: mine, craft, build factories, visit villages, rent a car and launch a rocket to space.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8ec9ff"/>
      <path d="M0 50L20 30L34 40L52 18L70 38L84 28L120 52V80H0Z" fill="#8a8a80"/>
      <path d="M44 26L52 18L60 26L56 28L52 24L48 28Z" fill="#f4f8fb"/>
      <path d="M0 58Q30 50 60 58T120 56V80H0Z" fill="#6db04a"/>
      <path d="M0 70Q40 64 80 70T120 68V80H0Z" fill="#3f8a35"/>
      <rect x="86" y="44" width="16" height="12" fill="#e8d5b7"/><path d="M84 45L94 37L104 45Z" fill="#a83a2c"/>
      <g transform="translate(18 56)"><rect x="-1.5" y="0" width="3" height="8" fill="#7a5230"/><path d="M-7 2L0-14L7 2Z" fill="#245c3a"/></g>
      <g transform="translate(30 60)"><rect x="-1.5" y="0" width="3" height="7" fill="#7a5230"/><circle cy="-4" r="7" fill="#4c9a3a"/></g>
      <g transform="translate(62 62)"><rect x="-3" y="-8" width="6" height="7" rx="1.5" fill="#ffd23f"/><circle cy="-11" r="3.2" fill="#f1c9a0"/><rect x="-3" y="-1" width="2.4" height="5" fill="#3a4a6a"/><rect x=".6" y="-1" width="2.4" height="5" fill="#3a4a6a"/></g>
      <g transform="translate(104 20) rotate(20)"><rect x="-3" y="-10" width="6" height="16" rx="2" fill="#f0f0f4"/><path d="M-3-10L0-16L3-10Z" fill="#d03030"/><path d="M-2 6Q0 14 2 6Z" fill="#ffb030"/></g>
      <circle cx="16" cy="14" r="7" fill="#fff4b0"/>
      <text x="60" y="13" font-size="11" font-weight="900" text-anchor="middle" fill="#ffe066" stroke="#7a3a0a" stroke-width="1" paint-order="stroke" font-family="sans-serif" letter-spacing="2">EXPLORER</text>
    </svg>`,
    load: () => import('./explorer/index'),
  },
  {
    id: 'thunder-drift',
    title: 'Thunder Drift',
    tagline: 'A 3D racer: drift for mini-turbos, hit boost pads, fly off jumps and beat 5 rivals on 4 tracks.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="tdsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a1a7a"/><stop offset="1" stop-color="#ff8a4a"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#tdsky)"/>
      <path d="M0 52L22 40L40 46L66 30L90 42L120 34V80H0Z" fill="#7a3a8a" opacity=".6"/>
      <path d="M30 80L56 40H64L90 80Z" fill="#3a3448"/><path d="M59 44h2v6h-2zM58.6 56h2.8v9h-2.8zM58 71h4v9h-4z" fill="#ffd84a"/>
      <path d="M30 80L56 40" stroke="#ff3b5a" stroke-width="2.5" stroke-dasharray="3 3"/><path d="M90 80L64 40" stroke="#ff3b5a" stroke-width="2.5" stroke-dasharray="3 3"/>
      <g transform="translate(60 62)"><path d="M-14 4l-8 3M-12 0l-10 0" stroke="#4cc9ff" stroke-width="2" stroke-linecap="round"/><rect x="-11" y="-4" width="22" height="9" rx="3" fill="#ffd23f" stroke="#2a1a0a" stroke-width="1.2"/><path d="M-6 -4l3 -5h7l3 5z" fill="#1a2a44" stroke="#2a1a0a" stroke-width="1"/><rect x="-1.5" y="-4" width="3" height="9" fill="#fff"/><circle cx="-7" cy="5" r="2.6" fill="#18181c"/><circle cx="7" cy="5" r="2.6" fill="#18181c"/><rect x="-12" y="-7" width="24" height="2" rx="1" fill="#ffd23f" stroke="#2a1a0a" stroke-width=".8"/></g>
      <g fill="#d06bff"><circle cx="44" cy="70" r="1.6"/><circle cx="40" cy="66" r="1.1"/><circle cx="47" cy="74" r="1.2"/></g>
      <path d="M100 6L92 20h6l-4 12 12-16h-7l5-10z" fill="#fff36a" stroke="#7a3a0a" stroke-width="1"/>
      <text x="56" y="16" font-size="13" font-weight="900" font-style="italic" text-anchor="middle" fill="#ffe36a" stroke="#2a0a3a" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">THUNDER DRIFT</text>
    </svg>`,
    load: () => import('./thunder-drift/index'),
  },
  {
    id: 'mob-delvers',
    title: 'Mob Delvers',
    tagline: 'Team up to 4, beat 8 missions on 10 difficulties and hunt better gear with your power level.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#1a1426"/>
      <path d="M60 28L112 54L60 80L8 54Z" fill="#3e5a34"/><path d="M60 28L86 41L60 54L34 41Z" fill="#4a6a3c"/>
      <rect x="20" y="40" width="10" height="10" fill="#6a4a2a"/><path d="M18 40l7-7 7 7z" fill="#a33a2a"/>
      <circle cx="96" cy="44" r="5" fill="#e08a2a"/><rect x="95" y="38" width="2" height="3" fill="#3a6a2a"/>
      <g transform="translate(50 56)"><rect x="-4" y="-2" width="3" height="6" fill="#2a3a5a"/><rect x="1" y="-2" width="3" height="6" fill="#2a3a5a"/><rect x="-5" y="-10" width="10" height="9" fill="#2a7ab0"/><rect x="-4.5" y="-18" width="9" height="8" fill="#e8b890"/><rect x="-5" y="-19" width="10" height="3" fill="#3a2a1a"/><path d="M5 -8L16 -20" stroke="#d8e0ff" stroke-width="2.5"/></g>
      <g transform="translate(78 58)"><rect x="-5" y="-14" width="10" height="13" fill="#5a8a4a"/><rect x="-4" y="-9" width="2.5" height="2" fill="#ff3a3a"/><rect x="1.5" y="-9" width="2.5" height="2" fill="#ff3a3a"/><rect x="-4" y="-1" width="3" height="5" fill="#3a4a2a"/><rect x="1" y="-1" width="3" height="5" fill="#3a4a2a"/></g>
      <g fill="#a8f0ff" opacity=".85"><circle cx="66" cy="38" r="2"/><circle cx="30" cy="62" r="1.6"/><circle cx="88" cy="66" r="1.8"/></g>
      <text x="60" y="15" font-size="11" font-weight="900" text-anchor="middle" fill="#ffe08a" stroke="#2a1206" stroke-width="1" paint-order="stroke" font-family="sans-serif" letter-spacing="1">MOB DELVERS</text>
      <text x="104" y="30" font-size="8" font-weight="900" text-anchor="middle" fill="#e8d0ff" font-family="sans-serif">⚡</text>
    </svg>`,
    load: () => import('./mob-delvers/index'),
  },
  {
    id: 'tiny-kingdoms',
    title: 'Tiny Kingdoms',
    tagline: 'Grow a little kingdom and knock down the Black castle. The Black King sends you rude letters, and your answer changes his attack! Up to 4 players.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#47aba9"/>
      <path d="M8 18q4-10 16-10h72q16 0 16 12v42q0 12-14 12H22Q8 74 8 60z" fill="#b8b958" stroke="#e8f4d8" stroke-width="2"/>
      <g transform="translate(22 22)"><rect width="34" height="22" fill="#d9cfa8"/><rect y="-6" width="10" height="10" fill="#3f6aa1"/><rect x="24" y="-6" width="10" height="10" fill="#3f6aa1"/><rect x="10" y="-2" width="14" height="6" fill="#a8743f"/><rect x="13" y="10" width="8" height="12" fill="#5a3a20"/></g>
      <g transform="translate(76 18)"><rect width="22" height="16" fill="#9a9a9a"/><rect y="-6" width="7" height="8" fill="#2c2c38"/><rect x="15" y="-6" width="7" height="8" fill="#2c2c38"/><rect x="8" y="8" width="6" height="8" fill="#2c2c38"/></g>
      <g fill="#2f6b45"><path d="M88 46l7-16 7 16z"/><path d="M98 54l6-14 6 14z"/></g>
      <g fill="#f2c23a"><circle cx="18" cy="60" r="4"/><circle cx="25" cy="63" r="3"/></g>
      <g transform="translate(48 56)"><circle r="6" fill="#4b8ed9"/><path d="M5 -2l12 -10" stroke="#e9eef7" stroke-width="2.5"/></g>
      <g transform="translate(68 52)"><circle r="6" fill="#3a3a48"/><path d="M-5 -2l-10 -8" stroke="#e9eef7" stroke-width="2.5"/></g>
      <g fill="#fff"><ellipse cx="40" cy="70" rx="5" ry="3.5"/><circle cx="44" cy="68" r="2.5"/></g>
    </svg>`,
    load: () => import('./tiny-kingdoms/index'),
  },
  {
    id: 'snatchlings',
    title: 'Snatchlings',
    tagline: 'Buy goofy creatures off the parade, then sneak into friends\' bases and snatch theirs. Join by QR code or online.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#48a34f"/>
      <rect y="30" width="120" height="22" fill="#7a2148"/><rect y="30" width="120" height="3" fill="#e8b33a"/><rect y="49" width="120" height="3" fill="#e8b33a"/>
      <g transform="translate(26 40)"><ellipse rx="10" ry="12" fill="#ffe14d" stroke="#a08a20" stroke-width="1.5"/><circle cx="-4" cy="-3" r="3.2" fill="#fff"/><circle cx="4" cy="-3" r="3.2" fill="#fff"/><circle cx="-3.5" cy="-2" r="1.5"/><circle cx="4.5" cy="-2" r="1.5"/><path d="M-3 3q3 3 6 0" stroke="#3a1f1f" fill="none" stroke-width="1.2"/></g>
      <g transform="translate(60 40)"><ellipse rx="12" ry="9" fill="#ff7f3f" stroke="#a0461a" stroke-width="1.5"/><path d="M-6 -7l-3 -6l5 4zM6 -7l3 -6l-5 4z" fill="#fff4d6"/><circle cx="-4" cy="-2" r="3.2" fill="#fff"/><circle cx="4" cy="-2" r="3.2" fill="#fff"/><circle cx="-4" cy="-1" r="1.5"/><circle cx="4" cy="-1" r="1.5"/></g>
      <g transform="translate(94 66)"><circle r="9" fill="#3d8bff" stroke="#1b1b2a" stroke-width="2"/><rect x="-9" y="-4" width="18" height="4.5" fill="#1b1b2a"/><circle cx="-3" cy="-2" r="1.6" fill="#fff"/><circle cx="3" cy="-2" r="1.6" fill="#fff"/></g>
      <g transform="translate(94 50) scale(.55)"><ellipse rx="10" ry="12" fill="#ffd23f" stroke="#a07000" stroke-width="2"/><path d="M-8 -10v-8l4 4l4 -7l4 7l4 -4v8z" fill="#ffd700"/></g>
      <text x="60" y="18" font-size="14" font-weight="900" text-anchor="middle" fill="#ffd84a" stroke="#b0306a" stroke-width="1.4" paint-order="stroke" font-family="sans-serif">SNATCHLINGS</text>
    </svg>`,
    load: () => import('./snatchlings/index'),
  },
  {
    id: 'steal',
    title: 'Steal!',
    tagline: 'A huge blocky world for up to 6: mine, craft, tame wolves and beat the others to steal their hearts.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fc8ff"/>
      <path d="M0 44L18 30L30 38L48 18L66 36L80 26L100 40L120 30V80H0z" fill="#8d8f94"/>
      <path d="M44 22L48 18L52 22z" fill="#f4f6fa"/>
      <rect y="50" width="120" height="30" fill="#5fae3e"/><rect y="56" width="120" height="24" fill="#8a5a35"/>
      <rect x="70" y="50" width="34" height="6" fill="#3f78c8"/>
      <rect x="8" y="64" width="5" height="4" fill="#d8af93"/><rect x="30" y="70" width="5" height="4" fill="#5fe8e0"/><rect x="88" y="66" width="5" height="4" fill="#1e1e1e"/>
      <rect x="14" y="34" width="4" height="16" fill="#6b4a2a"/><rect x="8" y="26" width="16" height="10" fill="#3f8a2e"/>
      <g transform="translate(46 50)"><rect x="-4" y="-14" width="8" height="10" fill="#3d74e0"/><rect x="-4" y="-20" width="8" height="7" fill="#e8b98f"/><rect x="-4" y="-4" width="3" height="4" fill="#23479a"/><rect x="1" y="-4" width="3" height="4" fill="#23479a"/><rect x="4" y="-16" width="2" height="9" fill="#5fe0d8"/></g>
      <g transform="translate(64 50)"><rect x="-4" y="-14" width="8" height="10" fill="#e0453a"/><rect x="-4" y="-20" width="8" height="7" fill="#e8b98f"/><rect x="-4" y="-4" width="3" height="4" fill="#9a2620"/><rect x="1" y="-4" width="3" height="4" fill="#9a2620"/></g>
      <path d="M55 12c-3-4-9-1-6 4l6 6 6-6c3-5-3-8-6-4z" fill="#ff3b6b" stroke="#fff" stroke-width="1.2"/>
      <text x="96" y="20" font-size="13" font-weight="900" text-anchor="middle" fill="#fff" stroke="#c0392b" stroke-width="1.2" paint-order="stroke" font-family="sans-serif">STEAL!</text>
    </svg>`,
    load: () => import('./steal/index'),
  },
  {
    id: 'blocks',
    title: 'Blocks',
    tagline: 'Like Steal! but nobody fights: mine, craft and build together and survive 5 nights of monsters. Up to 6 players (QR code or code), bots fill in.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="blksky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f2a5c"/><stop offset=".55" stop-color="#e8835a"/><stop offset="1" stop-color="#ffd27a"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#blksky)"/>
      <rect x="92" y="8" width="12" height="12" fill="#f4f1d8"/><rect x="95" y="11" width="3" height="3" fill="#d8d3b0"/>
      <g fill="#fff" opacity=".8"><rect x="14" y="10" width="2" height="2"/><rect x="40" y="6" width="2" height="2"/><rect x="70" y="14" width="2" height="2"/></g>
      <path d="M0 46h12v-6h12v-8h10v14h86v34H0z" fill="#7c7f86"/>
      <rect y="52" width="120" height="6" fill="#5fae3e"/><rect y="58" width="120" height="22" fill="#8a5a35"/>
      <g fill="#6f4628"><rect x="10" y="64" width="6" height="6"/><rect x="58" y="70" width="6" height="6"/><rect x="100" y="66" width="6" height="6"/></g>
      <rect x="22" y="70" width="5" height="4" fill="#5fe8e0"/><rect x="84" y="72" width="5" height="4" fill="#1e1e1e"/>
      <g transform="translate(38 28)"><rect width="30" height="24" fill="#b98a52"/><path d="M-4 0h38L15-14z" fill="#8a3a2a"/><rect x="11" y="10" width="8" height="14" fill="#5a3a1e"/><rect x="3" y="5" width="6" height="6" fill="#ffe08a"/><rect x="21" y="5" width="6" height="6" fill="#ffe08a"/>
        <g stroke="#7a5a32" stroke-width=".8" fill="none"><path d="M0 8h30M0 16h30"/></g></g>
      <rect x="6" y="36" width="4" height="16" fill="#6b4a2a"/><rect x="0" y="26" width="16" height="12" fill="#3f8a2e"/>
      <g transform="translate(80 52)"><rect x="-4" y="-14" width="8" height="10" fill="#3d74e0"/><rect x="-4" y="-20" width="8" height="7" fill="#e8b98f"/><rect x="-4" y="-4" width="3" height="4" fill="#23479a"/><rect x="1" y="-4" width="3" height="4" fill="#23479a"/><rect x="4" y="-17" width="2" height="8" fill="#9aa0a8"/></g>
      <g transform="translate(92 52)"><rect x="-4" y="-14" width="8" height="10" fill="#3fb950"/><rect x="-4" y="-20" width="8" height="7" fill="#e8b98f"/><rect x="-4" y="-4" width="3" height="4" fill="#237a30"/><rect x="1" y="-4" width="3" height="4" fill="#237a30"/><rect x="5" y="-12" width="5" height="5" fill="#9b6b3a"/></g>
      <g transform="translate(110 52)"><rect x="-4" y="-14" width="8" height="10" fill="#2f8a8a"/><rect x="-4" y="-20" width="8" height="7" fill="#5f9e4a"/><rect x="-3" y="-18" width="2" height="2" fill="#1b1b1b"/><rect x="1" y="-18" width="2" height="2" fill="#1b1b1b"/><rect x="-4" y="-4" width="3" height="4" fill="#3a3a7a"/><rect x="1" y="-4" width="3" height="4" fill="#3a3a7a"/><rect x="-10" y="-13" width="6" height="3" fill="#5f9e4a"/></g>
      <text x="60" y="76" font-size="13" font-weight="900" text-anchor="middle" fill="#fff" stroke="#2b5a1e" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="2">BLOCKS</text>
    </svg>`,
    load: () => import('./blocks/index'),
  },
  {
    id: 'shadowpaw',
    title: 'Shadowpaw',
    tagline: 'Sneak a masked raccoon past guards, cameras and lasers in 6 night heists. Smoke bombs, squeaky ducks and zappers help.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#141026"/>
      <path d="M0 62H120V80H0Z" fill="#2a2340"/>
      <path d="M88 14L48 62H120V14Z" fill="#ffe98c" opacity=".18"/>
      <g transform="translate(92 22)"><circle r="7" fill="#2c3f7a"/><circle r="4.5" fill="#f0c49a"/><path d="M-5 -2a5 5 0 0 1 10 0z" fill="#16204a"/><rect x="-8" y="2" width="6" height="3" fill="#c9c9d6"/></g>
      <path d="M8 30H62M8 46H62" stroke="#ff3a4e" stroke-width="1.6" opacity=".9"/>
      <circle cx="8" cy="30" r="2" fill="#ff3a4e"/><circle cx="62" cy="30" r="2" fill="#ff3a4e"/><circle cx="8" cy="46" r="2" fill="#ff3a4e"/><circle cx="62" cy="46" r="2" fill="#ff3a4e"/>
      <g transform="translate(38 58)">
        <ellipse cx="0" cy="4" rx="13" ry="3" fill="rgba(0,0,0,.4)"/>
        <g transform="translate(-12 -6) rotate(-30)"><ellipse rx="3.5" ry="9" fill="#8d8798"/><rect x="-3.5" y="-4" width="7" height="2.5" fill="#2a2630"/><rect x="-3" y="1" width="6" height="2.5" fill="#2a2630"/></g>
        <ellipse cx="0" cy="-6" rx="9" ry="8" fill="#8d8798"/>
        <circle cx="-5" cy="-6" r="6" fill="#c9a060" stroke="#7a5a2a"/>
        <circle cx="4" cy="-16" r="7" fill="#a19bab"/><circle cx="0" cy="-22" r="2.5" fill="#2a2630"/><circle cx="9" cy="-22" r="2.5" fill="#2a2630"/>
        <rect x="-2" y="-19" width="12" height="5" rx="2.5" fill="#1a1620"/><circle cx="1.5" cy="-16.5" r="1.4" fill="#fff"/><circle cx="6.5" cy="-16.5" r="1.4" fill="#fff"/><circle cx="4" cy="-12.5" r="1.3" fill="#111"/>
      </g>
      <path d="M100 52l6 6-6 10-6-10z" fill="#7ae8ff" stroke="#1a6a8a"/>
      <text x="60" y="15" font-size="14" font-weight="900" text-anchor="middle" fill="#ffd23a" stroke="#2a1d4a" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">SHADOWPAW</text>
    </svg>`,
    load: () => import('./shadowpaw/index'),
  },
  {
    id: '2p-games',
    title: '2p Games',
    tagline: 'Mini games for up to 8 players: Factory, Knight Battle, Bed Wars and Steal!',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="pg-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffcf6b"/><stop offset=".5" stop-color="#ff8fa3"/><stop offset="1" stop-color="#8a7dff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#pg-bg)"/>
      <g transform="rotate(-8 30 22)"><rect x="12" y="10" width="36" height="24" rx="7" fill="#fff"/><text x="30" y="29" font-size="17" font-weight="900" text-anchor="middle" fill="#ff5d73" font-family="sans-serif">2p</text></g>
      <rect x="10" y="44" width="44" height="28" rx="6" fill="#2a8f73" stroke="#175c49" stroke-width="2"/>
      <text x="22" y="64" font-size="15" text-anchor="middle">🍌</text><text x="42" y="64" font-size="15" text-anchor="middle">🐱</text>
      <path d="M86 66c-12-8-20-14-20-23a8 8 0 0 1 14-5l6 5 6-5a8 8 0 0 1 14 5c0 9-8 15-20 23z" fill="#e8304d" stroke="#6e0f1f" stroke-width="2.5"/>
      <path d="M96 14l-14 20M90 12l12 4" stroke="#e9eef7" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="82" cy="34" r="3" fill="#8a5a2b"/>
    </svg>`,
    subGames: ['Factory', 'Knight Battle', 'Bed Wars', 'Steal!', 'Blocks'],
    load: () => import('./2p-games/index'),
  },
  {
    id: 'musitions',
    title: 'Musitions',
    tagline: 'Draw lines for a kid on a sled to ride: the higher the line, the higher the note. Make a real song for big points.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2a2f6a"/>
      <g stroke-width="1.6" opacity=".7"><path d="M0 18H120" stroke="#a66bff"/><path d="M0 28H120" stroke="#4d8dff"/><path d="M0 38H120" stroke="#3ec7c2"/><path d="M0 48H120" stroke="#6bd66b"/><path d="M0 58H120" stroke="#ffd93d"/><path d="M0 68H120" stroke="#ff5a5f"/></g>
      <path d="M8 66L30 58L46 58L50 30L78 28L100 18L116 18" fill="none" stroke="#2b2f63" stroke-width="6" stroke-linejoin="round"/>
      <path d="M8 66L30 58L46 58L50 30L78 28L100 18L116 18" fill="none" stroke="#f7fbff" stroke-width="3" stroke-linejoin="round"/>
      <path d="M44 58l6-2-6-2 6-2-6-2" fill="none" stroke="#c9ced8" stroke-width="1.5"/><rect x="42" y="47" width="10" height="2.5" fill="#ff5a5f"/>
      <g transform="translate(26 58) rotate(-20)"><rect x="-10" y="-5" width="18" height="3" rx="1" fill="#d6453d"/><path d="M-10-1H8q4 0 3-4" stroke="#3b2a1a" stroke-width="1.2" fill="none"/>
        <rect x="-6" y="-14" width="6" height="9" rx="2" fill="#2bb39a"/><circle cx="-3" cy="-17" r="3.4" fill="#f1c9a0"/><path d="M-6.5-17.5a3.5 3.5 0 0 1 7 0z" fill="#e04f8a"/></g>
      <g fill="#ffe066" font-family="sans-serif" font-weight="900"><text x="62" y="20" font-size="12">♪</text><text x="86" y="12" font-size="10">♫</text><text x="34" y="46" font-size="10">♪</text></g>
      <text x="60" y="78" font-size="10" font-weight="900" text-anchor="middle" fill="#ffe066" font-family="sans-serif" letter-spacing="1.5">MUSITIONS</text>
    </svg>`,
    load: () => import('./musitions/index'),
  },
  {
    id: 'archenimys',
    title: 'Archenimys',
    tagline: 'Climb a 50-stage tower as an archer: Boom Pots, Sharp Cacti, Acid Stews, Snapping Crabs and a boss every 5 stages.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#0d0b1a"/>
      <g fill="#fff8e0"><circle cx="8" cy="10" r="1"/><circle cx="112" cy="14" r="1.2"/><circle cx="20" cy="40" r=".8"/><circle cx="104" cy="44" r="1"/></g>
      <rect x="34" y="8" width="52" height="72" fill="#5f574b"/>
      <path d="M34 8h8v-6h8v6h4v-6h8v6h4v-6h8v6h4v-6h8v6" fill="#8a7f6e"/>
      <g stroke="#3b342c" stroke-width="1.5"><path d="M34 26H86M34 44H86M34 62H86M48 8V26M70 26V44M52 44V62M74 62V80"/></g>
      <rect x="52" y="10" width="16" height="10" fill="#ffe680" opacity=".7"/>
      <g transform="translate(58 68)"><path d="M-6 6Q-7-3 0-4Q7-3 6 6Z" fill="#3fa7ff" stroke="#141018"/><circle cy="-7" r="5" fill="#3fa7ff" stroke="#141018"/><circle cy="-6" r="3.2" fill="#f2c7a0"/><path d="M6-12A9 9 0 0 1 6 2" stroke="#8a5a2b" stroke-width="2" fill="none"/><path d="M6-5H16" stroke="#d9c39a" stroke-width="1.5"/></g>
      <g transform="translate(44 40)"><ellipse rx="7" ry="6" fill="#c8553d" stroke="#2a120c"/><path d="M6 0q4-1 5-5" stroke="#c8553d" stroke-width="3"/><circle cy="-7" r="1.6" fill="#ffd23f"/></g>
      <g transform="translate(76 48)"><rect x="-4" y="-9" width="8" height="15" rx="4" fill="#3f9a3c"/><rect x="3" y="-6" width="4" height="7" rx="2" fill="#3f9a3c"/><circle cy="-10" r="1.8" fill="#ff6fa8"/></g>
      <g transform="translate(70 28)"><ellipse rx="7" ry="5.5" fill="#121212"/><ellipse cy="-4" rx="6" ry="1.8" fill="#5ff23a"/><path d="M-3-3v5M2-3v4" stroke="#4fe02c" stroke-width="1.5"/></g>
      <g transform="translate(50 56)"><ellipse rx="6" ry="4" fill="#e2532f"/><circle cx="-6" cy="-4" r="2.5" fill="#e2532f"/><circle cx="6" cy="-4" r="2.5" fill="#e2532f"/></g>
    </svg>`,
    load: () => import('./archenimys/index'),
  },
  {
    id: 'antpoculeps',
    title: 'Antpoculeps',
    tagline: 'Hatch from an egg, eat and bite your way up 20 ants to the Cosmic Ant. Up to 6 players.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#4c8a34"/>
      <ellipse cx="96" cy="62" rx="22" ry="14" fill="#e6d39a"/><ellipse cx="96" cy="62" rx="15" ry="9" fill="#3f8fd0"/>
      <path d="M4 14q22-16 44 0q-22 16-44 0z" fill="#5aa846"/><path d="M4 14h44" stroke="#3e7c30" stroke-width="1.5"/>
      <g fill="#ffd23f"><circle cx="20" cy="62" r="4"/><circle cx="26" cy="66" r="4"/><circle cx="20" cy="70" r="4"/><circle cx="14" cy="66" r="4"/></g><circle cx="20" cy="66" r="2.5" fill="#7a4a1a"/>
      <ellipse cx="38" cy="40" rx="6" ry="8" fill="#fbf6e9"/><ellipse cx="36" cy="37" rx="1.6" ry="2.4" fill="#fff"/>
      <g transform="translate(76 34)">
        <g stroke="#0a0518" stroke-width="2" stroke-linecap="round"><path d="M-2 0l-6-10M-2 0l-6 10M2 0l0-11M2 0l0 11M6 0l7-9M6 0l7 9"/></g>
        <ellipse cx="-10" cy="0" rx="11" ry="8" fill="#2a1460"/><circle cx="-13" cy="-2" r="1" fill="#ffe9a8"/><circle cx="-8" cy="3" r="1" fill="#a8d8ff"/><circle cx="-6" cy="-3" r=".8" fill="#fff"/>
        <ellipse cx="3" cy="0" rx="6" ry="4" fill="#140a2e"/><circle cx="13" cy="0" r="5.5" fill="#140a2e"/>
        <circle cx="15" cy="-2.5" r="1.3" fill="#7ff0ff"/><circle cx="15" cy="2.5" r="1.3" fill="#7ff0ff"/>
        <path d="M16-4l5-6 4 1M16 4l5 6 4-1" stroke="#0a0518" stroke-width="1.5" fill="none"/>
        <ellipse cx="-3" cy="0" rx="22" ry="7" fill="none" stroke="#9fe8ff" stroke-width="1.2" opacity=".8"/>
      </g>
      <circle cx="58" cy="54" r="3" fill="#c0204a"/><rect x="62" y="20" width="5" height="5" fill="#fff"/><circle cx="52" cy="24" r="2" fill="#e0b46a"/>
    </svg>`,
    load: () => import('./antpoculeps/index'),
  },
  {
    id: 'a-new-island',
    title: 'A New Island',
    tagline: 'Crash on an island, help the villagers with 10 quests, fight Dragon Knights and beat the Gloom Dragon to sail home.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#3a8fc4"/>
      <path d="M0 18Q30 12 60 18T120 16" stroke="#7ac0ea" stroke-width="2" fill="none"/>
      <ellipse cx="60" cy="52" rx="54" ry="26" fill="#e8d29a"/><ellipse cx="60" cy="50" rx="46" ry="21" fill="#5fa84a"/>
      <circle cx="60" cy="48" r="13" fill="#80766a"/><circle cx="60" cy="48" r="9" fill="#a49a8a"/>
      <path d="M57 58h6v4h-6z" fill="#a49a8a"/>
      <g fill="#3a1050" opacity=".8"><circle cx="58" cy="40" r="5"/><circle cx="63" cy="34" r="4"/><circle cx="59" cy="28" r="3"/></g>
      <path d="M60 46v-10" stroke="#fff" stroke-width="2"/><path d="M57 46h6" stroke="#4a7ad9" stroke-width="2"/>
      <g fill="#2f7442"><path d="M16 50l6-14 6 14z"/><path d="M26 58l5-12 5 12z"/><path d="M92 44l6-14 6 14z"/><path d="M98 58l5-12 5 12z"/></g>
      <g transform="translate(86 64) rotate(-18)"><path d="M-16 0h32l-5 6h-22z" fill="#7a4f2a"/><path d="M0 0l10-12" stroke="#5a3418" stroke-width="2"/></g>
      <g transform="translate(36 64)"><rect x="-4" y="-9" width="8" height="8" rx="2" fill="#2a1d33"/><circle cy="-13" r="4.5" fill="#9a1424"/><path d="M-3-16l-3-5M3-16l3-5" stroke="#111" stroke-width="1.5"/><rect x="-2" y="-14" width="4" height="1.5" fill="#ffb030"/></g>
      <text x="60" y="13" font-size="11" font-weight="900" text-anchor="middle" fill="#fff1c4" stroke="#6a3a10" stroke-width="1" paint-order="stroke" font-family="sans-serif" letter-spacing="1">A NEW ISLAND</text>
    </svg>`,
    load: () => import('./a-new-island/index'),
  },
  {
    id: 'a-new-island-2',
    title: 'A New Island 2',
    tagline: 'The gloom sinks your ship at a new island. Meet Samuel, the knight stuck in your Master Sword, do 5 quests and beat Gloomando in a giant coliseum.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2a6a9c"/>
      <path d="M0 20Q30 14 60 20T120 18" stroke="#6aaedc" stroke-width="2" fill="none"/>
      <ellipse cx="62" cy="54" rx="56" ry="26" fill="#e8d29a"/><ellipse cx="62" cy="52" rx="48" ry="21" fill="#4f9a3f"/>
      <circle cx="62" cy="50" r="17" fill="#80766a"/><circle cx="62" cy="50" r="13" fill="#a49a8a"/>
      <rect x="74" y="47" width="6" height="6" fill="#3a1050"/>
      <g fill="#3a1050" opacity=".85"><circle cx="60" cy="46" r="6"/><circle cx="66" cy="40" r="4.5"/><circle cx="61" cy="34" r="3"/></g>
      <circle cx="58" cy="45" r="1.3" fill="#ff3a5a"/><circle cx="63" cy="45" r="1.3" fill="#ff3a5a"/>
      <g fill="#2f7442"><path d="M14 52l6-14 6 14z"/><path d="M24 62l5-12 5 12z"/><path d="M96 46l6-14 6 14z"/><path d="M100 62l5-12 5 12z"/></g>
      <g transform="translate(108 30)"><rect x="-1.5" y="-14" width="3" height="16" fill="#5a3418"/><rect x="1.5" y="-14" width="7" height="4" fill="#d9483a"/><ellipse cy="3" rx="6" ry="2" fill="none" stroke="#fff" stroke-width="1"/></g>
      <g transform="translate(36 66) rotate(-35)"><rect x="-2" y="-3" width="6" height="5" fill="#5a3418"/><rect x="3" y="-5" width="2.5" height="9" fill="#4a7ad9"/><path d="M5.5-2.5h20l3 2.5-3 2.5h-20z" fill="#fff"/><path d="M4.3-2.5l2 2.5-2 2.5-2-2.5z" fill="#ffcf3a"/></g>
      <text x="60" y="13" font-size="11" font-weight="900" text-anchor="middle" fill="#fff1c4" stroke="#6a3a10" stroke-width="1" paint-order="stroke" font-family="sans-serif" letter-spacing="1">A NEW ISLAND 2</text>
    </svg>`,
    load: () => import('./a-new-island-2/index'),
  },
  {
    id: 'tic-tac-toe',
    title: 'Tic Tac Toe',
    tagline: 'Get three in a row. Play the bot, a friend, or 4 players on the big board, online or on one device.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2a3378"/>
      <g stroke="#141a45" stroke-width="4" stroke-linecap="round"><path d="M48 10V70M72 10V70M30 30H90M30 50H90"/></g>
      <g stroke="#ff6b81" stroke-width="4.5" stroke-linecap="round"><path d="M33 13l10 12M43 13L33 25"/><path d="M57 33l10 12M67 33L57 45"/><path d="M77 53l10 12M87 53L77 65"/><path d="M77 13l10 12M87 13L77 25"/></g>
      <g stroke="#5ad1ff" stroke-width="4" fill="none"><circle cx="62" cy="19" r="6"/><circle cx="38" cy="59" r="6"/><circle cx="82" cy="39" r="6"/></g>
      <path d="M30 11L92 67" stroke="#ffe066" stroke-width="3" stroke-linecap="round" opacity=".85"/>
      <text x="14" y="44" font-size="14" text-anchor="middle">🤖</text><text x="106" y="44" font-size="14" text-anchor="middle">🧑</text>
    </svg>`,
    load: () => import('./tic-tac-toe/index'),
  },
  {
    id: 'lava-leap',
    title: 'Lava Leap',
    tagline: 'You are on a sinking rock. Beat each quick challenge in time or you fall in the lava!',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#3a1014"/>
      <path d="M0 62L18 40L34 52L52 34L72 50L92 36L120 58V80H0Z" fill="#2a0c10"/>
      <path d="M22 50l4-2h18l4 3-2 29H24Z" fill="#6e5a50"/><path d="M76 34l4-2h18l4 3-2 45H78Z" fill="#6e5a50"/>
      <path d="M0 64Q15 60 30 64T60 64T90 64T120 64V80H0Z" fill="#ff7a1a"/>
      <path d="M0 64Q15 60 30 64T60 64T90 64T120 64" stroke="#ffd23a" stroke-width="2.5" fill="none"/>
      <g fill="#ffd23a" opacity=".8"><circle cx="12" cy="72" r="2"/><circle cx="58" cy="70" r="1.6"/><circle cx="106" cy="73" r="2.2"/></g>
      <g stroke="#fff" stroke-width="2.2" stroke-linecap="round" fill="none">
        <path d="M35 49l-4-8M35 49l4-8M35 41v-11M35 33l-7-6M35 33l7-6"/>
      </g>
      <circle cx="35" cy="25" r="4.2" fill="#fff"/>
      <path d="M40 22q14-14 40 8" stroke="#fff" stroke-width="1.5" stroke-dasharray="3 3" fill="none"/>
      <rect x="10" y="6" width="100" height="9" rx="4.5" fill="#3a1414"/><rect x="10" y="6" width="38" height="9" rx="4.5" fill="#ff4a3a"/>
      <text x="60" y="13.5" font-size="7.5" font-weight="900" text-anchor="middle" fill="#fff" font-family="sans-serif" letter-spacing="1">HURRY!</text>
    </svg>`,
    load: () => import('./lava-leap/index'),
  },
  {
    id: 'sprout-hollow',
    title: 'Sprout Hollow',
    tagline: 'A calm little garden. Plant, water and pick flowers, then decorate. No rush, nothing can go wrong.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#9ed96b"/>
      <rect x="18" y="36" width="84" height="40" rx="8" fill="#8fd463"/>
      <rect x="24" y="44" width="22" height="22" rx="5" fill="#7a4f2c"/><rect x="49" y="44" width="22" height="22" rx="5" fill="#7a4f2c"/><rect x="74" y="44" width="22" height="22" rx="5" fill="#a8754a"/>
      <path d="M35 60V48M60 60V44M85 60V52" stroke="#3f8f3a" stroke-width="2"/>
      <g fill="#fff"><ellipse cx="35" cy="42" rx="5" ry="2"/><ellipse cx="35" cy="42" rx="2" ry="5"/></g><circle cx="35" cy="42" r="2.2" fill="#ffd23f"/>
      <path d="M54 36l3 4 3-5 3 5 3-4q1 9-6 9t-6-9z" fill="#ff5d8a"/>
      <g fill="#ffc61a"><circle cx="85" cy="47" r="5"/></g><circle cx="85" cy="47" r="2.4" fill="#6b3d1a"/>
      <g transform="translate(100 30)"><rect x="-1" y="-14" width="2" height="14" fill="#4a4a52"/><rect x="-3.5" y="-20" width="7" height="7" fill="#ffd27a"/></g>
      <g transform="translate(70 22)" fill="#ffb3d9"><ellipse cx="-3" cy="0" rx="3" ry="2.5"/><ellipse cx="3" cy="0" rx="3" ry="2.5"/></g>
      <circle cx="16" cy="14" r="7" fill="#fff4b0"/>
      <text x="60" y="16" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" stroke="#c0457a" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">SPROUT HOLLOW</text>
    </svg>`,
    load: () => import('./sprout-hollow/index'),
  },
  {
    id: 'monster-brawl',
    title: 'Blocky Monster Brawl',
    tagline: 'Pick one of 6 blocky monsters and knock the others off a crumbling floating island.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true" shape-rendering="crispEdges">
      <rect width="120" height="80" fill="#4a2f8a"/>
      <g fill="#fff" opacity=".5"><rect x="8" y="64" width="24" height="5"/><rect x="88" y="68" width="26" height="5"/></g>
      <path d="M14 52H106V58H14Z" fill="#6cc04a"/><path d="M18 58H102V64H18Z" fill="#8a5a32"/><path d="M34 64H86V70H34Z" fill="#5e3c20"/><rect x="50" y="70" width="12" height="5" fill="#5e3c20"/>
      <g transform="translate(30 30)"><rect x="-2" y="18" width="5" height="5" fill="#6e695f"/><rect x="7" y="18" width="5" height="5" fill="#6e695f"/><rect x="-4" y="4" width="18" height="15" fill="#8a8478"/><rect x="-4" y="2" width="18" height="3" fill="#5fd16b"/><rect x="0" y="-6" width="11" height="10" fill="#9a9488"/><rect x="2" y="-3" width="2" height="2" fill="#c8ff6a"/><rect x="7" y="-3" width="2" height="2" fill="#c8ff6a"/><rect x="14" y="6" width="12" height="5" fill="#8a8478"/></g>
      <g transform="translate(78 14) rotate(25)"><rect x="-6" y="0" width="14" height="12" fill="#e8533a"/><rect x="-5" y="-9" width="12" height="10" fill="#e8533a"/><rect x="5" y="-6" width="6" height="5" fill="#e8533a"/><rect x="-2" y="-6" width="3" height="3" fill="#fff6b0"/><rect x="-10" y="2" width="5" height="3" fill="#ffb347"/><rect x="8" y="2" width="5" height="3" fill="#ffb347"/></g>
      <g fill="#ffe066"><path d="M60 26l4 6 7-2-4 6 5 5-7 0-2 7-3-6-7 2 4-6-5-5 7 0z"/></g>
      <text x="96" y="46" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" stroke="#3a1a6a" stroke-width="2" paint-order="stroke" font-family="sans-serif">87%</text>
    </svg>`,
    load: () => import('./monster-brawl/index'),
  },
  {
    id: 'cookies-cookies',
    title: 'Cookies! Cookies!',
    tagline: 'Click the big cookie, then fill tiny isometric boxes with fingers, grandmas, cows, mines, planets, rockets and more that bake for you.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#ffd9c2"/>
      <g fill="#ff7ab8" opacity=".55"><rect x="8" y="10" width="8" height="2.6" rx="1.3" transform="rotate(30 12 11)"/><rect x="104" y="52" width="8" height="2.6" rx="1.3" transform="rotate(-20 108 53)"/></g>
      <g fill="#6fc3ff" opacity=".55"><rect x="12" y="44" width="8" height="2.6" rx="1.3" transform="rotate(15 16 45)"/><rect x="96" y="6" width="8" height="2.6" rx="1.3" transform="rotate(-35 100 7)"/></g>
      <defs>
        <radialGradient id="cc-dough" cx=".42" cy=".38" r=".62"><stop offset="0" stop-color="#ebbb74"/><stop offset=".55" stop-color="#d79b52"/><stop offset=".85" stop-color="#b8722f"/><stop offset="1" stop-color="#7f461b"/></radialGradient>
        <linearGradient id="cc-choc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5a3218"/><stop offset="1" stop-color="#1e0d05"/></linearGradient>
        <linearGradient id="cc-plate" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d3cdc4"/></linearGradient>
      </defs>
      <ellipse cx="52" cy="64" rx="34" ry="6" fill="#7a4a3a" opacity=".18"/>
      <ellipse cx="52" cy="62" rx="32" ry="6.5" fill="url(#cc-plate)"/>
      <ellipse cx="52" cy="62" rx="23" ry="4.2" fill="#ebe7e0"/>
      <path d="M52 14.5c7 0 12.5 2.4 16.6 6.6 4.4 4.4 7.2 9.6 7 16.6-.2 7-2.6 12.4-7 16.4-4.2 4-9.8 6.6-16.8 6.4-6.8-.2-12-2.8-16.2-7-4.2-4.2-7-9.4-6.8-16.2.2-6.8 2.8-12.4 7.2-16.6 4.2-4 9.4-6.2 16-6.2z" fill="url(#cc-dough)"/>
      <g stroke="#55290c" stroke-opacity=".5" stroke-width=".9" fill="none" stroke-linecap="round"><path d="M38 34l4-2 3 1.5 3-1"/><path d="M58 48l3 2 1 3"/><path d="M60 22l-2 3 1 3"/></g>
      <g fill="url(#cc-choc)"><path d="M39 28l4-1.5 2.6 2.4-1 3.6-4 .6-2.4-2.6z"/><path d="M53 22.5l3.2-.6 2 2.2-1.2 3-3.4.2-1.4-2.4z"/><path d="M61 37l4-.8 2 3-1.8 3.4-3.6-.4-1.4-3z"/><path d="M47 42l3.6-1 2.6 2.6-1.4 3.4-3.8 0-1.8-2.8z"/><path d="M37 45l3-.4 1.6 2.4-1.4 2.6-3-.4-1-2.2z"/><path d="M56 51l3.2-.8 1.8 2.4-1.4 2.8-3.2-.2-1.2-2.4z"/></g>
      <g fill="#fff" opacity=".5"><ellipse cx="40.5" cy="28.6" rx="1.1" ry=".5"/><ellipse cx="54.4" cy="23.2" rx=".9" ry=".45"/><ellipse cx="62.6" cy="37.8" rx="1" ry=".5"/><ellipse cx="48.6" cy="42.8" rx="1" ry=".5"/></g>
      <g stroke="#3b2314" stroke-width="2.2" stroke-linecap="round"><path d="M60 14l-2-7M54 18l-6-4M70 13l1-6"/></g>
      <g transform="translate(66 24) rotate(55) scale(1.1)" stroke="#3b2314" stroke-width="1.8" stroke-linejoin="round">
        <rect x="-7" y="-30" width="14" height="7" rx="2" fill="#4f8de8"/>
        <rect x="-6.5" y="-23" width="13" height="12" rx="4.5" fill="#ffd2a8"/>
        <rect x="-8.5" y="-19" width="4.5" height="8" rx="2.2" fill="#ffc596"/>
        <rect x="-4" y="-14" width="4.6" height="14" rx="2.3" fill="#ffd2a8"/>
      </g>
      <text x="60" y="77" font-size="10" font-weight="900" text-anchor="middle" fill="#ff7a3a" stroke="#3b2314" stroke-width=".9" paint-order="stroke" font-family="sans-serif" letter-spacing=".5">COOKIES! COOKIES!</text>
    </svg>`,
    load: () => import('./cookies-cookies/index'),
  },
  {
    id: 'dictanary',
    title: 'Dictanary',
    tagline: 'The least helpful dictionary ever. Look up any word and get a totally wrong meaning, like fire: "a cold solid".',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#7fc8ff"/>
      <circle cx="16" cy="12" r="22" fill="#ffd36b" opacity=".7"/><circle cx="112" cy="78" r="26" fill="#ff9ac1" opacity=".7"/>
      <path d="M8 22Q32 12 60 22V74Q32 64 8 74Z" fill="#fff8e6" stroke="#2b1d4a" stroke-width="3" stroke-linejoin="round"/>
      <path d="M112 22Q88 12 60 22V74Q88 64 112 74Z" fill="#fffdf4" stroke="#2b1d4a" stroke-width="3" stroke-linejoin="round"/>
      <path d="M20 26V68" stroke="#ff8a8a" stroke-width="1.2"/>
      <text x="34" y="38" font-size="9" font-weight="900" text-anchor="middle" fill="#2b1d4a" font-family="sans-serif">fire</text>
      <text x="34" y="50" font-size="6" font-weight="700" text-anchor="middle" fill="#2b1d4a" font-family="sans-serif">a cold solid</text>
      <path d="M68 34Q86 28 104 34M68 44Q86 38 104 44M68 54Q86 48 104 54" stroke="#9ec9ff" stroke-width="2" fill="none"/>
      <g transform="translate(88 50) rotate(-20)"><path d="M-6 -12q6-10 12 0q0 6-6 12q-6-6-6-12z" fill="#9fe8ff" stroke="#2b1d4a" stroke-width="2"/></g>
      <text x="60" y="12" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" stroke="#2b1d4a" stroke-width="2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">DICTANARY</text>
    </svg>`,
    load: () => import('./dictanary/index'),
  },
  {
    id: 'jarlings',
    title: 'Jarlings',
    tagline: 'Pick a first Jarling, catch wild ones in Glow Jars, battle Rangers turn by turn and climb Ember Peak to become Champion.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fd8ff"/>
      <path d="M0 50Q30 42 60 50T120 48V80H0Z" fill="#7cc85a"/>
      <g fill="#4f9a3a"><path d="M6 64l3-10 3 10zM14 66l3-12 3 12zM96 62l3-10 3 10zM104 66l3-12 3 12zM112 63l3-9 3 9z"/></g>
      <path d="M86 6L104 30H68Z" fill="#7a6a68"/><path d="M86 6l5 7h-10z" fill="#ff7a2a"/>
      <g transform="translate(34 58)" stroke="#2a1d33" stroke-width="1.5">
        <ellipse cy="10" rx="14" ry="3" fill="rgba(0,0,0,.2)" stroke="none"/>
        <circle r="13" fill="#5fbf5a"/><ellipse cy="5" rx="8" ry="6" fill="#d8f2b8" stroke="none"/>
        <path d="M1-13l2-6" fill="none"/><path d="M3-19q8-4 6 4q-6 2-6-4z" fill="#7fd85a"/>
        <path d="M-7-3a3 3 0 0 1 5 0M2-3a3 3 0 0 1 5 0" fill="none" stroke-width="1.8"/>
      </g>
      <g transform="translate(78 52)" stroke="#2a1d33" stroke-width="1.5">
        <ellipse cy="12" rx="12" ry="3" fill="rgba(0,0,0,.2)" stroke="none"/>
        <path d="M0-12C13-9 15 12 0 12C-15 12-13-9 0-12Z" fill="#ff8a3d"/>
        <path d="M0-12q6 2 0-12q-6 10 0 12z" fill="#ffd23a"/>
        <circle cx="-4" cy="-1" r="2.6" fill="#fff"/><circle cx="4" cy="-1" r="2.6" fill="#fff"/>
        <circle cx="-3.6" cy="-.6" r="1.3" fill="#1a1220" stroke="none"/><circle cx="4.4" cy="-.6" r="1.3" fill="#1a1220" stroke="none"/>
      </g>
      <g transform="translate(58 30) rotate(-15)" stroke="#2a1d33" stroke-width="1.5">
        <rect x="-5" y="-12" width="10" height="4" rx="1" fill="#a0703a"/>
        <rect x="-7" y="-8" width="14" height="17" rx="3" fill="#9ff4ff" fill-opacity=".8"/>
        <rect x="-4.5" y="-6" width="2" height="10" rx="1" fill="#fff" stroke="none"/>
      </g>
      <g fill="#fff"><circle cx="48" cy="22" r="1.4"/><circle cx="68" cy="20" r="1.2"/><circle cx="62" cy="14" r="1"/></g>
      <text x="40" y="15" font-size="13" font-weight="900" text-anchor="middle" fill="#ffe066" stroke="#2a1d33" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">JARLINGS</text>
    </svg>`,
    load: () => import('./jarlings/index'),
  },
  {
    id: 'skystitch',
    title: 'Skystitch',
    tagline: 'A calm night of stargazing. Join the stars to find the 20 pictures hiding in the sky. No timer, no rush.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="skg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070a24"/><stop offset="1" stop-color="#2d2560"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#skg)"/>
      <g fill="#fff" opacity=".6"><circle cx="8" cy="30" r=".7"/><circle cx="20" cy="50" r=".6"/><circle cx="104" cy="22" r=".7"/><circle cx="112" cy="46" r=".6"/><circle cx="94" cy="58" r=".7"/><circle cx="30" cy="62" r=".5"/><circle cx="74" cy="16" r=".6"/></g>
      <circle cx="14" cy="14" r="6" fill="#fff3d1"/><circle cx="17" cy="12" r="5.4" fill="#0b0f2e"/>
      <path d="M0 74Q30 64 60 70T120 66V80H0Z" fill="#0e0b26"/>
      <g stroke="#ffd98a" stroke-width="1.4" stroke-linecap="round" fill="none"><path d="M48 52L58 36L70 36L80 52L66 62L52 62Z"/><path d="M48 52L36 42L36 60Z"/><path d="M70 36L68 26M70 36L76 27"/></g>
      <g fill="#fff8e0"><circle cx="48" cy="52" r="1.8"/><circle cx="58" cy="36" r="1.8"/><circle cx="70" cy="36" r="1.8"/><circle cx="80" cy="52" r="1.8"/><circle cx="66" cy="62" r="1.8"/><circle cx="52" cy="62" r="1.8"/><circle cx="36" cy="42" r="1.6"/><circle cx="36" cy="60" r="1.6"/><circle cx="68" cy="26" r="1.4"/><circle cx="76" cy="27" r="1.4"/><circle cx="96" cy="36" r="1.5"/><circle cx="24" cy="30" r="1.4"/></g>
      <text x="60" y="15" font-size="13" font-weight="900" text-anchor="middle" fill="#fff3d1" stroke="#2a1f55" stroke-width="1" paint-order="stroke" font-family="sans-serif" letter-spacing="1.5">SKYSTITCH</text>
    </svg>`,
    load: () => import('./skystitch/index'),
  },
  {
    id: 'breezy-isle',
    title: 'Breezy Isle',
    tagline: 'A chill tiny island builder: paint land, plant trees, build houses and lighthouses, and watch your islanders wander.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#56c6ea"/>
      <path d="M60 30L104 52L60 74L16 52Z" fill="#fff" opacity=".6"/>
      <path d="M60 32L100 52L60 72L20 52Z" fill="#f3dc9a"/><path d="M20 52L60 72V77L20 57Z" fill="#d9b56c"/><path d="M100 52L60 72V77L100 57Z" fill="#c39c55"/>
      <path d="M60 36L88 50L60 64L32 50Z" fill="#79cf5b"/>
      <path d="M44 50l8-4 8 4v-8l-8-6-8 6z" fill="#fff4e0" stroke="#2b3a55" stroke-width="1"/><path d="M42 43l10-9 10 9-10 3z" fill="#e9566b" stroke="#2b3a55" stroke-width="1"/>
      <g stroke="#2b3a55" stroke-width=".8"><rect x="70" y="42" width="2.4" height="8" fill="#8a5a32"/><circle cx="71" cy="38" r="5" fill="#5cc04c"/><circle cx="67" cy="41" r="3.6" fill="#4fb648"/><circle cx="75" cy="41" r="3.6" fill="#4fb648"/></g>
      <g stroke="#2b3a55" stroke-width=".8"><path d="M86 56l2-24h4l2 24z" fill="#fff"/><path d="M86.6 49h6.8M87.3 41h5.4" stroke="#e9566b" stroke-width="3"/><rect x="87.5" y="27" width="5" height="5" fill="#fff3a0"/><path d="M86.5 27l3.5-4 3.5 4z" fill="#e9566b"/></g>
      <g fill="#ff6fa3"><circle cx="56" cy="58" r="1.6"/><circle cx="60" cy="60" r="1.6"/><circle cx="64" cy="57" r="1.6"/></g>
      <g transform="translate(20 66)"><path d="M-8 0h16q-2 4-8 4t-8-4z" fill="#ffd23f" stroke="#2b3a55" stroke-width=".8"/><path d="M0 0v-12" stroke="#7a4a22" stroke-width="1.2"/><path d="M.6-11q6 5 5 10H.6z" fill="#fff"/></g>
      <path d="M14 18q3-3 6 0q3-3 6 0M96 12q3-3 6 0q3-3 6 0" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <text x="60" y="16" font-size="13" font-weight="900" text-anchor="middle" fill="#fff" stroke="#2a8fb8" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">BREEZY ISLE</text>
    </svg>`,
    load: () => import('./breezy-isle/index'),
  },
  {
    id: 'puttpocalypse',
    title: 'Puttpocalypse',
    tagline: '18 holes of total mini golf chaos: portals, windmills, bumpers, sliding blocks, boost pads, black holes and lava.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#0b1240"/>
      <g fill="#fff"><circle cx="8" cy="10" r="1"/><circle cx="112" cy="8" r="1.2"/><circle cx="100" cy="70" r="1"/><circle cx="14" cy="66" r=".9"/></g>
      <rect x="16" y="20" width="88" height="56" rx="6" fill="#52b847" stroke="#7a4f33" stroke-width="4"/>
      <rect x="18" y="32" width="84" height="10" fill="#48a83e"/><rect x="18" y="52" width="84" height="10" fill="#48a83e"/>
      <rect x="62" y="56" width="40" height="18" fill="#e8400f"/><circle cx="74" cy="64" r="3" fill="#ffd23a"/>
      <circle cx="34" cy="62" r="6" fill="#38b6ff"/><circle cx="34" cy="62" r="3" fill="#000"/>
      <circle cx="84" cy="34" r="6" fill="#38b6ff"/><circle cx="84" cy="34" r="3" fill="#000"/>
      <g transform="translate(58 44) rotate(20)" stroke-linecap="round"><path d="M-14 0H14M0-14V14" stroke="#e8eef5" stroke-width="5"/><path d="M5 0H14M0 5V14" stroke="#ff3b5c" stroke-width="2.5"/><circle r="3.5" fill="#ffd23a"/></g>
      <circle cx="36" cy="38" r="5" fill="#ff6bd0" stroke="#ffe0f2" stroke-width="1.5"/>
      <circle cx="96" cy="44" r="4" fill="#0d0a10"/><path d="M96 44V28" stroke="#eee" stroke-width="1.5"/><path d="M96 28h9l-2 3 2 3h-9z" fill="#ff3b5c"/>
      <circle cx="26" cy="46" r="3.2" fill="#fff"/><path d="M29 45l20-6" stroke="#fff" stroke-width="1.2" stroke-dasharray="2 2"/>
      <text x="60" y="14" font-size="11" font-weight="900" text-anchor="middle" fill="#ffd23a" stroke="#3a0a40" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">PUTTPOCALYPSE</text>
    </svg>`,
    load: () => import('./puttpocalypse/index'),
  },
  {
    id: 'nova-blitz',
    title: 'Nova Blitz',
    tagline: 'Pick a starfighter and blast through the galaxy: power-ups, wingmen, nova bombs and giant bosses.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="nbT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#ffe066"/><stop offset="1" stop-color="#ff3a5a"/></linearGradient></defs>
      <rect width="120" height="80" fill="#07051a"/>
      <circle cx="96" cy="58" r="30" fill="#ff3ad8" opacity=".14"/><circle cx="24" cy="20" r="24" fill="#3a8aff" opacity=".16"/>
      <g fill="#fff"><circle cx="10" cy="60" r=".9"/><circle cx="40" cy="8" r="1"/><circle cx="70" cy="40" r=".8"/><circle cx="110" cy="12" r="1.1"/><circle cx="104" cy="74" r=".9"/><circle cx="16" cy="40" r=".7"/></g>
      <g transform="translate(86 26)"><path d="M0 -12C14 -12 18 0 18 6H-18C-18 0 -14 -12 0 -12Z" fill="#5a4658" stroke="#0d0815" stroke-width="1.5"/><circle cy="0" r="5" fill="#ff3a5a"/><circle cy="0" r="9" fill="#ff3a5a" opacity=".3"/></g>
      <g fill="#ff4fd8"><circle cx="78" cy="42" r="2.2"/><circle cx="90" cy="44" r="2.2"/><circle cx="70" cy="50" r="2.2"/></g>
      <path d="M38 52V4" stroke="#3ad8ff" stroke-width="5" opacity=".5"/><path d="M38 52V4" stroke="#fff" stroke-width="1.6"/>
      <g fill="#ff7a3a"><circle cx="30" cy="30" r="2"/><circle cx="46" cy="24" r="2"/></g>
      <circle cx="74" cy="22" r="8" fill="#ffd27a" opacity=".5"/><circle cx="74" cy="22" r="4" fill="#fff"/>
      <g transform="translate(38 62)"><path d="M0 8L-4 12H4Z" fill="#ffd23a"/><path d="M0 -12L4 -3L12 5L11 9L4 6L0 8L-4 6L-11 9L-12 5L-4 -3Z" fill="#ff4d5e" stroke="#0b0a18" stroke-width="1.2" stroke-linejoin="round"/><ellipse cy="-3" rx="2" ry="4" fill="#bfe8ff"/></g>
      <text x="60" y="76" font-size="13" font-weight="900" font-style="italic" text-anchor="middle" fill="url(#nbT)" stroke="#1a0a2a" stroke-width="1" paint-order="stroke" font-family="sans-serif" letter-spacing="2">NOVA BLITZ</text>
    </svg>`,
    load: () => import('./nova-blitz/index'),
  },
  {
    id: 'smashtropolis',
    title: 'Smashtropolis',
    tagline: 'Up to 6 players! Be a giant monster and stomp the city flat, or drive a tank, helicopter or jet and stop the monsters. Play with bots or friends.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#ff8a4a"/><circle cx="96" cy="18" r="11" fill="#ffe08a"/>
      <g fill="#7a3a4a"><rect x="4" y="34" width="12" height="46"/><rect x="18" y="22" width="14" height="58"/><rect x="88" y="30" width="12" height="50"/><rect x="102" y="40" width="14" height="40"/></g>
      <g fill="#ffd27a" opacity=".8"><rect x="21" y="27" width="3" height="3"/><rect x="26" y="27" width="3" height="3"/><rect x="21" y="34" width="3" height="3"/><rect x="26" y="41" width="3" height="3"/><rect x="91" y="35" width="3" height="3"/><rect x="95" y="42" width="3" height="3"/></g>
      <rect y="70" width="120" height="10" fill="#4a3a3a"/>
      <g fill="#b0a090"><rect x="66" y="58" width="5" height="5" transform="rotate(20 68 60)"/><rect x="78" y="50" width="4" height="4" transform="rotate(-30 80 52)"/><rect x="72" y="44" width="3" height="3"/></g>
      <path d="M60 70l4-14 6 2 2 12z" fill="#8a7a6a"/>
      <g transform="translate(50 46)" stroke="#1a2a12" stroke-width="1.6" stroke-linejoin="round">
        <path d="M-14 22q-14-2-22 6" stroke-width="5" stroke="#5fbf4a" fill="none"/>
        <path d="M-8-14l3-7 3 6 3-8 3 7 3-6 2 8" fill="#ff8a2a"/>
        <ellipse cy="8" rx="13" ry="16" fill="#5fbf4a"/><ellipse cy="11" rx="8" ry="10" fill="#e8e07a"/>
        <ellipse cy="-12" rx="10" ry="8" fill="#5fbf4a"/><rect x="-8" y="-11" width="16" height="7" rx="3" fill="#5fbf4a"/>
        <circle cx="-4" cy="-14" r="2.5" fill="#fff8d0"/><circle cx="4" cy="-14" r="2.5" fill="#fff8d0"/><circle cx="-3.6" cy="-13.6" r="1.2" fill="#111"/><circle cx="4.4" cy="-13.6" r="1.2" fill="#111"/>
        <path d="M12 0l10-8" stroke-width="4" stroke="#5fbf4a"/><circle cx="23" cy="-9" r="3.5" fill="#3d8a30"/>
        <rect x="-9" y="20" width="6" height="6" fill="#3d8a30"/><rect x="3" y="20" width="6" height="6" fill="#3d8a30"/>
      </g>
      <g transform="translate(100 66)"><rect x="-5" y="-3" width="10" height="5" fill="#5a6a3a"/><rect x="-3" y="-6" width="6" height="3" fill="#5a6a3a"/><path d="M0-5l-8-3" stroke="#3a4426" stroke-width="1.5"/></g>
      <text x="60" y="13" font-size="12" font-weight="900" text-anchor="middle" fill="#ffe066" stroke="#6a1406" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">SMASHTROPOLIS</text>
    </svg>`,
    load: () => import('./smashtropolis/index'),
  },
  {
    id: 'starpoculeps',
    title: 'Starpoculeps',
    tagline: 'Tap asteroids in space, build a fleet of mining ships that mine for you, fly to richer sectors and build the Golden Asteroid.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#070b1f"/>
      <circle cx="96" cy="20" r="30" fill="#3a5cff" opacity=".25"/>
      <g fill="#fff8e0"><circle cx="10" cy="12" r="1"/><circle cx="30" cy="70" r="1.2"/><circle cx="110" cy="64" r="1"/><circle cx="62" cy="8" r=".8"/><circle cx="6" cy="44" r=".9"/><circle cx="84" cy="74" r="1"/></g>
      <path d="M60 22l12 2 9 10 1 13-8 10-14 2-11-6-4-13 5-12z" fill="#8d857c" stroke="#0a0d1a" stroke-width="2"/>
      <circle cx="56" cy="36" r="5" fill="#625b54"/><circle cx="70" cy="48" r="3.5" fill="#625b54"/><path d="M66 30l2 2-2 2-2-2z" fill="#cfd6de"/><path d="M52 50l2 2-2 2-2-2z" fill="#cfd6de"/>
      <g transform="translate(24 28)"><ellipse cy="-8" rx="9" ry="1.6" fill="#d9dde3"/><circle r="7" fill="#b8c0cc" stroke="#0a0d1a" stroke-width="1.5"/><ellipse cx="2" cy="-1" rx="4" ry="2.6" fill="#16222c"/></g>
      <path d="M31 30L50 36" stroke="#9ff4ff" stroke-width="1.5"/>
      <g transform="translate(98 50) rotate(160)"><path d="M6-6l12 6-12 6z" fill="#c94a3a" stroke="#0a0d1a" stroke-width="1.2"/><rect x="-10" y="-6" width="16" height="12" rx="3" fill="#e6e0d6" stroke="#0a0d1a" stroke-width="1.2"/></g>
      <path d="M84 46L76 44" stroke="#ff4a4a" stroke-width="1.5"/>
      <path d="M8 66l18-6" stroke="#ffd84a" stroke-width="3" opacity=".5"/><circle cx="27" cy="60" r="3.5" fill="#ffd84a" stroke="#7a4a00"/>
      <text x="60" y="76" font-size="11" font-weight="900" text-anchor="middle" fill="#ffe066" stroke="#0a0d1a" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">STARPOCULEPS</text>
    </svg>`,
    load: () => import('./starpoculeps/index'),
  },
  {
    id: 'leviathan-lure',
    title: 'Leviathan Lure',
    tagline: 'Drop your hook into the deep sea, dodge zap jellies, fight giant sea monsters and upgrade your boat to catch the Leviathan.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="llsea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38b6e8"/><stop offset=".45" stop-color="#0a3a6a"/><stop offset="1" stop-color="#12062a"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#llsea)"/>
      <rect width="120" height="14" fill="#ffd9a8"/><path d="M0 14q6-3 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0V18H0Z" fill="#dff6ff"/>
      <path d="M30 8H58L54 14H34Z" fill="#e85a4a" stroke="#0d1424" stroke-width="1"/><path d="M50 8L66 -2" stroke="#5a3a1a" stroke-width="1.4"/>
      <path d="M66 -2L70 46" stroke="#fff" stroke-width=".7" opacity=".8"/><path d="M70 46v3a2 2 0 0 1-4 0" stroke="#e8eef8" stroke-width="1.4" fill="none"/>
      <circle cx="70" cy="46" r="16" fill="#9fe8ff" opacity=".18"/>
      <g transform="translate(22 32)"><path d="M-7 0l-5-4v8z" fill="#ff9a2a"/><ellipse rx="7" ry="3.6" fill="#ffd84a" stroke="#0d1424" stroke-width=".8"/><circle cx="3.5" cy="-1" r="1" fill="#0d1424"/></g>
      <g transform="translate(96 26)" opacity=".9"><path d="M-6 0a6 5 0 0 1 12 0z" fill="#ff9ad8" stroke="#0d1424" stroke-width=".8"/><path d="M-4 0v6M0 0v7M4 0v6" stroke="#ffd2f0" stroke-width=".8"/></g>
      <g transform="translate(60 66)">
        <path d="M-56 6q14-12 28-2t26 0 26-2" stroke="#2a1240" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="M-50 2l2-5 2 5M-36 -1l2-5 2 5M-22 2l2-5 2 5" fill="#ff3a8a"/>
        <path d="M24 2l18-9-10 9 10 7z" fill="#2a1240" stroke="#0d1424" stroke-width="1"/>
        <path d="M30 -5l3 3 2-3 3 3" stroke="#fff" stroke-width="1" fill="none"/>
        <circle cx="25" cy="-1" r="2.4" fill="#ff5aa8"/><circle cx="25" cy="-1" r="5" fill="#ff5aa8" opacity=".3"/>
        <path d="M20-3q-6-10-12-8 6 1 9 9" fill="#e8d8c8"/>
      </g>
      <text x="60" y="38" font-size="12" font-weight="900" text-anchor="middle" fill="#bff4ff" stroke="#031026" stroke-width="1.6" paint-order="stroke" font-family="sans-serif" letter-spacing="1">LEVIATHAN LURE</text>
    </svg>`,
    load: () => import('./leviathan-lure/index'),
  },
  {
    id: 'kage-rush',
    title: 'Kage Rush',
    tagline: 'An endless ninja run over the rooftops. Wall-run, slide, dash and slash, fill your Ki for Shadow Mode and buy upgrades in the Dojo.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="kr-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0620"/><stop offset=".6" stop-color="#2a0f4a"/><stop offset="1" stop-color="#b0306a"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#kr-sky)"/>
      <circle cx="94" cy="20" r="11" fill="#fff6e0"/>
      <g fill="#1c1036"><rect x="4" y="30" width="14" height="50"/><rect x="22" y="22" width="12" height="58"/><rect x="62" y="34" width="16" height="46"/><rect x="100" y="28" width="14" height="52"/></g>
      <rect x="0" y="58" width="52" height="22" fill="#1a1430"/><rect x="0" y="58" width="52" height="2" fill="#3cf2ff"/>
      <rect x="70" y="52" width="50" height="28" fill="#1a1430"/><rect x="70" y="52" width="50" height="2" fill="#3cf2ff"/>
      <g fill="rgba(255,220,140,.6)"><rect x="8" y="64" width="4" height="5"/><rect x="24" y="66" width="4" height="5"/><rect x="80" y="60" width="4" height="5"/><rect x="104" y="62" width="4" height="5"/></g>
      <path d="M44 44C38 46 30 42 24 46" stroke="#ff2a4a" stroke-width="3" fill="none" stroke-linecap="round"/>
      <g transform="translate(52 50) rotate(15)" stroke-linecap="round">
        <path d="M0 0l-7 8M0 0l8 4l3 8" stroke="#1b1b28" stroke-width="4" fill="none"/>
        <rect x="-4" y="-14" width="8" height="14" rx="3" fill="#1b1b28"/>
        <circle cx="1" cy="-19" r="5.5" fill="#1b1b28"/>
        <rect x="1" y="-21" width="6" height="3" rx="1" fill="#f1c9a0"/><rect x="4" y="-20.5" width="2.5" height="1.2" fill="#fff"/>
        <path d="M3 -10L22 -20" stroke="#e8eef8" stroke-width="2"/>
      </g>
      <path d="M58 26A26 26 0 0 1 82 46" stroke="#bfefff" stroke-width="3" fill="none" opacity=".8"/>
      <text x="60" y="16" font-size="15" font-weight="900" font-style="italic" text-anchor="middle" fill="#fff" stroke="#ff2a4a" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">KAGE RUSH</text>
    </svg>`,
    load: () => import('./kage-rush/index'),
  },
  {
    id: 'purrista',
    title: 'Purrista',
    tagline: 'Run a chill cat café: serve cozy drinks to critter customers, pet your cats, adopt new ones and decorate.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#fbe9cf"/>
      <g fill="#f5dcb8"><rect x="4" width="10" height="56"/><rect x="26" width="10" height="56"/><rect x="48" width="10" height="56"/><rect x="70" width="10" height="56"/><rect x="92" width="10" height="56"/></g>
      <rect x="60" y="8" width="42" height="30" fill="#8fd8ff" stroke="#fff" stroke-width="3"/>
      <rect y="56" width="120" height="24" fill="#d9a46a"/>
      <rect x="-2" y="40" width="40" height="40" fill="#b9825a" stroke="#4a2e2a" stroke-width="1.5"/><rect x="-2" y="38" width="42" height="4" rx="2" fill="#fff4e6" stroke="#4a2e2a" stroke-width="1.5"/>
      <g stroke="#4a2e2a" stroke-width="1.5"><rect x="8" y="24" width="20" height="14" rx="3" fill="#c8ccd6"/><rect x="11" y="27" width="14" height="4" rx="1" fill="#ff8fa8"/></g>
      <g transform="translate(86 70)" stroke="#4a2e2a" stroke-width="1.5">
        <path d="M-8 -2C-18 -2 -20 -14 -14 -18" fill="none" stroke-width="5"/><path d="M-8 -2C-18 -2 -20 -14 -14 -18" fill="none" stroke="#f5a54a" stroke-width="2.6"/>
        <ellipse cy="-9" rx="8" ry="10" fill="#f5a54a"/>
        <path d="M-6 -24l-1 -8 5 4zM6 -24l1 -8 -5 4z" fill="#f5a54a"/>
        <ellipse cy="-21" rx="8" ry="7" fill="#f5a54a"/>
        <path d="M-4.5 -21a1.6 1.6 0 0 1 3 0M1.5 -21a1.6 1.6 0 0 1 3 0" fill="none" stroke-width="1.2"/>
      </g>
      <g transform="translate(58 66)" stroke="#4a2e2a" stroke-width="1.4"><path d="M7 -4a4 4 0 0 1 0 8" fill="none" stroke-width="3"/><rect x="-7" y="-7" width="14" height="13" rx="3" fill="#fff"/><ellipse cy="-6.5" rx="6" ry="2" fill="#6b3e22"/></g>
      <path d="M58 52q-2 -4 0 -8M62 52q2 -4 0 -8" stroke="#fff" stroke-width="1.5" fill="none"/>
      <path d="M100 42c-4-3-2-7 1-5 3-2 5 2 1 5z" fill="#ff6b8a" stroke="#4a2e2a" stroke-width="1"/>
      <text x="80" y="54" font-size="13" font-weight="900" text-anchor="middle" fill="#ff8fa8" stroke="#4a2e2a" stroke-width="1.3" paint-order="stroke" font-family="sans-serif" letter-spacing="1">PURRISTA</text>
    </svg>`,
    load: () => import('./purrista/index'),
  },
  {
    id: 'fold-and-float',
    title: 'Fold & Float',
    tagline: 'A chill paper boat trip down an endless river. Scoop up glimmers, wave at ducks and drift through five places.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fd16a"/>
      <path d="M30 0Q60 20 40 40T50 80H86Q70 60 88 40T70 0Z" fill="#ecdcaa"/>
      <path d="M34 0Q64 20 44 40T54 80H82Q66 60 84 40T66 0Z" fill="#5cc6ea"/>
      <path d="M46 6l2 3M60 52l1 4M70 20l1 3M52 70l1 3" stroke="#fff" stroke-width="1.5" opacity=".6"/>
      <circle cx="14" cy="18" r="10" fill="#3f8f3a"/><circle cx="12" cy="16" r="7" fill="#56ab48"/>
      <circle cx="104" cy="60" r="11" fill="#3f8f3a"/><circle cx="102" cy="58" r="8" fill="#56ab48"/>
      <circle cx="100" cy="14" r="8" fill="#f19cc4"/><circle cx="18" cy="64" r="7" fill="#f19cc4"/>
      <g transform="translate(62 26)"><path d="M-3-4l-2-1 2 0zM3-4l2-1-2 0z" fill="#ffe45c"/><path d="M0-6l1.6 4.4L6 0l-4.4 1.6L0 6l-1.6-4.4L-6 0l4.4-1.6z" fill="#ffe45c"/></g>
      <g transform="translate(52 16)"><path d="M0-5l1.3 3.7L5 0l-3.7 1.3L0 5l-1.3-3.7L-5 0l3.7-1.3z" fill="#ffe45c"/></g>
      <g transform="translate(70 40)"><circle r="6" fill="#3f9a4a"/><circle cx="-2" cy="-1" r="2.6" fill="#ffc4de"/><circle cx="2" cy="-1" r="2.6" fill="#ff9cc8"/><circle cy="2" r="2.6" fill="#ffc4de"/><circle r="1.4" fill="#ffe066"/></g>
      <g transform="translate(58 58) rotate(-12)"><ellipse cx="2" cy="3" rx="9" ry="15" fill="rgba(0,30,60,.2)"/><path d="M0-16L8-8V8L0 15L-8 8V-8Z" fill="#fbfaf4" stroke="#9a9486" stroke-width="1.2" stroke-linejoin="round"/><path d="M0-9L5 3L0 8L-5 3Z" fill="#dcd8cc" stroke="#9a9486" stroke-width="1"/></g>
      <text x="60" y="76" font-size="11" font-weight="900" text-anchor="middle" fill="#fff" stroke="#2a7fb0" stroke-width="2.5" paint-order="stroke" font-family="sans-serif" letter-spacing="1">FOLD &amp; FLOAT</text>
    </svg>`,
    load: () => import('./fold-and-float/index'),
  },
  {
    id: 'slimepoculeps',
    title: 'Slimepoculeps',
    tagline: 'Drag two slimes together and they squish into a brand-new one! 55 to find. Squish for goo, buy slimes, pens and machines, and launch the Slime Rocket for Star Jelly. Numbers go up!',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fd86a"/>
      <rect x="6" y="26" width="108" height="50" rx="6" fill="rgba(150,110,60,.3)" stroke="#7a4a22" stroke-width="3"/>
      <g transform="translate(34 66)"><path d="M-16 0C-16-18-8-26 0-26S16-18 16 0Q0 4-16 0Z" fill="#6fdc5a" stroke="#2f8f2a" stroke-width="2"/><circle cx="-5" cy="-12" r="3" fill="#fff"/><circle cx="5" cy="-12" r="3" fill="#fff"/><circle cx="-4.5" cy="-11.5" r="1.6"/><circle cx="5.5" cy="-11.5" r="1.6"/></g>
      <g transform="translate(66 62)"><path d="M-12 0C-12-14-6-20 0-20S12-14 12 0Q0 3-12 0Z" fill="#ff8fd0" stroke="#b2407e" stroke-width="2"/><circle cx="-4" cy="-9" r="2.4" fill="#fff"/><circle cx="4" cy="-9" r="2.4" fill="#fff"/><circle cx="-3.6" cy="-8.6" r="1.2"/><circle cx="4.4" cy="-8.6" r="1.2"/></g>
      <g transform="translate(94 66)"><path d="M-14 0C-14-16-7-23 0-23S14-16 14 0Q0 3-14 0Z" fill="#ffd23a" stroke="#a8780a" stroke-width="2"/><path d="M-6-22l-1-7 4 3 3-5 3 5 4-3-1 7z" fill="#ffd23a" stroke="#8a5a00" stroke-width="1"/><circle cx="-4" cy="-11" r="2.6" fill="#fff"/><circle cx="4" cy="-11" r="2.6" fill="#fff"/><circle cx="-3.6" cy="-10.6" r="1.3"/><circle cx="4.4" cy="-10.6" r="1.3"/></g>
      <text x="60" y="18" font-size="13" font-weight="900" text-anchor="middle" fill="#b8ff7a" stroke="#1f5a16" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">SLIMEPOCULEPS</text>
    </svg>`,
    load: () => import('./slimepoculeps/index'),
  },
  {
    id: 'sweetotron',
    title: 'Sweetotron',
    tagline: 'Crank out gumdrops, buy candy machines, hire gnomes and candy bots, and save up to launch the Candy Moon.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#ffeaf3"/>
      <rect y="62" width="120" height="18" fill="#c9a0d8"/><rect y="62" width="120" height="2" fill="#3a1d3a"/>
      <rect x="40" y="44" width="62" height="7" rx="3.5" fill="#4a4458"/>
      <path d="M50 46l2 1.5-2 1.5M62 46l2 1.5-2 1.5M74 46l2 1.5-2 1.5M86 46l2 1.5-2 1.5" stroke="#ffd23a" stroke-width="1.2" fill="none"/>
      <g stroke="#3a1d3a" stroke-width="1.5">
        <path d="M14 22h22l-5 7H19z" fill="#e8e2f0"/><rect x="11" y="28" width="28" height="24" rx="3" fill="#ff7aa8"/><circle cx="24" cy="38" r="6" fill="#fffbe8"/>
        <path d="M39 36l6 3v6l-6-2z" fill="#c9c2d4"/><circle cx="11" cy="38" r="3" fill="#ffd23a"/><path d="M11 38v-8" stroke-width="2"/><circle cx="11" cy="30" r="2.2" fill="#e8303a"/>
        <path d="M48 44c0-9 10-9 10 0z" fill="#52d46a"/><path d="M64 44c0-9 10-9 10 0z" fill="#ffcc33"/>
        <rect x="83" y="34" width="2" height="10" fill="#fff"/><circle cx="84" cy="32" r="5.5" fill="#6fd0ff"/>
        <rect x="100" y="42" width="16" height="14" rx="2" fill="#c98a4a"/>
      </g>
      <path d="M21 38c2-3 5 0 3 2" stroke="#ff4f7a" stroke-width="2" fill="none"/>
      <path d="M84 32m-3 0a3 3 0 1 0 3-3" stroke="#fff" stroke-width="1.4" fill="none"/>
      <g transform="translate(20 70)" stroke="#3a1d3a" stroke-width="1"><path d="M-4-4l4-10 4 10z" fill="#e8303a"/><circle cy="-3" r="3" fill="#ffd2a8"/><rect x="-4" y="0" width="8" height="6" rx="2" fill="#3f7ad8"/></g>
      <text x="64" y="16" font-size="15" font-weight="900" text-anchor="middle" fill="#ff8ac0" stroke="#3a1d3a" stroke-width="1.3" paint-order="stroke" font-family="sans-serif" letter-spacing="1">SWEETOTRON</text>
    </svg>`,
    load: () => import('./sweetotron/index'),
  },
  {
    id: 'bombots',
    title: 'Bombots',
    tagline: 'Fire robot bots out of a cannon to topple towers, set off TNT and pop the Grumblins. 32 levels, real physics, even on the moon!',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="bbsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ec8ff"/><stop offset="1" stop-color="#d8f3ff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#bbsky)"/>
      <path d="M0 62Q30 52 60 60T120 56V80H0Z" fill="#9fd99a"/>
      <rect y="66" width="120" height="14" fill="#7a5230"/><rect y="66" width="120" height="4" fill="#58b048"/>
      <g stroke="#7a4a1e" stroke-width="1"><rect x="78" y="44" width="4" height="22" fill="#c98a4b"/><rect x="98" y="44" width="4" height="22" fill="#c98a4b"/><rect x="76" y="40" width="28" height="4" fill="#c98a4b"/>
      <rect x="83" y="22" width="4" height="18" fill="#bfefff" stroke="#6fb8d8"/><rect x="95" y="22" width="4" height="18" fill="#bfefff" stroke="#6fb8d8"/><rect x="81" y="18" width="20" height="4" fill="#bfefff" stroke="#6fb8d8"/></g>
      <g transform="translate(90 59)"><circle r="6" fill="#5cc236" stroke="#2a6a14" stroke-width="1"/><circle cx="-2" cy="-1.5" r="1.8" fill="#fff"/><circle cx="2" cy="-1.5" r="1.8" fill="#fff"/><circle cx="-2.4" cy="-1.3" r=".8"/><circle cx="1.6" cy="-1.3" r=".8"/><path d="M-2.5 2Q0 4 2.5 2" stroke="#1f3a10" fill="none"/></g>
      <g transform="translate(91 34)"><circle r="4.5" fill="#5cc236" stroke="#2a6a14" stroke-width="1"/><circle cx="-1.5" cy="-1" r="1.3" fill="#fff"/><circle cx="1.5" cy="-1" r="1.3" fill="#fff"/></g>
      <g transform="translate(108 58)"><rect x="-5" y="-5" width="10" height="10" fill="#d63a2a" stroke="#6a2a1a"/><rect x="-5" y="-1.5" width="10" height="3" fill="#ffd23a"/></g>
      <path d="M22 54Q40 22 64 30" stroke="#fff" stroke-width="2" stroke-dasharray="2 3" fill="none"/>
      <g transform="translate(66 31)"><circle r="5" fill="#ff4d4d" stroke="#5a1010" stroke-width="1"/><rect x="-1" y="-3" width="6" height="4" rx="1.5" fill="#1a1e2a"/><circle cx="2.2" cy="-1" r="1" fill="#7af0ff"/></g>
      <g transform="translate(18 58) rotate(-35)"><rect x="-3" y="-4" width="16" height="8" rx="2" fill="#3a4258"/><rect x="11" y="-4.5" width="2.5" height="9" fill="#ffd23a"/></g>
      <rect x="10" y="57" width="16" height="9" rx="3" fill="#2a2f40"/><circle cx="13" cy="65" r="3" fill="#1a1a22"/><circle cx="23" cy="65" r="3" fill="#1a1a22"/>
      <text x="44" y="14" font-size="13" font-weight="900" text-anchor="middle" fill="#ffd23a" stroke="#3a1a00" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">BOMBOTS</text>
    </svg>`,
    load: () => import('./bombots/index'),
  },
  {
    id: 'zap-dash',
    title: 'Zap Dash',
    tagline: 'Run, wall jump and ZAP DASH through 4 worlds, find 24 hidden stars and stomp King Glorp!',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="zdsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ec4ff"/><stop offset="1" stop-color="#d9f5ff"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#zdsky)"/>
      <path d="M0 62Q30 44 60 58T120 52V80H0Z" fill="#a9dfa0"/>
      <rect y="64" width="44" height="16" fill="#a06f42"/><rect y="64" width="44" height="5" fill="#55c943"/>
      <rect x="70" y="64" width="50" height="16" fill="#a06f42"/><rect x="70" y="64" width="50" height="5" fill="#55c943"/>
      <rect x="78" y="40" width="22" height="5" rx="2" fill="#c98a4b"/>
      <path d="M86 26l-4 7h3l-2 6 6-8h-3l2-5z" fill="#ffe14a" stroke="#a86a00" stroke-width=".8"/>
      <path d="M101 50l2.4 5 5.4.6-4 3.6 1.1 5.3-4.9-2.7-4.9 2.7 1.1-5.3-4-3.6 5.4-.6z" fill="#fff27a" stroke="#d89a00" stroke-width=".8"/>
      <g transform="translate(108 64)"><path d="M-9 0q-1-11 9-11t9 11z" fill="#5fd94a"/><circle cx="-3" cy="-6" r="2" fill="#fff"/><circle cx="3" cy="-6" r="2" fill="#fff"/><circle cx="-2.6" cy="-6" r="1"/><circle cx="3.4" cy="-6" r="1"/></g>
      <g fill="#7af0ff" opacity=".6"><circle cx="30" cy="44" r="7"/><circle cx="38" cy="42" r="5"/><circle cx="45" cy="41" r="3.5"/></g>
      <g transform="translate(56 50)">
        <path d="M-3-11q-3-6-6-8M3-11q3-6 6-8" stroke="#3a2a5a" stroke-width="1.4" fill="none"/>
        <circle cx="-9" cy="-19" r="2.2" fill="#7af0ff"/><circle cx="9" cy="-19" r="2.2" fill="#7af0ff"/>
        <circle r="10" fill="#ffc61a" stroke="#d0801a" stroke-width="1.5"/>
        <ellipse cx="2" cy="-3" rx="2.6" ry="3.4" fill="#fff"/><ellipse cx="7" cy="-3" rx="2.6" ry="3.4" fill="#fff"/>
        <circle cx="3" cy="-2.6" r="1.5"/><circle cx="8" cy="-2.6" r="1.5"/>
        <path d="M0 2l-3 4h2.5l-1.5 4 4.5-5h-2.5l1.5-3z" fill="#ff8a1a"/>
      </g>
      <text x="60" y="15" font-size="14" font-weight="900" text-anchor="middle" fill="#ffe14a" stroke="#6a2a00" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="2">ZAP DASH</text>
    </svg>`,
    load: () => import('./zap-dash/index'),
  },
  {
    id: 'doomvault',
    title: 'Doomvault',
    tagline: 'Pick a hero and fight down 12 random dungeon floors. Grab loot, stack crazy powers and beat 3 giant bosses.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#120814"/>
      <radialGradient id="dvg" cx=".5" cy=".75" r=".6"><stop offset="0" stop-color="#ff6a2a" stop-opacity=".55"/><stop offset="1" stop-color="#ff6a2a" stop-opacity="0"/></radialGradient>
      <rect width="120" height="80" fill="url(#dvg)"/>
      <path d="M0 80V52h120v28z" fill="#3a2a2c"/><path d="M0 52h120" stroke="#6e4a3a" stroke-width="3"/>
      <path d="M30 80V38a30 30 0 0 1 60 0v42z" fill="#07040a" stroke="#4a3038" stroke-width="4"/>
      <g transform="translate(14 30)"><rect x="-1.5" y="0" width="3" height="8" fill="#4a3020"/><ellipse cy="-3" rx="3.5" ry="5.5" fill="#ff7a1a"/><ellipse cy="-2" rx="1.6" ry="3" fill="#ffe066"/></g>
      <g transform="translate(106 30)"><rect x="-1.5" y="0" width="3" height="8" fill="#4a3020"/><ellipse cy="-3" rx="3.5" ry="5.5" fill="#ff7a1a"/><ellipse cy="-2" rx="1.6" ry="3" fill="#ffe066"/></g>
      <g transform="translate(44 66)"><ellipse cy="8" rx="9" ry="3" fill="rgba(0,0,0,.4)"/><path d="M-7-4h14l2 11h-18z" fill="#d8433b"/><rect x="-6" y="-6" width="12" height="11" rx="3" fill="#9aa7b8"/><circle cy="-11" r="6.5" fill="#9aa7b8"/><rect x="1" y="-13" width="6" height="2.5" fill="#1a1620"/><path d="M6-2L26-10" stroke="#e8eef6" stroke-width="3"/><path d="M5 1L9-5" stroke="#e9c54a" stroke-width="3"/></g>
      <path d="M50 52Q60 40 72 50" stroke="#fff6c8" stroke-width="2.5" fill="none" opacity=".8"/>
      <g transform="translate(82 62)"><ellipse cy="9" rx="11" ry="3.5" fill="rgba(0,0,0,.4)"/><ellipse cy="1" rx="11" ry="9" fill="#3d9a2b"/><ellipse rx="10.5" ry="8.5" fill="#6fd64f"/><circle cx="-3.5" cy="-1" r="2.6" fill="#fff"/><circle cx="3.5" cy="-1" r="2.6" fill="#fff"/><circle cx="-3" cy="-.5" r="1.2"/><circle cx="4" cy="-.5" r="1.2"/><path d="M-7-5l4 2M7-5l-4 2" stroke="#111" stroke-width="1.3"/></g>
      <g fill="#ffd84a"><circle cx="64" cy="72" r="2.4"/><circle cx="70" cy="74" r="2.4"/></g><path d="M58 70l3-4 3 4-3 4z" fill="#7ae8ff"/>
      <text x="60" y="17" font-size="15" font-weight="900" text-anchor="middle" fill="#ffb43a" stroke="#4a0a0a" stroke-width="1.6" paint-order="stroke" font-family="sans-serif" letter-spacing="1.5">DOOMVAULT</text>
    </svg>`,
    load: () => import('./doomvault/index'),
  },
  {
    id: 'coin-flip',
    title: 'Coin Flip',
    tagline: 'Flip the coin! Same side 3 times and it turns to ice, 5 and it catches fire. What happens at 10? Up to 8 players watch the same coin.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#2f6b4f"/>
      <circle cx="60" cy="80" r="46" fill="#285c44"/>
      <ellipse cx="60" cy="66" rx="20" ry="4" fill="rgba(0,0,0,.25)"/>
      <g transform="translate(60 38)">
        <image href="${coinFlipArt}" x="-23" y="-23" width="46" height="46"/>
      </g>
      <path d="M30 30q-6-10 2-18M90 30q6-10-2-18" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".6"/>
      <text x="60" y="76" font-size="11" font-weight="900" text-anchor="middle" fill="#ffe066" stroke="#1d3f2e" stroke-width="1.2" paint-order="stroke" font-family="sans-serif" letter-spacing="1">COIN FLIP</text>
    </svg>`,
    load: () => import('./coin-flip/index'),
  },
  {
    id: 'o-and-d',
    title: 'O&D',
    tagline: 'Cartoon city heist: steal cars, rob the bank and outrun the cops. Or get a cop job, jail the stealers and work up to a tank.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#7cc35a"/>
      <rect y="44" width="120" height="18" fill="#5b5d66"/><path d="M4 53h12M28 53h12M52 53h12M76 53h12M100 53h12" stroke="#e8d36a" stroke-width="2"/>
      <rect x="70" y="6" width="44" height="30" fill="#2d4f8f"/><rect x="70" y="26" width="44" height="12" fill="#dfe8f7"/><rect x="88" y="29" width="8" height="9" fill="#5a3a1e"/>
      <rect x="74" y="12" width="36" height="9" fill="#1a3a7a"/><text x="92" y="19" font-size="6.5" font-weight="900" text-anchor="middle" fill="#fff" font-family="sans-serif">POLICE</text>
      <circle cx="92" cy="7" r="2.5" fill="#ff3a4a"/>
      <g transform="translate(30 60)"><ellipse cy="6" rx="8" ry="3" fill="rgba(0,0,0,.2)"/><rect x="-4" y="-2" width="3.5" height="8" fill="#22222a"/><rect x=".5" y="-2" width="3.5" height="8" fill="#22222a"/><rect x="-6" y="-13" width="12" height="11" rx="3" fill="#3a3a44"/><circle cy="-18" r="6" fill="#f1c9a0"/><path d="M-6.3 -19a6.3 6.3 0 0 1 12.6 0z" fill="#222"/><rect x="-6" y="-19" width="12" height="3" fill="#111"/><circle cx="9" cy="-4" r="4.5" fill="#c9a56a"/><text x="9" y="-2" font-size="6" font-weight="900" text-anchor="middle" fill="#2a7a2a" font-family="sans-serif">$</text></g>
      <g transform="translate(56 58)"><ellipse cy="6" rx="8" ry="3" fill="rgba(0,0,0,.2)"/><rect x="-4" y="-2" width="3.5" height="8" fill="#1d2f5a"/><rect x=".5" y="-2" width="3.5" height="8" fill="#1d2f5a"/><rect x="-6" y="-13" width="12" height="11" rx="3" fill="#2d4f9f"/><path d="M-2 -10l1 2 2 .2-1.5 1.3.5 2-2-1-2 1 .5-2-1.5-1.3 2-.2z" fill="#ffd23a"/><circle cy="-18" r="6" fill="#f1c9a0"/><ellipse cy="-23" rx="7" ry="3" fill="#1d2f5a"/><rect x="-5" y="-27" width="10" height="4" fill="#1d2f5a"/><path d="M-2.5 -15q2.5 2 5 0" stroke="#6a2a1a" fill="none"/></g>
      <g transform="translate(14 22)"><rect x="-6" y="-12" width="12" height="11" rx="3" fill="#d93a32"/><rect x="-6" y="-9.5" width="12" height="2.2" fill="#3aa14a"/><rect x="-6" y="-5" width="12" height="2.2" fill="#3aa14a"/><circle cy="-17" r="6" fill="#f1c9a0"/><rect x="-6" y="-24" width="12" height="5" fill="#2a4a3e"/><rect x="-5" y="-18.5" width="4" height="3" fill="#1f3a2e"/><rect x="1" y="-18.5" width="4" height="3" fill="#1f3a2e"/></g>
      <text x="40" y="30" font-size="22" font-weight="900" text-anchor="middle" fill="#ffd23a" stroke="#1a2a5a" stroke-width="1.6" paint-order="stroke" font-family="sans-serif" letter-spacing="1">O&amp;D</text>
    </svg>`,
    load: () => import('./o-and-d/index'),
  },
  {
    id: 'catch-it',
    title: 'Catch it!',
    tagline: '7 cities, fields and caves full of 114 different pets. Touch one to catch it, then battle village people with a team of 5.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#8fd8ff"/>
      <ellipse cx="22" cy="14" rx="12" ry="5" fill="#fff"/><ellipse cx="96" cy="20" rx="10" ry="4" fill="#fff"/>
      <path d="M0 46Q30 38 60 46T120 44V80H0Z" fill="#7ccb5b"/>
      <path d="M78 46h42v34H70Z" fill="#5f5866"/><path d="M84 80q2-22 14-22t14 22z" fill="#231c2b"/>
      <g fill="#3f9e4a"><path d="M8 60l3-8 3 8zM16 64l3-9 3 9zM40 70l3-8 3 8z"/></g>
      <rect x="18" y="30" width="22" height="16" fill="#f3e6cf" stroke="#2b2233" stroke-width="1.2"/><path d="M15 31L29 21L43 31Z" fill="#e0533d" stroke="#2b2233" stroke-width="1.2"/><rect x="26" y="38" width="6" height="8" fill="#6a4a3a"/>
      <g transform="translate(62 66)"><ellipse rx="11" ry="2.5" fill="rgba(0,0,0,.2)"/><ellipse cy="-9" rx="11" ry="9" fill="#ffd54f" stroke="#2b2233" stroke-width="1.4"/><path d="M-6 -16l-3-9 6 5zM6 -16l3-9-6 5z" fill="#ffd54f" stroke="#2b2233" stroke-width="1.2"/><circle cx="-4" cy="-10" r="1.8" fill="#2b2233"/><circle cx="4" cy="-10" r="1.8" fill="#2b2233"/><path d="M-2 -6q2 1.5 4 0" stroke="#2b2233" fill="none"/><path d="M8 -24l3-4-1 3 3-1-4 5z" fill="#ffe23a" stroke="#2b2233" stroke-width=".8"/></g>
      <g transform="translate(44 52) rotate(-20)"><circle r="7" fill="#fafafa" stroke="#2b2233" stroke-width="1.4"/><path d="M-7 0a7 7 0 0 1 14 0z" fill="#e53935" stroke="#2b2233" stroke-width="1.4"/><circle r="2.2" fill="#fff" stroke="#2b2233" stroke-width="1.2"/></g>
      <path d="M50 46q4-8 8-6" stroke="#fff" stroke-width="1.5" fill="none" stroke-dasharray="2 2"/>
      <text x="60" y="17" font-size="16" font-weight="900" text-anchor="middle" fill="#e53935" stroke="#2b2233" stroke-width="1.4" paint-order="stroke" font-family="sans-serif" letter-spacing="1">CATCH IT!</text>
    </svg>`,
    load: () => import('./catch-it/index'),
  },
  {
    id: 'gem-grotto',
    title: 'Gem Grotto',
    tagline: 'Swap glittering gems to make rows of 3. Build Blasters, Bombs and Prisms, crack the ice and beat 24 cave levels.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><radialGradient id="ggbg" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#6b3fb8"/><stop offset="1" stop-color="#160c38"/></radialGradient></defs>
      <rect width="120" height="80" fill="url(#ggbg)"/>
      <rect x="22" y="18" width="76" height="58" rx="6" fill="rgba(0,0,0,.35)"/>
      <circle cx="35" cy="31" r="7" fill="#ff4d6d" stroke="#a3122f" stroke-width="1.4"/>
      <path d="M54 24l8 14h-16z" fill="#ffb02e" stroke="#a8620a" stroke-width="1.4"/>
      <path d="M73 24l7 7-7 7-7-7z" fill="#3fa9ff" stroke="#145fa8" stroke-width="1.4"/>
      <path d="M86 26h6l3 3v5l-3 3h-6l-3-3v-5z" fill="#3ddc84" stroke="#14874a" stroke-width="1.4"/>
      <path d="M35 44l6 3.5v7l-6 3.5-6-3.5v-7z" fill="#b26bff" stroke="#6a24b8" stroke-width="1.4"/>
      <path d="M54 44l7 7-7 7-7-7z" fill="#3fa9ff" stroke="#145fa8" stroke-width="1.4"/>
      <circle cx="73" cy="51" r="7" fill="#ff4d6d" stroke="#a3122f" stroke-width="1.4"/><rect x="66" y="49" width="14" height="2" fill="#fff"/><rect x="66" y="53" width="14" height="2" fill="#fff"/>
      <circle cx="89" cy="51" r="7" fill="#ff4d6d" stroke="#a3122f" stroke-width="1.4"/>
      <circle cx="35" cy="68" r="6" fill="#ff4d6d" stroke="#a3122f" stroke-width="1.4"/>
      <path d="M54 61l2 4.4 4.8.6-3.5 3.3.9 4.7-4.2-2.4-4.2 2.4.9-4.7-3.5-3.3 4.8-.6z" fill="#f2f2f2" stroke="#8c95a8" stroke-width="1.2"/>
      <path d="M73 62l6 10h-12z" fill="#ffb02e" stroke="#a8620a" stroke-width="1.4"/>
      <circle cx="89" cy="68" r="6" fill="#fff" opacity=".9"/><circle cx="89" cy="68" r="4" fill="#ff7ad9"/>
      <g fill="#fff"><path d="M14 30l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z"/><path d="M106 60l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/></g>
    </svg>`,
    load: () => import('./gem-grotto/index'),
  },
  {
    id: 'beat-bop',
    title: 'Beat Bop',
    tagline: 'A rhythm game: hit the notes as they land on the beat. 8 songs made of real music, 3 difficulties and a dancing speaker buddy.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#1a0b3a"/>
      <g fill="none" stroke="#b26bff" stroke-width="1.5" opacity=".5"><circle cx="60" cy="30" r="22"/><circle cx="60" cy="30" r="36"/></g>
      <rect x="30" y="0" width="60" height="80" fill="rgba(8,4,24,.7)"/>
      <g opacity=".25"><rect x="31" y="0" width="13" height="66" fill="#ff5fa2"/><rect x="46" y="0" width="13" height="66" fill="#ffcf3a"/><rect x="61" y="0" width="13" height="66" fill="#3ce0a0"/><rect x="76" y="0" width="13" height="66" fill="#4fb4ff"/></g>
      <rect x="30" y="64" width="60" height="2.5" fill="#fff"/>
      <g stroke-width="2" fill="none"><circle cx="37.5" cy="65" r="5" stroke="#ff5fa2"/><circle cx="52.5" cy="65" r="5" stroke="#ffcf3a"/><circle cx="67.5" cy="65" r="5" stroke="#3ce0a0"/><circle cx="82.5" cy="65" r="5" stroke="#4fb4ff"/></g>
      <rect x="32" y="50" width="11" height="5" rx="2.5" fill="#ff5fa2"/><rect x="62" y="36" width="11" height="5" rx="2.5" fill="#3ce0a0"/><rect x="47" y="22" width="11" height="5" rx="2.5" fill="#ffcf3a"/><rect x="77" y="10" width="11" height="5" rx="2.5" fill="#4fb4ff"/>
      <circle cx="67.5" cy="65" r="9" fill="none" stroke="#3ce0a0" stroke-width="1.5" opacity=".6"/>
      <g transform="translate(104 48)"><rect x="-11" y="-11" width="22" height="22" rx="6" fill="#ff7ad9"/><circle cy="2" r="6" fill="#1a0b3a"/><circle cx="-4" cy="-6" r="2" fill="#fff"/><circle cx="4" cy="-6" r="2" fill="#fff"/></g>
      <text x="104" y="28" font-size="10" fill="#fff" text-anchor="middle">♪</text><text x="14" y="40" font-size="12" fill="#ffcf3a" text-anchor="middle">♫</text>
      <text x="16" y="70" font-size="9" font-weight="900" fill="#fff27a" text-anchor="middle" font-family="sans-serif" transform="rotate(-12 16 70)">PERFECT!</text>
    </svg>`,
    load: () => import('./beat-bop/index'),
  },
  {
    id: 'brick-blitz',
    title: 'Brick Blitz',
    tagline: 'Bounce the ball off your paddle to smash 12 levels of bricks. Catch lasers, multi-ball, fireballs and more. Watch out for TNT!',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <defs><linearGradient id="bkbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#24135a"/><stop offset="1" stop-color="#0e2a4a"/></linearGradient></defs>
      <rect width="120" height="80" fill="url(#bkbg)"/>
      <g stroke="#0b0820" stroke-width="1"><rect x="8" y="10" width="16" height="7" rx="1.5" fill="#ff5f7a"/><rect x="25" y="10" width="16" height="7" rx="1.5" fill="#ff5f7a"/><rect x="42" y="10" width="16" height="7" rx="1.5" fill="#9aa6b8"/><rect x="59" y="10" width="16" height="7" rx="1.5" fill="#ff5f7a"/><rect x="76" y="10" width="16" height="7" rx="1.5" fill="#ff5f7a"/><rect x="93" y="10" width="16" height="7" rx="1.5" fill="#ff5f7a"/>
      <rect x="8" y="18" width="16" height="7" rx="1.5" fill="#b26bff"/><rect x="25" y="18" width="16" height="7" rx="1.5" fill="#b26bff"/><rect x="42" y="18" width="16" height="7" rx="1.5" fill="#ff4d4d"/><rect x="76" y="18" width="16" height="7" rx="1.5" fill="#b26bff"/><rect x="93" y="18" width="16" height="7" rx="1.5" fill="#b26bff"/>
      <rect x="8" y="26" width="16" height="7" rx="1.5" fill="#5ad1ff"/><rect x="93" y="26" width="16" height="7" rx="1.5" fill="#5ad1ff"/><rect x="25" y="26" width="16" height="7" rx="1.5" fill="#5ad1ff"/></g>
      <text x="50" y="24" font-size="4.5" font-weight="900" fill="#fff" text-anchor="middle" font-family="sans-serif">TNT</text>
      <g fill="#ffdc5e"><circle cx="66" cy="24" r="2"/><circle cx="70" cy="20" r="1.4"/><circle cx="62" cy="27" r="1.2"/><circle cx="72" cy="27" r="1"/></g>
      <circle cx="68" cy="46" r="3.5" fill="#fff"/><circle cx="72" cy="52" r="2.4" fill="#9fe8ff" opacity=".5"/><circle cx="75" cy="57" r="1.6" fill="#9fe8ff" opacity=".3"/>
      <rect x="40" y="44" width="14" height="8" rx="4" fill="#ff5fa2" stroke="#fff" stroke-width="1"/><text x="47" y="50.5" font-size="6" font-weight="900" text-anchor="middle" fill="#fff" font-family="sans-serif">M</text>
      <rect x="62" y="68" width="30" height="6" rx="3" fill="#e8f4ff"/>
      <text x="22" y="62" font-size="11" font-weight="900" fill="#5ad1ff" stroke="#ff5f7a" stroke-width=".8" paint-order="stroke" font-family="sans-serif" transform="rotate(-8 22 62)">BRICK</text>
      <text x="26" y="74" font-size="11" font-weight="900" fill="#5ad1ff" stroke="#ff5f7a" stroke-width=".8" paint-order="stroke" font-family="sans-serif" transform="rotate(-8 26 74)">BLITZ</text>
    </svg>`,
    load: () => import('./brick-blitz/index'),
  },
  {
    id: 'box-bunny',
    title: 'Box Bunny',
    tagline: 'A bunny puzzle: push every carrot crate onto a basket. You can only push, never pull! 15 levels, with undo.',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#9fe3ff"/>
      <ellipse cx="96" cy="12" rx="12" ry="4" fill="#fff"/>
      <rect x="10" y="20" width="100" height="56" fill="#86c862"/>
      <g fill="#2f7a3a"><rect x="10" y="20" width="100" height="12" rx="5"/><rect x="10" y="64" width="100" height="12" rx="5"/><rect x="10" y="20" width="12" height="56" rx="5"/><rect x="98" y="20" width="12" height="56" rx="5"/></g>
      <g fill="#3f9a4a"><circle cx="20" cy="26" r="5"/><circle cx="44" cy="25" r="5"/><circle cx="70" cy="26" r="5"/><circle cx="96" cy="25" r="5"/><circle cx="30" cy="70" r="5"/><circle cx="64" cy="70" r="5"/><circle cx="92" cy="70" r="5"/></g>
      <ellipse cx="82" cy="48" rx="8" ry="6.5" fill="#b07a3a"/><ellipse cx="82" cy="48" rx="5.5" ry="4" fill="#7a4a1a"/>
      <g transform="translate(52 38)"><rect width="18" height="18" rx="2" fill="#c98a4a"/><rect x="2.5" y="2.5" width="13" height="13" fill="none" stroke="#7a4a22" stroke-width="1.4"/><path d="M2.5 2.5L15.5 15.5" stroke="#7a4a22" stroke-width="1.4"/><path d="M10 -1l3 0-1.5 5z" fill="#ff8a2a"/><path d="M11 -1q-2-4 0-5q2 1 0 5" fill="#3ca04a"/></g>
      <g transform="translate(34 58)"><ellipse cy="0" rx="8" ry="2" fill="rgba(0,0,0,.2)"/><ellipse cx="-1" cy="-7" rx="8" ry="6.5" fill="#fff"/><circle cx="4" cy="-14" r="5.5" fill="#fff"/><ellipse cx="2" cy="-23" rx="2" ry="6" fill="#fff" transform="rotate(-10 2 -23)"/><ellipse cx="6.5" cy="-23" rx="2" ry="6" fill="#fff" transform="rotate(12 6.5 -23)"/><ellipse cx="6.5" cy="-23" rx="1" ry="4" fill="#ffb3c8" transform="rotate(12 6.5 -23)"/><circle cx="6" cy="-15" r="1" fill="#2a1a2a"/><circle cx="9" cy="-13" r=".9" fill="#ff8fb0"/><circle cx="-9" cy="-7" r="2.4" fill="#fff"/></g>
      <path d="M44 47h4l-2-3zM46 44v6" stroke="#fff" stroke-width="1.6" fill="#fff"/>
    </svg>`,
    load: () => import('./box-bunny/index'),
  },
  {
    id: 'waddle-road',
    title: 'Waddle Road',
    tagline: 'Help a duckling hop across busy roads, rivers and train tracks as far as it can. Grab bread crumbs to buy hats!',
    art: `<svg viewBox="0 0 120 80" aria-hidden="true">
      <rect width="120" height="80" fill="#7fcf55"/>
      <rect y="8" width="120" height="16" fill="#3fa9ff"/><rect x="10" y="11" width="34" height="10" rx="5" fill="#6a4220"/><rect x="12" y="12" width="30" height="6" rx="3" fill="#9a6a3a"/><rect x="70" y="11" width="28" height="10" rx="5" fill="#6a4220"/><rect x="72" y="12" width="24" height="6" rx="3" fill="#9a6a3a"/>
      <rect y="24" width="120" height="14" fill="#74c64c"/><g transform="translate(100 31)"><rect x="-1.5" y="0" width="3" height="5" fill="#7a4a22"/><circle cy="-2" r="6" fill="#2a7a34"/></g>
      <rect y="38" width="120" height="30" fill="#4a4a58"/><g fill="rgba(255,255,255,.5)"><rect x="4" y="52.5" width="10" height="1.5"/><rect x="24" y="52.5" width="10" height="1.5"/><rect x="44" y="52.5" width="10" height="1.5"/><rect x="64" y="52.5" width="10" height="1.5"/><rect x="84" y="52.5" width="10" height="1.5"/><rect x="104" y="52.5" width="10" height="1.5"/></g>
      <rect x="10" y="40" width="22" height="11" rx="3" fill="#ff5f5f"/><rect x="25" y="41.5" width="5" height="8" rx="1" fill="#bfe8ff"/>
      <rect x="74" y="55" width="38" height="11" rx="3" fill="#4fb4ff"/><rect x="76" y="56.5" width="5" height="8" rx="1" fill="#bfe8ff"/>
      <rect y="68" width="120" height="12" fill="#74c64c"/>
      <ellipse cx="88" cy="74" rx="3.5" ry="2.4" fill="#e8b060"/>
      <g transform="translate(54 31)"><ellipse cy="5" rx="6" ry="2" fill="rgba(0,0,0,.2)"/><ellipse cy="1" rx="6.5" ry="5" fill="#ffd93a"/><circle cy="-4" r="4.2" fill="#ffe14a"/><ellipse cy="-2.2" rx="2" ry="1.1" fill="#ff8a1a"/><circle cx="-1.6" cy="-4.7" r=".8" fill="#2a1a10"/><circle cx="1.6" cy="-4.7" r=".8" fill="#2a1a10"/><path d="M-2.6-7.2l0-2.4 1.3 1.2 1.3-1.8 1.3 1.8 1.3-1.2 0 2.4z" fill="#ffcf3a"/></g>
      <text x="60" y="78" font-size="9" font-weight="900" text-anchor="middle" fill="#ffd93a" stroke="#8a5a00" stroke-width="1" paint-order="stroke" font-family="sans-serif" letter-spacing="1">WADDLE ROAD</text>
    </svg>`,
    load: () => import('./waddle-road/index'),
  },
];
