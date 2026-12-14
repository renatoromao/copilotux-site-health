// Sets the release version to {major}.{yy}.{month}.{build}, e.g. 1.26.12.1.
// Year before month, so versions always go up, also from December to January.
// The build number restarts at 1 in a new month and goes up by one otherwise.
//
// Usage: npm run version:bump            -> next build of the current month
//        npm run version:bump -- --major 2 -> change the major number
//
// Updates:
//   config/package-solution.json  solution and feature versions, 4 parts (SharePoint)
//   package.json, copilot/manifest.json  {major}.{yy}.{month}, because npm and Teams only accept x.y.z
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const write = (file, json) => writeFileSync(join(root, file), JSON.stringify(json, null, 2) + '\n');

const now = new Date();
const month = now.getMonth() + 1;
const yy = now.getFullYear() % 100;

const solutionFile = 'config/package-solution.json';
const solution = read(solutionFile);
const [curMajor, curYy, curMonth, curBuild] = String(solution.solution.version).split('.').map(Number);

const majorArg = process.argv.indexOf('--major');
const major = majorArg !== -1 ? Number(process.argv[majorArg + 1]) : curMajor || 1;
const sameMonth = major === curMajor && curMonth === month && curYy === yy;
const build = sameMonth ? (curBuild || 0) + 1 : 1;

const version = `${major}.${yy}.${month}.${build}`;
const semver = `${major}.${yy}.${month}`;

solution.solution.version = version;
for (const feature of solution.solution.features ?? []) {
  feature.version = version;
}
write(solutionFile, solution);

const pkg = read('package.json');
pkg.version = semver;
write('package.json', pkg);

const teams = read('copilot/manifest.json');
teams.version = semver;
write('copilot/manifest.json', teams);

console.log(`Version ${version} (package.json and Teams manifest: ${semver})`);
