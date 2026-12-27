// The search index of the RAG chatbot skill: a plural and its singular give the same terms, so a search
// for "policies" finds the page that says "policy", and a word that is no plural still finds itself.

import assert from 'node:assert/strict';
import test from 'node:test';
import { buildIndex, searchIndex, tokenize } from './siteIndex.mjs';

const shared = (left, right) => tokenize(left).some((term) => tokenize(right).includes(term));

// One page per word, titled and written with the singular or the plural, found by the other form.
function foundUrls(pages, query) {
  const index = buildIndex(pages.map(([url, text]) => ({ url, title: '', text })), '2026-01-01T00:00:00.000Z');
  return searchIndex(index, query).map((hit) => hit.url).sort();
}

test('an "-ies" plural gives the "-y" singular, and a plural of an "-ie" word keeps its "-ie"', () => {
  for (const [plural, singular] of [
    ['policies', 'policy'], ['categories', 'category'], ['batteries', 'battery'], ['deliveries', 'delivery'],
    ['queries', 'query'], ['stories', 'story'],
  ]) {
    assert.ok(tokenize(plural).includes(singular), `${plural} gives ${tokenize(plural)}`);
    assert.ok(shared(plural, singular), `${plural} and ${singular}`);
  }
  for (const [plural, singular] of [['movies', 'movie'], ['cookies', 'cookie'], ['calories', 'calorie']]) {
    assert.ok(shared(plural, singular), `${plural} and ${singular}`);
  }
  assert.deepEqual(tokenize('Policies'), ['policie', 'policy']);
  assert.deepEqual(tokenize('ties'), ['ties']);
  assert.deepEqual(tokenize('dies'), ['dies']);
});

test('an "-es" plural gives the singular ending in s, x, z, ch, sh or o', () => {
  for (const [plural, singular] of [
    ['classes', 'class'], ['buses', 'bus'], ['glasses', 'glass'], ['addresses', 'address'], ['boxes', 'box'],
    ['taxes', 'tax'], ['watches', 'watch'], ['batches', 'batch'], ['matches', 'match'], ['dishes', 'dish'],
    ['heroes', 'hero'], ['potatoes', 'potato'],
  ]) {
    assert.ok(shared(plural, singular), `${plural} and ${singular}`);
  }
});

test('a plural made by adding "s" to a word ending in "e" keeps that "e"', () => {
  for (const [plural, singular] of [
    ['caches', 'cache'], ['niches', 'niche'], ['cases', 'case'], ['houses', 'house'], ['sizes', 'size'],
    ['prizes', 'prize'], ['shoes', 'shoe'], ['prices', 'price'], ['guides', 'guide'], ['returns', 'return'],
  ]) {
    assert.ok(shared(plural, singular), `${plural} and ${singular}`);
  }
});

test('a word that is no plural keeps finding itself', () => {
  for (const word of ['status', 'class', 'bus', 'access', 'address', 'canvas', 'series', 'analysis', 'cache']) {
    const pages = [['/page', `The ${word} of the account.`]];
    assert.deepEqual(foundUrls(pages, word), ['/page'], word);
  }
  for (const word of ['class', 'access', 'address', 'business']) {
    assert.deepEqual(tokenize(word), [word]);
  }
});

test('a search finds the page written with the other form of the word', () => {
  const pages = [
    ['/policy', 'Our privacy policy explains how data is kept.'],
    ['/classes', 'Yoga classes run every morning.'],
    ['/bus', 'The bus leaves at noon.'],
    ['/cache', 'Clear the cache of the browser.'],
    ['/batch', 'Each batch is checked before shipping.'],
    ['/prices', 'The prices include tax.'],
  ];
  assert.deepEqual(foundUrls(pages, 'policies'), ['/policy']);
  assert.deepEqual(foundUrls(pages, 'class'), ['/classes']);
  assert.deepEqual(foundUrls(pages, 'buses'), ['/bus']);
  assert.deepEqual(foundUrls(pages, 'caches'), ['/cache']);
  assert.deepEqual(foundUrls(pages, 'batches'), ['/batch']);
  assert.deepEqual(foundUrls(pages, 'price'), ['/prices']);
});

test('a word of two or three letters and its plural find each other', () => {
  for (const [plural, singular] of [
    ['fees', 'fee'], ['pets', 'pet'], ['bags', 'bag'], ['jobs', 'job'], ['days', 'day'], ['ties', 'tie'],
    ['TVs', 'TV'], ['CVs', 'CV'], ['IDs', 'ID'],
  ]) {
    assert.deepEqual(foundUrls([['/page', `One ${singular} here.`]], plural), ['/page'], `${plural} finds ${singular}`);
    assert.deepEqual(foundUrls([['/page', `Many ${plural} here.`]], singular), ['/page'], `${singular} finds ${plural}`);
  }
  assert.deepEqual(foundUrls([['/page', 'One fee, or many fees.']], 'fees'), ['/page'], 'a passage comes once');
  assert.deepEqual(foundUrls([['/page', 'Mes lunettes, tes habits.']], 'mess'), [], 'a word ending in "ss" is no plural');
});

test('the passages of the other form of a short word come last, the best first', () => {
  const french = [
    ['/mai', 'En mai, la boutique ferme le 1er et le 8, les commandes partent le lendemain matin.'],
    ['/horaires', 'Ouvert le samedi, mais fermé le dimanche.'],
    ['/livraison', 'Offerte dès 50 euros, mais pas en Corse.'],
    ['/retours', 'Les soldes sont repris, mais pas remboursés.'],
    ['/cadeau', 'Valable un an, mais non remboursable.'],
    ['/tables', 'Nos tables sont solides mais légères.'],
  ].map(([url, text]) => ({ url, title: '', text }));
  const index = buildIndex(french, '2026-01-01T00:00:00.000Z');
  assert.equal(searchIndex(index, 'mai')[0].url, '/mai');
  assert.equal(searchIndex(index, 'mais samedi')[0].url, '/horaires', 'the best passage comes first');
  assert.equal(searchIndex(index, 'mai', 3).length, 3);
  const fees = buildIndex([
    { url: '/long', title: '', text: 'The desk is open every day of the week, and a fee may apply to some of the orders.' },
    { url: '/refund', title: '', text: 'Ask for a refund at the desk.' }, { url: '/fee', title: 'Fee', text: 'The fee.' },
  ], '2026-01-01T00:00:00.000Z');
  assert.deepEqual(searchIndex(fees, 'refund fees').map((hit) => hit.url), ['/refund', '/fee', '/long']);
  assert.ok(searchIndex(index, 'mais').every((hit) => hit.url !== '/mai'));
});
