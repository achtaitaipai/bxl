import { describe, expect, it } from 'vitest';

import { distance, loadSpelling } from '#/spelling';

const WORDS = ['chat', 'voiture', 'élégant', 'éléphant', 'drapeau', 'monster'];
const spell = loadSpelling({
  words: WORDS,
  keys: ['chat', 'voiture', 'elegant', 'elephant', 'drapeau', 'monster'],
});
const correct = (q: string, titleWords: string[] = []) =>
  spell(q, { exact: false, titleWords });

describe('distance', () => {
  it('counts a swap of two neighbours as one mistake', () => {
    expect(distance('hcat', 'chat', 2)).toBe(1);
  });

  it('gives up past the maximum', () => {
    expect(distance('voiture', 'chat', 2)).toBe(Infinity);
    expect(distance('abcdef', 'uvwxyz', 2)).toBe(Infinity);
  });
});

describe('spelling', () => {
  it('leaves a word of the dictionary alone, accents or not', () => {
    expect(correct('elephant')).toEqual({ used: 'elephant', known: true });
    expect(correct('Éléphant')).toEqual({ used: 'Éléphant', known: true });
  });

  it('puts back a missing letter', () => {
    expect(correct('drapeu')).toEqual({ used: 'drapeau', known: true });
    expect(correct('voitur')).toEqual({ used: 'voiture', known: true });
  });

  it('prefers the word that sounds the same', () => {
    expect(correct('elefant').used).toBe('éléphant');
  });

  it('corrects each word of a query on its own', () => {
    expect(correct('chat monstr').used).toBe('chat monster');
  });

  it('takes a title at its word, and corrects towards one', () => {
    expect(correct('drapey', ['drapey'])).toEqual({
      used: 'drapey',
      known: false,
    });
    expect(correct('pikachuu', ['pikachu']).used).toBe('pikachu');
  });

  it('leaves alone the beginning of a title, still being typed', () => {
    expect(correct('drape', ['drapes'])).toEqual({
      used: 'drape',
      known: false,
    });
  });

  it('knows a compound word by its parts', () => {
    expect(correct('drap-eau', ['drap', 'eau']).used).toBe('drap-eau');
    expect(correct('l’éléphant').used).toBe('l’éléphant');
  });

  it('leaves alone what is too short or too far from anything', () => {
    expect(correct('cha')).toEqual({ used: 'cha', known: false });
    expect(correct('xylophone')).toEqual({ used: 'xylophone', known: false });
  });

  it('corrects nothing when told to', () => {
    expect(spell('drapeu', { exact: true, titleWords: [] })).toEqual({
      used: 'drapeu',
      known: false,
    });
  });
});
