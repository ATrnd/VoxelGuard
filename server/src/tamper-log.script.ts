/**
 * Rewrite the record the way somebody covering their tracks would, so the
 * anchor can be seen catching it.
 *
 * **This is a tool for one demonstration and it must never be anything else.**
 * It is not a route, nothing imports it, and `tsconfig.build.json` keeps every
 * `*.script.ts` out of `dist` — so there is no build in which this can be
 * reached. `scripts.test.ts` holds that true.
 *
 * **What it does.** Edits one entry's payload, then recomputes `prev` and
 * `hash` for that entry and **every entry after it**, so the file is internally
 * consistent again and `verifyChain` reports it `intact`. That is the one
 * tamper a hash chain cannot catch by itself — it is kept as a passing test in
 * `log-chain.test.ts` — and the whole reason the anchor exists. The anchored
 * hash no longer matches, so the standing says `contradicted` while the verdict
 * still says `intact`.
 *
 * Editing by hand cannot do this: rehashing six entries with a pocket
 * calculator is not a thing anybody does, and the existing by-hand table in
 * `web/src/dev/README.md` only covers the tampers the chain *does* catch.
 *
 * **It backs the record up first and refuses to overwrite that backup.** Run it
 * twice without restoring and the second run would back up the already-tampered
 * file, destroying the only good copy; the record is gitignored, so git cannot
 * give it back.
 *
 * When a backup is already there it reports **both files' entry counts and
 * times** and only suggests restoring when the backup is not shorter than the
 * record. A stale backup from a previous day once sat beside a record eleven
 * entries longer, and "restore the record first" would have thrown those away.
 *
 * Run it with:
 *
 * ```
 * npm run tamper:log --workspace @voxel-guard/server -- --at 1
 * ```
 *
 * It needs no settings and no network: it opens one file and does arithmetic.
 */

import { copyFile, readFile, stat, writeFile } from 'node:fs/promises';

import type { LogEntry, LogPayload } from '@voxel-guard/shared-types';

import { CHAIN_ANCHOR, hashEntry, verifyChain } from './log-chain.js';
import { LOG_PATH } from './log.js';

/** Where the pristine copy goes. Covered by `.log.jsonl*` in `.gitignore`. */
const BACKUP_PATH = `${LOG_PATH}.bak`;

/**
 * Which entry to edit, from `--at <n>`, defaulting to the first.
 *
 * The first is the useful default: every anchor pins a position of at least 1,
 * so editing entry 1 and rehashing forward always changes the anchored hash.
 * Editing an entry *after* the anchored position would leave the standing
 * `anchored` and demonstrate nothing, which is why that case is warned about
 * below rather than silently allowed to disappoint.
 */
function requestedPosition(argv: readonly string[]): number {
  const flag = argv.indexOf('--at');
  if (flag === -1) {
    return 1;
  }
  const given = Number(argv[flag + 1]);
  return Number.isInteger(given) && given >= 1 ? given : 0;
}

/** One line, or `null` when it is not an entry. */
function entryFrom(line: string): LogEntry | null {
  try {
    const parsed: unknown = JSON.parse(line);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const { seq, prev, source, payload, hash } = parsed as Partial<LogEntry>;
    if (typeof seq !== 'number' || typeof prev !== 'string' || typeof hash !== 'string') {
      return null;
    }
    if (source === undefined || payload === undefined) {
      return null;
    }
    return { seq, prev, source, payload, hash };
  } catch {
    return null;
  }
}

/**
 * The same payload, saying something it never said.
 *
 * Branches on kind so the change is a field that kind actually has, and so this
 * can report in words what it altered. Nothing here writes a URL or anything
 * shaped like an account address — those are the two things the log itself
 * refuses, and a demonstration should not be the one thing in the project that
 * plants them.
 */
function tampered(payload: LogPayload): { readonly payload: LogPayload; readonly what: string } {
  switch (payload.kind) {
    case 'verification':
      return {
        payload: { ...payload, claimedToken: 'tampered' },
        what: 'the claimed token of a verification',
      };
    case 'payment':
      return { payload: { ...payload, order: 'tampered' }, what: "a payment's order" };
    case 'delivery':
      return { payload: { ...payload, order: 'tampered' }, what: "a delivery's order" };
    case 'age-verification':
      // Branches again on the outcome, because the two members carry different
      // fields and there is no one string on both. A passed check's anchor
      // transaction is the interesting thing to alter anyway: it is the part a
      // reader would go to the chain to check.
      return payload.outcome === 'passed'
        ? {
            payload: { ...payload, anchorTransaction: 'tampered' },
            what: 'the anchor transaction of an age check',
          }
        : { payload: { ...payload, reason: 'tampered' }, what: "an age check's reason" };
  }
}

/** When a file was last written, to the minute. Local time, for a person. */
async function modifiedAt(path: string): Promise<string> {
  try {
    const when = (await stat(path)).mtime;
    return when.toISOString().slice(0, 16).replace('T', ' ');
  } catch {
    return 'unknown';
  }
}

/**
 * How many entries a backup holds, and when it was written.
 *
 * Counted rather than assumed: the only question worth asking about a backup
 * is whether restoring it would lose anything, and that is a number.
 */
async function describeBackup(): Promise<{
  readonly entries: number | 'unreadable';
  readonly modified: string;
}> {
  const modified = await modifiedAt(BACKUP_PATH);
  try {
    const text = await readFile(BACKUP_PATH, 'utf8');
    const lines = text.split('\n').filter((line) => line.trim() !== '');
    return lines.every((line) => entryFrom(line) !== null)
      ? { entries: lines.length, modified }
      : { entries: 'unreadable', modified };
  } catch {
    return { entries: 'unreadable', modified };
  }
}

const at = requestedPosition(process.argv);
if (at === 0) {
  console.error('--at takes a whole entry position, 1 or greater');
  process.exitCode = 1;
} else {
  let text: string;
  try {
    text = await readFile(LOG_PATH, 'utf8');
  } catch {
    console.error('there is no record to tamper with — play a round first');
    process.exitCode = 1;
    text = '';
  }

  if (text !== '') {
    const lines = text.split('\n').filter((line) => line.trim() !== '');
    const entries: LogEntry[] = [];
    let unreadable = false;
    for (const line of lines) {
      const entry = entryFrom(line);
      if (entry === null) {
        unreadable = true;
        break;
      }
      entries.push(entry);
    }

    if (unreadable) {
      console.error('the record holds a line that is not an entry; restore it before tampering');
      process.exitCode = 1;
    } else if (at > entries.length) {
      console.error(
        `the record holds ${String(entries.length)} entries, so there is nothing at ${String(at)}`,
      );
      process.exitCode = 1;
    } else {
      // Refused rather than overwritten: the second run of this would back up
      // the already-tampered file and the good copy would be gone for good.
      let backedUp = false;
      try {
        await copyFile(LOG_PATH, BACKUP_PATH, 1 /* COPYFILE_EXCL */);
        backedUp = true;
      } catch {
        // **Never advise a restore that would lose entries.** This nearly went
        // wrong on the first real round: a backup left from the day before held
        // 7 entries, the record held 18, and the advice this printed — "restore
        // the record first" — would have thrown 11 away. It was spotted rather
        // than paid for, so the two are compared and only the safe suggestion
        // is made.
        const older = await describeBackup();
        console.error('\na backup already exists, so the record was not touched.\n');
        console.error(`  backup   ${older.entries} entries, modified ${older.modified}`);
        console.error(
          `  record   ${String(entries.length)} entries, modified ${await modifiedAt(LOG_PATH)}\n`,
        );

        if (older.entries !== 'unreadable' && older.entries >= entries.length) {
          console.error('the backup is not shorter than the record, so restoring is safe:');
          console.error('  cp server/.log.jsonl.bak server/.log.jsonl && rm server/.log.jsonl.bak');
        } else {
          console.error(
            'the backup is SHORTER than the record — restoring it would lose entries.\n' +
              'Move it out of the way instead:',
          );
          console.error('  mv server/.log.jsonl.bak server/.log.jsonl.old.bak');
        }
        console.error('');
        process.exitCode = 1;
      }

      if (backedUp) {
        const index = at - 1;
        const target = entries[index];
        const edited = tampered(target?.payload ?? { kind: 'delivery', order: '', what: 'kept' });

        const rewritten: LogEntry[] = entries.map((entry) => ({ ...entry }));
        rewritten[index] = { ...(target as LogEntry), payload: edited.payload };

        // Relink and rehash from the edited entry to the end. This is the whole
        // trick: every link still points where it should, so nothing in the file
        // can say the entries are not the ones that were written.
        for (let i = index; i < rewritten.length; i += 1) {
          const current = rewritten[i] as LogEntry;
          const prev = i === 0 ? CHAIN_ANCHOR : (rewritten[i - 1] as LogEntry).hash;
          const relinked: LogEntry = { ...current, prev };
          rewritten[i] = {
            ...relinked,
            hash: hashEntry({
              seq: relinked.seq,
              prev: relinked.prev,
              source: relinked.source,
              payload: relinked.payload,
            }),
          };
        }

        // Checked before it is written, and before anything is claimed. A
        // rehash that got the relinking wrong would leave a file that reads
        // BROKEN, which demonstrates the opposite of the point — so this says
        // so rather than letting a wasted demo discover it.
        const verdict = verifyChain(rewritten);
        if (verdict.outcome !== 'intact') {
          console.error(
            `the rewrite did not come out intact (${verdict.problem} at ${String(verdict.at)}).`,
          );
          console.error('the record is untouched; the backup is at server/.log.jsonl.bak');
          process.exitCode = 1;
          process.exit();
        }

        await writeFile(
          LOG_PATH,
          `${rewritten.map((entry) => JSON.stringify(entry)).join('\n')}\n`,
          'utf8',
        );

        console.log(`\nchanged ${edited.what} at entry ${String(at)}`);
        console.log(
          `the rewrite verifies as ${verdict.outcome}, over ${String(verdict.entries)} entries`,
        );
        console.log(`rehashed entries ${String(at)} to ${String(rewritten.length)}`);
        console.log('\nthe file now verifies as intact on its own, and is not the record that');
        console.log('was written. Refresh the log readout: the verdict will say the chain holds');
        console.log('together and the standing will say CONTRADICTED.');
        console.log('\nrestore it with:');
        console.log('  cp server/.log.jsonl.bak server/.log.jsonl && rm server/.log.jsonl.bak\n');
      }
    }
  }
}
