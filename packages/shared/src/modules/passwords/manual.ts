import type { Locale, ManualPage } from '../../types/index.js';
import { PASSWORDS_MODULE_ID, PASSWORD_WORDS } from './types.js';
import { passwordsSketch } from './sketch.js';

/** Words per row when laying the 35-word list into a table. */
const WORDS_PER_ROW = 5;

/** Locale-keyed prose. The word list (row values) is locale-invariant. */
const TEXT = {
  en: {
    title: 'Passwords',
    sketch: 'Sketch of the Passwords module',
    intro: 'Five letters in a display, each with an arrow button above and below it, and a SUBMIT button.',
    points: [
      'The arrows step each letter through its own short list of letters.',
      'Set the five letters to spell one of the words below, then press SUBMIT.',
      'A wrong word is a strike. The letters stay where they are.',
    ],
    header: 'Valid words',
  },
  zh: {
    title: '密码 (Passwords)',
    sketch: '密码模块示意图',
    intro: '显示屏上有五个字母，每个字母的上方和下方各有一个箭头按钮，另有一个 SUBMIT 按钮。',
    points: [
      '箭头让对应的字母在它自己的一小组字母中循环。',
      '把五个字母拼成下面的某个单词，然后按下 SUBMIT。',
      '拼错会记一次失误(strike)，各字母保持不变。',
    ],
    header: '有效单词',
  },
  ru: {
    title: 'Пароли (Passwords)',
    sketch: 'Эскиз модуля «Пароли»',
    intro: 'Пять букв на экране, над и под каждой — кнопка-стрелка, и кнопка SUBMIT.',
    points: [
      'Стрелки перебирают каждую букву по её собственному короткому списку букв.',
      'Составьте из пяти букв одно из слов ниже и нажмите SUBMIT.',
      'Неверное слово — ошибка (strike). Буквы остаются как были.',
    ],
    header: 'Допустимые слова',
  },
} as const;

/**
 * Structured manual content — NEVER raw HTML or untyped JSX (project rule). The
 * word table renders from the exact PASSWORD_WORDS constant the solver checks
 * against, so the manual the Expert reads and the logic that judges SUBMIT
 * cannot diverge.
 */
export function getPasswordsManualPages(locale: Locale = 'en'): ManualPage[] {
  const t = TEXT[locale];
  // 35 words / 5 per row → 7 full rows, each a word per cell. Flattening the
  // rows reproduces PASSWORD_WORDS exactly (asserted in the suite).
  const rows: string[][] = [];
  for (let i = 0; i < PASSWORD_WORDS.length; i += WORDS_PER_ROW) {
    rows.push([...PASSWORD_WORDS.slice(i, i + WORDS_PER_ROW)]);
  }

  return [
    {
      chapterId: PASSWORDS_MODULE_ID,
      chapterTitle: t.title,
      sketch: passwordsSketch(t.sketch),
      sections: [
        {
          content: t.intro,
          bullets: [...t.points],
          table: {
            headers: [t.header, '', '', '', ''],
            rows,
          },
        },
      ],
    },
  ];
}
