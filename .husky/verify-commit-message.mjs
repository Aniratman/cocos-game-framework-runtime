import { readFileSync } from 'node:fs';

const [subject = '', ...lines] = readFileSync(0, 'utf8').split(/\r?\n/);
const conventional =
    /^(?:feat|fix|refactor|perf|test|docs|build|ci|chore|style|revert)(?:\([a-z0-9-]+\))?!?: (\S.*)$/u;
const vague = /^(?:update|changes|wip|fix bug|stuff|misc)$/iu;
const trailer =
    /^(?:(?:Signed-off|Co-authored|Reviewed|Acked|Tested|Reported|Suggested)-by|Refs|Fixes|Closes):\s/iu;
const summary = conventional.exec(subject)?.[1];
const body = lines
    .filter((line) => !trailer.test(line))
    .join('\n')
    .trim();

if (summary === undefined || vague.test(summary.trim())) {
    process.stderr.write('Commit title must use Conventional Commits and a specific summary.\n');
    process.exitCode = 1;
} else if (body !== '' && !/\p{Script=Han}/u.test(body)) {
    process.stderr.write('Commit body must include Chinese.\n');
    process.exitCode = 1;
}
