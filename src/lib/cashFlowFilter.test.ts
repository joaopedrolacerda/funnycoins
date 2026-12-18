import { describe, expect, it } from 'vitest';
import type { SyncRecord } from './records';
import { filterEntries } from './cashFlowFilter';

function entry(id: string, title: string, kind: 'income' | 'expense', category: string): SyncRecord<'cashEntry'> {
  return {
    id,
    kind: 'cashEntry',
    updatedAt: 1,
    data: { title, kind, category, amountCents: 1000, date: 1 },
  };
}

describe('filterEntries', () => {
  const list = [
    entry('1', 'Salário', 'income', 'salary'),
    entry('2', 'Mercado', 'expense', 'food'),
    entry('3', 'Freelance App', 'income', 'freelance'),
  ];

  it('filtra por tipo', () => {
    expect(filterEntries(list, '', 'all')).toHaveLength(3);
    expect(filterEntries(list, '', 'income').map((e) => e.id)).toEqual(['1', '3']);
    expect(filterEntries(list, '', 'expense').map((e) => e.id)).toEqual(['2']);
  });

  it('filtra por título ou nome da categoria ignorando maiúsculas', () => {
    const catTitle = (id: string) => (id === 'food' ? 'Alimentação' : id);
    expect(filterEntries(list, 'app', 'all', catTitle).map((e) => e.id)).toEqual(['3']);
    expect(filterEntries(list, 'alimenta', 'all', catTitle).map((e) => e.id)).toEqual(['2']);
    expect(filterEntries(list, 'salário', 'expense', catTitle)).toHaveLength(0);
  });
});
