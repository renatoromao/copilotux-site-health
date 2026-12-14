import { CHECK_IDS } from '../models/types';
import { cleanText, normalizeChecks, normalizeProps } from './normalizeProps';

const ALL = [...CHECK_IDS];

describe('normalizeProps', () => {
  describe('test prompts (tests/prompts.md)', () => {
    it.each([
      [1, { scope: 'mine' }, { scope: 'mine', checks: ALL, layout: 'table' }],
      [2, { scope: 'mine', checks: ['externalSharing'] }, { scope: 'mine', checks: ['externalSharing'], layout: 'table' }],
      [3, { scope: 'site', site: 'Marketing' }, { scope: 'site', site: 'Marketing', checks: ALL, layout: 'table' }],
      [4, { scope: 'mine', checks: ['ownership'] }, { scope: 'mine', checks: ['ownership'], layout: 'table' }],
      [5, { scope: 'mine', checks: ['storage'] }, { scope: 'mine', checks: ['storage'], layout: 'table' }],
      [
        6,
        { scope: 'site', site: 'Projects', checks: ['staleContent', 'largeFiles'] },
        { scope: 'site', site: 'Projects', checks: ['staleContent', 'largeFiles'], layout: 'table' }
      ],
      [7, { scope: 'mine', minStatus: 'atRisk' }, { scope: 'mine', checks: ALL, minStatus: 'atRisk', layout: 'table' }],
      [8, { scope: 'followed' }, { scope: 'followed', checks: ALL, layout: 'table' }],
      [9, { scope: 'mine', checks: ['sensitivityLabel'] }, { scope: 'mine', checks: ['sensitivityLabel'], layout: 'table' }],
      [
        10,
        { scope: 'mine', checks: ['inactivity'], layout: 'cards' },
        { scope: 'mine', checks: ['inactivity'], layout: 'cards' }
      ],
      [
        11,
        { scope: 'site', site: 'https://example.sharepoint.com/sites/hr' },
        { scope: 'site', site: 'https://example.sharepoint.com/sites/hr', checks: ALL, layout: 'table' }
      ],
      [
        12,
        { scope: 'site', site: 'Marketing', checks: ['externalSharing'] },
        { scope: 'site', site: 'Marketing', checks: ['externalSharing'], layout: 'table' }
      ]
    ])('prompt %i', (_n, input, expected) => {
      expect(normalizeProps(input)).toEqual(expected);
    });
  });

  it('defaults everything for empty or invalid input', () => {
    expect(normalizeProps(undefined)).toEqual({ scope: 'mine', checks: ALL, layout: 'table' });
    expect(normalizeProps('nonsense')).toEqual({ scope: 'mine', checks: ALL, layout: 'table' });
    expect(normalizeProps({ scope: 'tenant', layout: 'grid', minStatus: 'bad' })).toEqual({ scope: 'mine', checks: ALL, layout: 'table' });
  });

  it('falls back to mine when scope is site without a site', () => {
    expect(normalizeProps({ scope: 'site' }).scope).toBe('mine');
    expect(normalizeProps({ scope: 'site', site: '  "" ' }).scope).toBe('mine');
  });

  it('treats a site without scope as scope site', () => {
    expect(normalizeProps({ site: 'HR' })).toMatchObject({ scope: 'site', site: 'HR' });
  });

  it('drops the site when the scope is not site', () => {
    expect(normalizeProps({ scope: 'mine', site: 'HR' })).not.toHaveProperty('site');
  });

  it('strips quotes from the site', () => {
    expect(normalizeProps({ scope: 'site', site: '"Mark"eting\\' }).site).toBe('Mark eting');
  });

  it('accepts case-insensitive enums', () => {
    expect(normalizeProps({ scope: 'FOLLOWED', minStatus: 'ATRISK', layout: 'Cards' })).toMatchObject({
      scope: 'followed',
      minStatus: 'atRisk',
      layout: 'cards'
    });
  });

  it('omits minStatus healthy, which filters nothing', () => {
    expect(normalizeProps({ minStatus: 'healthy' })).not.toHaveProperty('minStatus');
  });
});

describe('normalizeChecks', () => {
  it('drops unknown checks and keeps registry order without duplicates', () => {
    expect(normalizeChecks(['largeFiles', 'bogus', 'ownership', 'largeFiles'])).toEqual(['ownership', 'largeFiles']);
  });
  it('maps aliases', () => {
    expect(normalizeChecks(['owners', 'guest sharing', 'labels', 'stale'])).toEqual([
      'ownership',
      'externalSharing',
      'sensitivityLabel',
      'staleContent'
    ]);
  });
  it('accepts a comma-separated string', () => {
    expect(normalizeChecks('storage, inactivity')).toEqual(['inactivity', 'storage']);
  });
  it('returns all checks when nothing valid is left', () => {
    expect(normalizeChecks(['nope'])).toEqual(ALL);
    expect(normalizeChecks([])).toEqual(ALL);
  });
});

describe('cleanText', () => {
  it('returns undefined for blank or non-string values', () => {
    expect(cleanText('   ')).toBeUndefined();
    expect(cleanText(42)).toBeUndefined();
  });
  it('limits the length', () => {
    expect(cleanText('a'.repeat(500))?.length).toBe(300);
  });
});
