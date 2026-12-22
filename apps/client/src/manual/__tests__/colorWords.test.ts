import { describe, it, expect } from 'vitest';
import { splitColorWords, MANUAL_COLOR_INKS } from '../colorWords.js';

describe('splitColorWords', () => {
  it('returns a single untagged run for text without color words', () => {
    expect(splitColorWords('Cut exactly one wire.')).toEqual([{ text: 'Cut exactly one wire.' }]);
  });

  it('returns a single empty run for empty text', () => {
    expect(splitColorWords('')).toEqual([{ text: '' }]);
  });

  it('tags whole color words case-insensitively, preserving original casing', () => {
    expect(splitColorWords('No Red wires')).toEqual([
      { text: 'No ' },
      { text: 'Red', colorWord: 'red' },
      { text: ' wires' },
    ]);
  });

  it('handles adjacent and trailing color words', () => {
    expect(splitColorWords('red, white, blue')).toEqual([
      { text: 'red', colorWord: 'red' },
      { text: ', ' },
      { text: 'white', colorWord: 'white' },
      { text: ', ' },
      { text: 'blue', colorWord: 'blue' },
    ]);
  });

  it('does not match color words embedded in larger words', () => {
    expect(splitColorWords('redo the rewhitening')).toEqual([{ text: 'redo the rewhitening' }]);
  });

  it('tags Russian colour adjectives in every gender, number and case', () => {
    const tagged = (text: string) => splitColorWords(text).filter((r) => r.colorWord).map((r) => [r.text, r.colorWord]);
    expect(tagged('Красная полоса, синяя полоса')).toEqual([
      ['Красная', 'red'],
      ['синяя', 'blue'],
    ]);
    expect(tagged('белым огоньком к красному треугольнику')).toEqual([
      ['белым', 'white'],
      ['красному', 'red'],
    ]);
    expect(tagged('Жёлтые батарейки в чёрных держателях, желтый и черный')).toEqual([
      ['Жёлтые', 'yellow'],
      ['чёрных', 'black'],
      ['желтый', 'yellow'],
      ['черный', 'black'],
    ]);
    expect(tagged('синего, синим, синие, белое и красное')).toEqual([
      ['синего', 'blue'],
      ['синим', 'blue'],
      ['синие', 'blue'],
      ['белое', 'white'],
      ['красное', 'red'],
    ]);
  });

  it('does not tag Russian words that merely share a colour stem', () => {
    expect(splitColorWords('белок, черновик, синхронно, красноречие, Белгород')).toEqual([
      { text: 'белок, черновик, синхронно, красноречие, Белгород' },
    ]);
  });

  it('tags English and Russian side by side, keeping whole-word edges next to Cyrillic', () => {
    expect(splitColorWords('Красный (Red)')).toEqual([
      { text: 'Красный', colorWord: 'red' },
      { text: ' (' },
      { text: 'Red', colorWord: 'red' },
      { text: ')' },
    ]);
    expect(splitColorWords('redкрасный')).toEqual([{ text: 'redкрасный' }]);
  });

  it('every taggable word has an ink defined', () => {
    for (const word of ['red', 'blue', 'white', 'yellow', 'black']) {
      expect(MANUAL_COLOR_INKS[word]).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });
});
