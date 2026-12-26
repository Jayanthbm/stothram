import {
  transliterateKannada,
  normalizeText,
  buildSearchIndex,
  searchIndex,
} from '../src/utils/readerSearch';

const content = [
  {
    type: 'paragraph',
    text: [
      'ಚऺರಣಂ ಪ॒ವಿತ್ರಂ॒ ವಿತ಺ತಂ ಪು॒ರಾಣಂ',
      'ಯೇನ಺ಪೂ॒ತಸ್ತ಺ರತಿ ದು॒ಷ್ಕೃತಾನಿ',
    ],
  },
  { type: 'subheading', title: 'ಮಹಾ ನಾರಾಯಣೋಪನಿಷತ್' },
  { type: 'paragraph', text: ['ವೇದಾದಿ ಶಾತ್ರುಮೋರೆ'] },
];

test('transliterates Kannada and ignores Vedic marks', () => {
  expect(transliterateKannada('ಚऺರಣಂ ಪ॒ವಿತ್ರಂ॒')).toBe(
    'charanam pavitram',
  );
  expect(transliterateKannada('ವೇದಾದಿ')).toBe('vedadi');
  expect(transliterateKannada('ಮಹಾ ನಾರಾಯಣೋಪನಿಷತ್')).toBe(
    'maha narayanopanishat',
  );
});

test('normalizes common English spellings the same way', () => {
  expect(normalizeText('pavithram')).toBe(normalizeText('pavitram'));
  expect(normalizeText('charanam')).toBe(normalizeText('caranam'));
  expect(normalizeText('shiva')).toBe(normalizeText('siva'));
  expect(normalizeText('phalam')).toBe(normalizeText('falam'));
});

test('finds Kannada lines from English queries', () => {
  const index = buildSearchIndex(content);
  const blocks = matches => matches.map(m => [m.blockIndex, m.lineIndex]);

  expect(blocks(searchIndex(index, 'charanam'))).toEqual([[0, 0]]);
  expect(blocks(searchIndex(index, 'pavithram'))).toEqual([[0, 0]]);
  expect(blocks(searchIndex(index, 'pavitram'))).toEqual([[0, 0]]);
  expect(blocks(searchIndex(index, 'dushkrutani'))).toEqual([[0, 1]]);
  expect(blocks(searchIndex(index, 'vedadi'))).toEqual([[2, 0]]);
  expect(blocks(searchIndex(index, 'mahaa narayana upanishat'))).toEqual([
    [1, 0],
  ]);
});

test('allows small typos and rejects unrelated queries', () => {
  const index = buildSearchIndex(content);
  expect(searchIndex(index, 'chranam')).toHaveLength(1);
  expect(searchIndex(index, 'pavthram')).toHaveLength(1);
  expect(searchIndex(index, 'zzzz')).toEqual([]);
  expect(searchIndex(index, '')).toEqual([]);
});
