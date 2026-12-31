import { beforeEach, describe, expect, it } from 'vitest';
import { mergeList } from '../../src/lib/shopping.ts';
import { addItem, addToDay, getState, parseState, shopWeek, toggleOnList, toggleTick, update } from '../../src/lib/store.ts';
import type { Recipe } from '../../src/lib/types.ts';

const dish = (id: string, ...ing: [string, string][]): Recipe => ({ id, name: `Dish ${id}`, category: '', country: '', image: '', ingredients: ing.map(([name, measure]) => ({ name, measure })) });
const a = dish('1', ['Onion', '1'], ['Salt', '1 tsp'], ['Lamb', '500g']), b = dish('2', ['Onions', '2'], ['Rice', '200g']);
const find = (id: string) => [a, b].find((r) => r.id === id);
const lines = () => Object.fromEntries(mergeList(getState().list).map((l) => [l.key, l.amount]));
beforeEach(() => update(() => parseState(null)));

describe('saved data', () => {
  it('survives anything found in storage', () => {
    for (const bad of [null, '', '{', '7', '[]', '{"week":5,"list":[{}],"saved":[1,"x"],"imported":[{"id":1}]}']) {
      const s = parseState(bad);
      expect(s.week).toHaveLength(7);
      expect(s.list).toEqual([]);
      expect(s.imported).toEqual([]);
    }
    expect(parseState('{"saved":[1,"x"]}').saved).toEqual(['x']);
  });
});

describe('list', () => {
  it('adds a recipe without staples and takes it off again', () => {
    toggleOnList(a);
    expect(lines()).toEqual({ onion: '1', lamb: '500 g' });
    toggleOnList(a);
    expect(lines()).toEqual({});
  });
  it('shops a week once, however often it is pressed', () => {
    toggleOnList(a);
    addToDay(0, '1'); addToDay(2, '1'); addToDay(2, '2');
    shopWeek(find); shopWeek(find);
    expect(lines()).toEqual({ onion: '4', lamb: '1 kg', rice: '200 g' });
  });
  it('unticks a line when more of it is needed', () => {
    toggleOnList(a);
    toggleTick('onion'); toggleTick('lamb');
    toggleOnList(b);
    expect(getState().ticked).toEqual(['lamb']);
    addItem('lamb');
    expect(getState().ticked).toEqual([]);
  });
});
