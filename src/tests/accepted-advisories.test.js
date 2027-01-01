/**
 * Pins every advisory accepted in the OWASP Dependency-Check gate
 * (.dependency-check-suppressions.xml, AFixt/fleet-security#4) to its scope,
 * its expiry and its reason.
 *
 * A suppression is a decision about one package version and one advisory with
 * no fixed release. This fails if an entry loses its reason, runs past the
 * fleet's acceptance window, suppresses something not listed here, or goes
 * stale because the accepted version has left the lockfile or reached the
 * production tree.
 *
 * Nothing is accepted now. An entry goes into both files: the XML one and
 * `ACCEPTED` below.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(__dirname, '..', '..');
// Fixed in-repo paths, not input.
// eslint-disable-next-line security/detect-non-literal-fs-filename
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** The latest `until` a no-fix acceptance may carry (AFixt/fleet-security#4). */
const LATEST_UNTIL = '2026-12-02';

/**
 * Live `<suppress>` entries. XML comments are removed first, so the commented
 * example at the top of the file is not read as one.
 *
 * @param {string} xml Contents of .dependency-check-suppressions.xml.
 * @returns {Array<{until: string | null, notes: string, purl: string | null, names: string[]}>}
 *     One per entry.
 */
function parseSuppressions(xml) {
  const live = xml.replaceAll(/<!--[\s\S]*?-->/g, '');
  return [...live.matchAll(/<suppress\b([^>]*)>([\s\S]*?)<\/suppress>/g)].map(
    ([, attrs, body]) => ({
      until: /until="(\d{4}-\d{2}-\d{2})Z?"/.exec(attrs)?.[1] ?? null,
      notes: /<notes>([\s\S]*?)<\/notes>/.exec(body)?.[1] ?? '',
      purl: /<packageUrl[^>]*>([^<]+)<\/packageUrl>/.exec(body)?.[1] ?? null,
      names: [
        ...body.matchAll(/<(?:vulnerabilityName|cve)>([^<]+)<\/(?:vulnerabilityName|cve)>/g),
      ].map((m) => m[1]),
    }),
  );
}

/** Each accepted advisory and exactly what it applies to. */
const ACCEPTED = [];

const suppressions = parseSuppressions(read('.dependency-check-suppressions.xml'));
const lock = JSON.parse(read('package-lock.json'));

describe('Dependency-Check suppressions', () => {
  // With nothing accepted, a parser that read nothing would pass every test.
  it('reads an entry, and ignores a commented one', () => {
    const xml = `<!-- <suppress until="2026-01-01Z"></suppress> -->
      <suppress until="2026-02-03Z"><notes>why</notes>
      <packageUrl regex="true">purl</packageUrl><cve>CVE-1</cve></suppress>`;
    expect(parseSuppressions(xml)).toEqual([
      { until: '2026-02-03', notes: 'why', purl: 'purl', names: ['CVE-1'] },
    ]);
  });

  it('gives every entry a reason and an until date within the acceptance window', () => {
    const label = (entry) => `${entry.names.join(',')} until ${entry.until}`;
    // A reason is a paragraph, not a placeholder.
    expect(suppressions.filter((e) => e.notes.trim().length < 100).map(label)).toEqual([]);
    expect(
      suppressions.filter((e) => e.until === null || e.until > LATEST_UNTIL).map(label),
    ).toEqual([]);
  });

  it('suppresses nothing that is not listed as accepted here', () => {
    const accepted = new Set(ACCEPTED.map((a) => a.id));
    const suppressed = suppressions.flatMap((s) => s.names);
    expect(suppressed.filter((name) => !accepted.has(name))).toEqual([]);
  });
});

// A loop, because `describe.each` fails on an empty list.
for (const { id, purl, lockKey, version, until } of ACCEPTED) {
  describe(`accepted advisory ${id}`, () => {
    const entry = suppressions.find((s) => s.names.includes(id));

    it('is suppressed for exactly that package version, until that date', () => {
      expect(entry).toBeDefined();
      expect(entry.purl).toBe(purl);
      expect(entry.until).toBe(until);
      expect(entry.notes).toContain(id);
    });

    it('still applies: the accepted version is the one in the lockfile', () => {
      const locked = lock.packages[lockKey];
      expect({ lockKey, version: locked?.version }).toEqual({ lockKey, version });
    });

    it('stays out of the production tree, where nothing is accepted', () => {
      const copies = Object.entries(lock.packages).filter(
        ([key]) => key === lockKey || key.endsWith(`/${lockKey}`),
      );
      expect(copies.length).toBeGreaterThan(0);
      expect(copies.filter(([, pkg]) => pkg.dev !== true).map(([key]) => key)).toEqual([]);
    });
  });
}
