import type { ManualPage, ManualSketch, ManualSketchShape, ManualSketchText } from '../types/index.js';
import { MAX_MODULE_COUNT, MIN_MODULE_COUNT, STRIKE_LIMIT } from '../generation/limits.js';
import { TIER_DEFAULTS } from '../modules/registry.js';
import { formatTimerDisplay } from '../timer/display.js';
import { wiresSketch } from '../modules/wires/sketch.js';
import { buttonSketch } from '../modules/the-button/sketch.js';
import { simonSaysSketch } from '../modules/simon-says/sketch.js';
import { passwordsSketch } from '../modules/passwords/sketch.js';
import { serialFigure } from './casingSketch.js';
import { skCircle, skLine, skRect, skWireAcross } from './sketch.js';

/**
 * The new-player introduction ("How to Play"): what a bomb is in THIS game,
 * modules, strikes, the countdown, the roles, how to find a chapter and where
 * the casing details are. Read from Landing / Lobby before a first round;
 * NOT a manual chapter (never in CHAPTER_IDS or the Experts' chapter list).
 *
 * Structured manual data like every chapter (rendered by the client's generic
 * PageRenderer), never markup. Every number a rule depends on — the strike
 * limit, the module range, the Easy timer — is read from the constants the
 * game itself uses, so the page cannot promise something the bomb won't do.
 *
 * Languages are keyed by a LOCAL union rather than the shared `Locale` type,
 * so this page does not depend on which manual languages exist at the time:
 * any unknown locale falls back to English.
 */
export const INTRO_CHAPTER_ID = 'intro';

export const INTRO_LOCALES = ['en', 'zh', 'ru'] as const;
export type IntroLocale = (typeof INTRO_LOCALES)[number];

export const isIntroLocale = (locale: string): locale is IntroLocale =>
  (INTRO_LOCALES as readonly string[]).includes(locale);

/** Facts the page states, derived from the game's own constants. Exported for tests. */
export const INTRO_FACTS = {
  strikeLimit: STRIKE_LIMIT,
  strikeLights: STRIKE_LIMIT - 1,
  minModules: MIN_MODULE_COUNT,
  maxModules: MAX_MODULE_COUNT,
  easyTimer: formatTimerDisplay(TIER_DEFAULTS.easy.timerMs),
} as const;

type Facts = typeof INTRO_FACTS;

interface IntroText {
  title: string;
  welcome: string;
  bombHeading: string;
  bombBody: string;
  bombFigure: string;
  legend: (f: Facts) => [string, string, string, string];
  modulesHeading: string;
  modulesBody: string;
  lights: [string, string, string];
  lightsFigure: string;
  /** Short words printed under the three status-light drawings. */
  lightCaptions: [string, string, string];
  strikesHeading: string;
  strikes: (f: Facts) => string[];
  rolesHeading: string;
  rolesBody: string;
  rolesHeaders: [string, string, string];
  roles: [string, string, string][];
  teams: string[];
  findHeading: string;
  findBody: string;
  findFigure: string;
  gatherHeading: string;
  gatherBody: string;
  gather: string[];
  gatherTail: string;
  serialFigure: string;
}

const TEXT: Record<IntroLocale, IntroText> = {
  en: {
    title: 'How to Play',
    welcome:
      'A bomb is ticking and only one of you can see it. Everyone else holds this ' +
      'manual and never sees the bomb. Neither side can defuse it alone: describe, ' +
      'ask, listen and answer — keep talking until every module is disarmed.',
    bombHeading: 'The bomb',
    bombBody:
      'The bomb is a carry case with bays on its front and its back. One bay ' +
      'holds the countdown timer; the others hold modules.',
    bombFigure:
      'The front of the bomb with four numbered parts: 1 the timer, 2 the strike lights under it, 3 a module, 4 a module status light',
    legend: (f) => [
      `1 · Timer — counts down to 0:00. The Facilitator sets how long a round lasts (${f.easyTimer} on Easy).`,
      `2 · Strike lights — ${f.strikeLights} small lights under the timer, one for each mistake.`,
      `3 · Module — a puzzle to disarm. A bomb has ${f.minModules} to ${f.maxModules} of them.`,
      '4 · Status light — in the top-right corner of every module.',
    ],
    modulesHeading: 'Modules',
    modulesBody:
      'Each module is a separate puzzle with its own chapter in this manual. ' +
      'Disarm them in any order. Some sit on the back, so the Defuser has to ' +
      'turn the bomb round; the same kind of module can appear more than once. ' +
      'The status light shows where each module stands:',
    lights: [
      'Dark — still armed.',
      'Green — disarmed. Nothing more to do here.',
      'Red flash — a mistake. The module stays armed: try again.',
    ],
    lightsFigure: 'Three module status lights: dark while armed, green when disarmed, flashing red after a mistake',
    lightCaptions: ['ARMED', 'DONE', 'STRIKE'],
    strikesHeading: 'Strikes and the countdown',
    strikes: (f) => [
      'Every mistake is a strike, and strikes count for the whole bomb, not one module.',
      'After a strike the countdown runs faster. The Facilitator sets by how much, or turns it off.',
      `Strike ${f.strikeLimit} sets the bomb off. So does the countdown reaching 0:00.`,
      'Disarm every module before either happens and the bomb is defused.',
    ],
    rolesHeading: 'Who does what',
    rolesBody: 'The Defuser and the Experts never see each other’s screen. Talking is the game.',
    rolesHeaders: ['Role', 'Sees', 'Job'],
    roles: [
      ['Defuser', 'The bomb — never the manual', 'Describes what is on the bomb and does what the Experts say.'],
      ['Expert', 'The manual — never the bomb', 'Finds the module’s chapter and talks the Defuser through it.'],
      ['Spectator', 'Both, hands off', 'Watches the round; can send tips if the Facilitator allows them.'],
      ['Facilitator', 'Everything', 'Hosts the game: sets up and starts each round, and can stop one early.'],
    ],
    teams: [
      'Two teams take turns at the bomb, and the Defuser seat passes around each team from round to round.',
      'A defused bomb scores the time it took; a failed round scores the full timer. Lowest total wins.',
    ],
    findHeading: 'Finding the right chapter',
    findBody:
      'Experts: the chapter list shows a small drawing of every module. Ask the ' +
      'Defuser what they see — “coloured wires”, “one big button”, “four ' +
      'coloured pads” — match it to a drawing and open that chapter.',
    findFigure: 'Four module drawings as they appear in the chapter list: Wires, The Button, Simon Says, Passwords',
    gatherHeading: 'Gathering information',
    gatherBody: 'Some rules ask about the case itself. Only the Defuser can see it, by turning the bomb:',
    gather: [
      'Serial number — the sticker on the right end. Its last character is always a digit.',
      'Batteries — on the left end. Count the cells, not the holders.',
      'Indicators — three-letter labels on top, each with a light that is lit or not.',
      'Ports — sockets on the right end, under the serial number.',
    ],
    gatherTail: 'The last chapter, “Appendix: Bomb Casing”, shows how to read each one.',
    serialFigure: 'A serial number sticker reading KT4NE5; the last character, 5, is marked',
  },
  zh: {
    title: '游戏说明',
    welcome:
      '一颗炸弹正在倒计时，只有你们中的一个人能看到它。其他人手里拿着这本手册，' +
      '却看不到炸弹。任何一方都无法单独拆除它：描述、提问、倾听、回答——' +
      '一直说下去，直到每个模块都被拆除。',
    bombHeading: '炸弹',
    bombBody: '炸弹是一个手提箱，正面和背面都有模块槽。一个槽里是倒计时器，其余的槽里是模块。',
    bombFigure: '炸弹正面，标出四个部分：1 倒计时器，2 其下方的失误灯，3 一个模块，4 模块状态灯',
    legend: (f) => [
      `1 · 倒计时器——倒数到 0:00。每局时长由主持人设定（简单难度为 ${f.easyTimer}）。`,
      `2 · 失误灯——计时器下方的 ${f.strikeLights} 盏小灯，每次失误亮一盏。`,
      `3 · 模块——一个需要拆除的谜题。每颗炸弹有 ${f.minModules} 到 ${f.maxModules} 个模块。`,
      '4 · 状态灯——在每个模块的右上角。',
    ],
    modulesHeading: '模块',
    modulesBody:
      '每个模块都是一个独立的谜题，在本手册中有自己的章节。拆除顺序不限。' +
      '有些模块在背面，拆弹手需要把炸弹转过来；同一种模块可能出现不止一次。' +
      '状态灯显示每个模块的情况：',
    lights: ['暗——仍未拆除。', '绿色——已拆除，不用再管它。', '红灯闪烁——出错了。模块仍未拆除：再试一次。'],
    lightsFigure: '三盏模块状态灯：未拆除时是暗的，拆除后为绿色，出错后闪红光',
    lightCaptions: ['未拆除', '已拆除', '失误'],
    strikesHeading: '失误与倒计时',
    strikes: (f) => [
      '每次出错记一次失误(strike)，失误按整颗炸弹累计，而不是按单个模块。',
      '每次失误后倒计时会变快。快多少由主持人设定，也可以关闭。',
      `第 ${f.strikeLimit} 次失误时炸弹爆炸。倒计时走到 0:00 时也会爆炸。`,
      '在这两件事发生之前拆除所有模块，炸弹就拆除成功。',
    ],
    rolesHeading: '谁做什么',
    rolesBody: '拆弹手和专家永远看不到对方的屏幕。交谈就是这个游戏的全部。',
    rolesHeaders: ['角色', '能看到', '任务'],
    roles: [
      ['拆弹手', '炸弹——看不到手册', '描述炸弹上的东西，并按专家说的去做。'],
      ['专家', '手册——看不到炸弹', '找到模块对应的章节，一步步指导拆弹手。'],
      ['观众', '两者都能看到，但不能操作', '观看本局；如果主持人允许，可以给队伍发送提示。'],
      ['主持人', '全部', '主持游戏：设置并开始每一局，也可以提前结束一局。'],
    ],
    teams: [
      '两支队伍轮流拆弹，每一局由队内不同的人轮流担任拆弹手。',
      '拆除成功记实际用时；失败的一局记满计时器的时间。总用时最短的队伍获胜。',
    ],
    findHeading: '找到正确的章节',
    findBody:
      '专家：章节列表中每个模块旁都有一幅小图。请拆弹手描述看到的东西——' +
      '“几根彩色导线”“一个大按钮”“四块彩色按键”——对照小图，打开那一章。',
    findFigure: '章节列表中的四幅模块小图：导线、按钮、西蒙说、密码',
    gatherHeading: '收集信息',
    gatherBody: '有些规则会问到炸弹外壳本身。只有拆弹手能看到它，需要转动炸弹：',
    gather: [
      '序列号——右端的贴纸。最后一个字符一定是数字。',
      '电池——在左端。数电池，不要数电池座。',
      '指示灯——顶面的三字母标签，每个都有一盏灯，亮或不亮。',
      '端口——右端、序列号下方的插口。',
    ],
    gatherTail: '手册最后一章「附录：炸弹外壳」说明了每一项怎么读。',
    serialFigure: '序列号贴纸 KT4NE5，最后一个字符 5 被标出',
  },
  ru: {
    title: 'Как играть',
    welcome:
      'Бомба тикает, и видит её только один из вас. У остальных — это руководство, ' +
      'а бомбы они не видят. Ни одна сторона не справится в одиночку: описывайте, ' +
      'спрашивайте, слушайте и отвечайте — говорите, пока не обезвредите все модули.',
    bombHeading: 'Бомба',
    bombBody:
      'Бомба — это чемоданчик с отсеками на лицевой и задней стороне. В одном ' +
      'отсеке таймер обратного отсчёта, в остальных — модули.',
    bombFigure:
      'Лицевая сторона бомбы с четырьмя пронумерованными частями: 1 таймер, 2 лампы ошибок под ним, 3 модуль, 4 лампа состояния модуля',
    legend: (f) => [
      `1 · Таймер — отсчитывает время до 0:00. Длину раунда задаёт ведущий (на лёгком уровне — ${f.easyTimer}).`,
      `2 · Лампы ошибок — ${f.strikeLights} маленькие лампы под таймером, по одной на каждую ошибку.`,
      `3 · Модуль — головоломка, которую нужно обезвредить. На бомбе от ${f.minModules} до ${f.maxModules} модулей.`,
      '4 · Лампа состояния — в правом верхнем углу каждого модуля.',
    ],
    modulesHeading: 'Модули',
    modulesBody:
      'Каждый модуль — отдельная головоломка со своей главой в этом руководстве. ' +
      'Обезвреживать их можно в любом порядке. Некоторые находятся сзади, и сапёру ' +
      'нужно повернуть бомбу; модуль одного вида может встретиться не один раз. ' +
      'Лампа состояния показывает, как обстоят дела с модулем:',
    lights: [
      'Тёмная — модуль ещё взведён.',
      'Зелёная — модуль обезврежен, больше его не трогайте.',
      'Красная вспышка — ошибка. Модуль остаётся взведённым: попробуйте снова.',
    ],
    lightsFigure:
      'Три лампы состояния модуля: тёмная, пока модуль взведён, зелёная после обезвреживания, красная вспышка после ошибки',
    lightCaptions: ['ВЗВЕДЁН', 'ГОТОВО', 'ОШИБКА'],
    strikesHeading: 'Ошибки и обратный отсчёт',
    strikes: (f) => [
      'Каждый промах — это ошибка (strike), и ошибки считаются для всей бомбы, а не для одного модуля.',
      'После ошибки отсчёт идёт быстрее. Насколько — задаёт ведущий; ускорение можно и отключить.',
      `${f.strikeLimit}-я ошибка взрывает бомбу. Бомба взрывается и тогда, когда таймер доходит до 0:00.`,
      'Обезвредьте все модули раньше — и бомба обезврежена.',
    ],
    rolesHeading: 'Кто что делает',
    rolesBody: 'Сапёр и эксперты никогда не видят экран друг друга. Весь смысл игры — в разговоре.',
    rolesHeaders: ['Роль', 'Видит', 'Задача'],
    roles: [
      ['Сапёр', 'Бомбу — но не руководство', 'Описывает, что на бомбе, и делает то, что говорят эксперты.'],
      ['Эксперт', 'Руководство — но не бомбу', 'Находит главу модуля и шаг за шагом ведёт сапёра.'],
      ['Зритель', 'И то и другое, без управления', 'Следит за раундом; может присылать подсказки, если ведущий их разрешил.'],
      ['Ведущий', 'Всё', 'Ведёт игру: настраивает и запускает раунды, может досрочно остановить раунд.'],
    ],
    teams: [
      'Две команды по очереди работают с бомбой, а место сапёра от раунда к раунду переходит по кругу внутри команды.',
      'Обезвреженная бомба приносит затраченное время, проваленный раунд — полное время таймера. Побеждает наименьшая сумма.',
    ],
    findHeading: 'Как найти нужную главу',
    findBody:
      'Эксперты: в списке глав рядом с каждым модулем есть маленький рисунок. ' +
      'Спросите сапёра, что он видит («цветные провода», «одна большая кнопка», ' +
      '«четыре цветные клавиши»), найдите похожий рисунок и откройте эту главу.',
    findFigure: 'Четыре рисунка модулей из списка глав: провода, кнопка, «Саймон говорит», пароли',
    gatherHeading: 'Сбор информации',
    gatherBody: 'Некоторые правила спрашивают о самом корпусе. Видит его только сапёр — поворачивая бомбу:',
    gather: [
      'Серийный номер — наклейка на правом торце. Последний символ всегда цифра.',
      'Батарейки — на левом торце. Считайте батарейки, а не держатели.',
      'Индикаторы — надписи из трёх букв сверху, у каждой лампочка: горит или нет.',
      'Порты — разъёмы на правом торце, под серийным номером.',
    ],
    gatherTail: 'Как читать каждую деталь, объясняет последняя глава — «Приложение: корпус бомбы».',
    serialFigure: 'Наклейка с серийным номером KT4NE5; последний символ, 5, выделен',
  },
};

// ── Drawings ────────────────────────────────────────────────────────────────

/** Numbered callout marker: an ink disc with its number, and a thin leader to the part. */
function callout(
  n: number,
  at: readonly [number, number],
  to: readonly [number, number],
): { shapes: ManualSketchShape[]; text: ManualSketchText } {
  return {
    shapes: [
      { d: skLine(at, to), stroke: 'ink', width: 0.9 },
      { d: skCircle(to[0], to[1], 1.3), fill: 'ink' },
      { d: skCircle(at[0], at[1], 5.2), fill: 'ink' },
    ],
    text: { text: String(n), x: at[0], y: at[1] + 2.5, size: 7.2, ink: 'paper', anchor: 'middle' },
  };
}

/**
 * The front of the bomb with its parts numbered (the legend beside it names
 * them): the timer, the strike lights under its digits, a module, and that
 * module's status light. Drawn for the introduction — it needs the strike
 * lights, which the casing appendix's sketch leaves out.
 */
export function annotatedBombFigure(label: string, strikeLights: number): ManualSketch {
  const shapes: ManualSketchShape[] = [
    // Carry handle.
    { d: 'M51,26V12H89V26', stroke: 'ink', width: 3.5 },
    { d: skRect(57, 7.5, 26, 7.5, 2.5), fill: 'ink' },
    // Case and corner guards.
    { d: skRect(22, 24, 96, 68, 5), fill: 'yellow', stroke: 'ink', width: 2.6 },
    { d: skRect(20, 22, 10, 10, 2) + skRect(110, 22, 10, 10, 2) + skRect(20, 84, 10, 10, 2) + skRect(110, 84, 10, 10, 2), fill: 'ink' },
  ];
  const texts: ManualSketchText[] = [];
  const bay = (col: number, row: number) => ({ x: 31.5 + col * 26.5, y: 33.5 + row * 26.5 });
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const { x, y } = bay(col, row);
      const timer = row === 0 && col === 0;
      shapes.push({ d: skRect(x, y, 24, 24, 1.5), fill: timer ? 'ink' : 'white', stroke: 'ink', width: 1.2 });
      if (!timer) {
        // Status light: the one bay drawn disarmed shows green.
        const solved = row === 0 && col === 1;
        shapes.push({ d: skCircle(x + 20, y + 4, 1.7), fill: solved ? 'green' : 'black', stroke: 'ink', width: 0.8 });
      }
    }
  }
  // Timer digits and the strike lights under them (one lit).
  const timer = bay(0, 0);
  texts.push({ text: '4:59', x: timer.x + 12, y: timer.y + 12.5, size: 8, ink: 'red', anchor: 'middle' });
  const lightsWidth = (strikeLights - 1) * 7;
  for (let i = 0; i < strikeLights; i++) {
    const cx = timer.x + 12 - lightsWidth / 2 + i * 7;
    const cy = timer.y + 18.5;
    shapes.push({ d: skRect(cx - 2.6, cy - 2.6, 5.2, 5.2, 0.6), fill: 'black' });
    shapes.push({
      d: skLine([cx - 1.6, cy - 1.6], [cx + 1.6, cy + 1.6]) + skLine([cx + 1.6, cy - 1.6], [cx - 1.6, cy + 1.6]),
      stroke: i === 0 ? 'red' : 'shade',
      width: 0.9,
    });
  }
  // A little content in some bays so they read as modules: wires, a button, keys.
  const wires = bay(1, 0);
  (['red', 'blue', 'yellow'] as const).forEach((color, i) => {
    shapes.push({ d: skWireAcross(wires.x + 4, wires.x + 17, wires.y + 9 + i * 5, 1.2), stroke: color, width: 1.6 });
  });
  const button = bay(2, 1);
  shapes.push({ d: skCircle(button.x + 10.5, button.y + 13.5, 7), fill: 'blue', stroke: 'ink', width: 1 });
  const keys = bay(0, 1);
  for (let i = 0; i < 4; i++) {
    shapes.push({ d: skRect(keys.x + 4 + (i % 2) * 8, keys.y + 7 + Math.floor(i / 2) * 8, 6.5, 6.5, 0.8), fill: 'white', stroke: 'ink', width: 0.8 });
  }
  // Callouts: timer and strike lights on the left, module and status light on the right.
  const light = { x: button.x + 20, y: button.y + 4 };
  const marks = [
    callout(1, [8, 40], [timer.x + 4, timer.y + 9]),
    callout(2, [8, 62], [timer.x + 12 - lightsWidth / 2, timer.y + 18.5]),
    callout(3, [132, 84], [button.x + 15, button.y + 18]),
    callout(4, [132, 58], [light.x, light.y]),
  ];
  for (const mark of marks) {
    shapes.push(...mark.shapes);
    texts.push(mark.text);
  }
  return { label, width: 140, height: 100, shapes, texts };
}

/** Three status lights on module corners: armed (dark), disarmed (green), struck (red flash). */
export function statusLightsFigure(label: string, captions: readonly [string, string, string]): ManualSketch {
  const shapes: ManualSketchShape[] = [];
  const texts: ManualSketchText[] = [];
  const looks = [
    { fill: 'black', stroke: 'ink' },
    { fill: 'green', stroke: 'ink' },
    { fill: 'red', stroke: 'ink' },
  ] as const;
  looks.forEach((look, i) => {
    const x = 6 + i * 52;
    // The corner of a module plate, with its light.
    shapes.push({ d: `M${x},56V16a6,6 0 0 1 6,-6H${x + 44}V56`, fill: 'paper', stroke: 'ink', width: 2 });
    shapes.push({ d: skCircle(x + 30, 26, 7.5), fill: look.fill, stroke: look.stroke, width: 1.4 });
    if (i === 2) {
      // Flash rays.
      shapes.push({
        d:
          skLine([x + 30, 13], [x + 30, 15]) +
          skLine([x + 30, 37], [x + 30, 39]) +
          skLine([x + 17, 26], [x + 19, 26]) +
          skLine([x + 41, 26], [x + 43, 26]) +
          skLine([x + 21, 17], [x + 22.5, 18.5]) +
          skLine([x + 39, 17], [x + 37.5, 18.5]) +
          skLine([x + 21, 35], [x + 22.5, 33.5]) +
          skLine([x + 39, 35], [x + 37.5, 33.5]),
        stroke: 'red',
        width: 1.6,
      });
    }
    texts.push({ text: captions[i]!, x: x + 22, y: 70, size: 8.5, anchor: 'middle' });
  });
  return { label, width: 162, height: 76, shapes, texts };
}

const NUMBER = /^[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/;

/** Arc parameters, read by position: the two flags are single digits that may touch the next number. */
function arcParams(params: string): number[] {
  const out: number[] = [];
  let i = 0;
  while (i < params.length) {
    while (i < params.length && /[\s,]/.test(params[i]!)) i++;
    if (i >= params.length) break;
    const slot = out.length % 7;
    if (slot === 3 || slot === 4) {
      out.push(Number(params[i]));
      i++;
      continue;
    }
    const match = NUMBER.exec(params.slice(i));
    if (match === null) break;
    out.push(Number(match[0]));
    i += match[0].length;
  }
  return out;
}

/**
 * Moves an SVG path by (dx, dy): absolute commands have their coordinates
 * shifted, relative ones are left as they are. Enough for the sketch helpers'
 * output (M/L/H/V/C/S/Q/T/A, absolute or relative) — used to set existing
 * module drawings side by side in one figure without redrawing them.
 */
export function translatePath(d: string, dx: number, dy: number): string {
  const commands = d.match(/[MLHVCSQTAZmlhvcsqtaz][^MLHVCSQTAZmlhvcsqtaz]*/g) ?? [];
  const r = (v: number): string => String(Math.round(v * 100) / 100);
  return commands
    .map((chunk, index) => {
      let letter = chunk[0]!;
      const params = chunk.slice(1);
      // A path's opening "m" is absolute by definition.
      if (letter === 'm' && index === 0) letter = 'M';
      if (letter !== letter.toUpperCase() || letter === 'Z') return letter + params;
      if (letter === 'A') {
        // rx ry rotation large-arc sweep x y — only x and y move.
        const v = arcParams(params);
        const out: string[] = [];
        for (let i = 0; i + 6 < v.length; i += 7) {
          out.push(`${v[i]},${v[i + 1]} ${v[i + 2]} ${v[i + 3]} ${v[i + 4]} ${r(v[i + 5]! + dx)},${r(v[i + 6]! + dy)}`);
        }
        return `A${out.join(' ')}`;
      }
      const nums = (params.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? []).map(Number);
      const moved = nums.map((v, i) => {
        if (letter === 'H') return v + dx;
        if (letter === 'V') return v + dy;
        return i % 2 === 0 ? v + dx : v + dy;
      });
      // Pair up x,y for readability; H/V are single values.
      const parts: string[] = [];
      if (letter === 'H' || letter === 'V') parts.push(...moved.map(r));
      else for (let i = 0; i < moved.length; i += 2) parts.push(`${r(moved[i]!)},${r(moved[i + 1]!)}`);
      return letter + parts.join(' ');
    })
    .join('');
}

/** Sets several square (100 × 100) drawings side by side in one figure. */
export function sketchStrip(label: string, sketches: readonly ManualSketch[], gap = 10): ManualSketch {
  const shapes: ManualSketchShape[] = [];
  const texts: ManualSketchText[] = [];
  sketches.forEach((sketch, i) => {
    const dx = i * (100 + gap);
    for (const shape of sketch.shapes) shapes.push({ ...shape, d: translatePath(shape.d, dx, 0) });
    for (const text of sketch.texts ?? []) texts.push({ ...text, x: text.x + dx });
  });
  return { label, width: sketches.length * 100 + (sketches.length - 1) * gap, height: 100, shapes, texts };
}

// ── The page ────────────────────────────────────────────────────────────────

/** The introduction as one manual page, in `locale` (unknown locales fall back to English). */
export function getIntroPage(locale: string = 'en'): ManualPage {
  const t = TEXT[isIntroLocale(locale) ? locale : 'en'];
  const f = INTRO_FACTS;
  return {
    chapterId: INTRO_CHAPTER_ID,
    chapterTitle: t.title,
    sections: [
      { content: t.welcome },
      {
        heading: t.bombHeading,
        content: t.bombBody,
        columns: [
          { content: '', figure: annotatedBombFigure(t.bombFigure, f.strikeLights) },
          { content: '', bullets: t.legend(f) },
        ],
        columnWeights: [2, 3],
      },
      {
        heading: t.modulesHeading,
        content: t.modulesBody,
        bullets: t.lights,
        figure: statusLightsFigure(t.lightsFigure, t.lightCaptions),
        figurePlacement: 'beside',
      },
      { heading: t.strikesHeading, content: '', bullets: t.strikes(f) },
      {
        heading: t.rolesHeading,
        content: t.rolesBody,
        table: {
          headers: [...t.rolesHeaders],
          rows: t.roles.map((row) => [...row]),
          rightAlignLastColumn: false,
          emphasizeColorWords: false,
        },
      },
      { content: '', bullets: t.teams },
      {
        heading: t.findHeading,
        content: t.findBody,
        figure: sketchStrip(t.findFigure, [
          wiresSketch(''),
          buttonSketch(''),
          simonSaysSketch(''),
          passwordsSketch(''),
        ]),
        figurePlacement: 'beside',
      },
      {
        heading: t.gatherHeading,
        content: t.gatherBody,
        bullets: [...t.gather, t.gatherTail],
        figure: serialFigure(t.serialFigure, 'KT4NE5'),
        figurePlacement: 'beside',
      },
    ],
  };
}
