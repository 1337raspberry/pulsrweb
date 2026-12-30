import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { GUIDES } from '../src/ui/intro.js';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const desk = readFileSync(new URL('../desk.html', import.meta.url), 'utf8');

// Modules find their elements by id, so two elements sharing one would cross their wires.
test.each([['index.html', page], ['desk.html', desk]])('every id in %s is used once', (_name, html) => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  expect(ids.length).toBeGreaterThan(20);
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
});

// Both ways of sharing hand the page a picture it has no use for, and each says so.
test('every way of sharing says the picture is unused and nothing leaves the computer', () => {
  expect(Object.keys(GUIDES)).toEqual(['tab', 'screen']);
  for (const [route, guide] of Object.entries(GUIDES)) {
    expect(guide.private, route).toMatch(/picture is never used, and nothing you share leaves your computer$/);
    for (const key of ['other', 'lead', 'row', 'audio']) expect(guide[key], `${route} ${key}`).toEqual(expect.any(String));
    expect(guide.steps.length, route).toBe(3);
  }
  // The music is to be on before the share is made.
  expect(GUIDES.tab.lead).toMatch(/^put some music on in another tab/);
  expect(GUIDES.screen.lead).toMatch(/^put some music on in any app or player/);
  // The step where the share is made has the place the words go.
  const last = page.slice(page.indexOf('id="step-guide"'));
  expect(last).toMatch(/id="sharenow"[^]*id="private"/);
});

// The projector shows forwarded frames and nothing else, so it loads none of the visualiser.
test('the projector page loads nothing of the visualiser', () => {
  const projector = readFileSync(new URL('../projector.html', import.meta.url), 'utf8');
  expect([...projector.matchAll(/<script[^>]*src="([^"]+)"/g)].map((match) => match[1])).toEqual(['/src/projector/index.js']);
  const folder = new URL('../src/projector/', import.meta.url);
  const files = readdirSync(folder).filter((file) => file.endsWith('.js'));
  expect(files).toContain('index.js');
  for (const name of files) {
    const source = readFileSync(new URL(name, folder), 'utf8');
    const imports = [...source.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)'([^']+)'/g)].map((match) => match[1]);
    for (const path of imports) expect(path, `${name} imports ${path}`).toMatch(/^\.\/[^/]+$/);
  }
});

// The invite is the server's lasting one. It opens beside the page, which would otherwise stop.
test('the cover links to the discord, in a tab of its own', () => {
  const link = page.match(/<a id="discord"[^>]*>/)?.[0];
  expect(link).toContain('href="https://discord.gg/s86nZtrm8p"');
  expect(link).toContain('target="_blank" rel="noopener"');
});

// The desk takes the window over, so wherever it is offered it says who it is for.
test('the control desk says it is for experts wherever it is offered', () => {
  for (const id of ['godesk', 'nodesk']) expect(page.match(new RegExp(`id="${id}"[^]*?<span>([^<]+)</span>`))?.[1], id).toMatch(/^experts only, really\. .*you want the one above/);
  expect(page.match(/id="godesk"[^]*?<\/button>/)[0]).toMatch(/shift\+O brings you back/);
  expect(page.match(/id="todesk"[^]*?<\/button>/)[0]).toMatch(/experts only, really/);
});
