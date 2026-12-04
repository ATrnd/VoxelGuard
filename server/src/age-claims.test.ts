import {
  AttributeKeyString,
  IdentityProviderDID,
  StatementTypes,
  canProveAtomicStatement,
} from '@concordium/web-sdk';
import type { AgeSessionRef } from '@voxel-guard/shared-types';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  AGE_RESOURCE_ID,
  ageClaims,
  ageContext,
  ageContextString,
  createAgeNonces,
  disclosureIn,
  type AgeClaims,
} from './age-claims.js';

/** A session, as the server would have minted one. */
const SESSION = 'age-20261203-abcdefghij' as AgeSessionRef;

/** What one subject's claims are about. Read off the shape, not restated. */
type AgeSubject = AgeClaims[number];

/**
 * One statement in a request.
 *
 * Narrower than the SDK's `AtomicStatementV2`, whose attribute tag is a bare
 * `string`: a request's statements are typed to the attributes an identity
 * actually has, and borrowing the wider type here would let a test build a
 * statement the real builder could never produce.
 */
type AgeStatement = AgeSubject['statements'][number];

/**
 * The one subject a well-formed age check names.
 *
 * Throws rather than answering `undefined`, because every caller is about to
 * assert something about what it answers and a test that quietly asserted
 * about nothing would pass for the wrong reason.
 */
function onlySubject(claims: AgeClaims): AgeSubject {
  const [subject, ...rest] = claims;
  expect(rest).toHaveLength(0);
  if (subject === undefined) {
    throw new Error('the claims named no subject');
  }
  return subject;
}

/** And the one statement that subject carries. */
function onlyStatement(claims: AgeClaims): AgeStatement {
  const [statement, ...rest] = onlySubject(claims).statements;
  expect(rest).toHaveLength(0);
  if (statement === undefined) {
    throw new Error('the subject named no statement');
  }
  return statement;
}

/** A holder with just a date of birth, which is all an age check looks at. */
function holderBornOn(dob: string): Record<string, string> {
  return { [AttributeKeyString.dob]: dob };
}

describe('ageClaims', () => {
  it('asks for exactly one range over date of birth and nothing else', () => {
    const statement = onlyStatement(ageClaims('testnet', 18, [0]));

    expect(statement.type).toBe(StatementTypes.AttributeInRange);
    expect(statement.attributeTag).toBe(AttributeKeyString.dob);
  });

  it('asks nothing to be disclosed', () => {
    const claims = ageClaims('testnet', 18, [0, 1, 2, 3]);

    for (const subject of claims) {
      for (const statement of subject.statements) {
        expect(statement.type).not.toBe(StatementTypes.RevealAttribute);
      }
    }
  });

  it('accepts a proof from the account credential or the identity behind it', () => {
    // Both, so a wallet holding one and not the other is not refused for a
    // reason that gains us nothing.
    expect(onlySubject(ageClaims('testnet', 18, [0])).source).toEqual([
      'accountCredential',
      'identityCredential',
    ]);
  });

  it('names the configured identity providers as the issuers it accepts', () => {
    const subject = onlySubject(ageClaims('testnet', 18, [0, 2, 3]));

    expect(subject.issuers.map((issuer) => issuer.toJSON())).toEqual([
      'did:ccd:testnet:idp:0',
      'did:ccd:testnet:idp:2',
      'did:ccd:testnet:idp:3',
    ]);
  });

  it('names the issuers on the network the server is configured for', () => {
    const [issuer] = onlySubject(ageClaims('testnet', 18, [0])).issuers;

    // The SDK spells the network differently from our setting, so this is the
    // one place that mistake would show up as a DID nobody issues.
    expect(issuer).toBeInstanceOf(IdentityProviderDID);
    expect(issuer?.toJSON()).toContain(':testnet:');
  });

  it('carries no account address and nothing about the holder', () => {
    const asText = JSON.stringify(ageClaims('testnet', 18, [0]), (_key, value: unknown) =>
      value instanceof IdentityProviderDID ? value.toJSON() : (value as never),
    );

    // The claims go into the hash that gets anchored to a public chain, so the
    // interesting assertion is about what is *not* in them.
    expect(asText).not.toContain('firstName');
    expect(asText).not.toContain('nationalIdNo');
    expect(asText).not.toContain(SESSION);
  });
});

describe('the age cutoff', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * The system clock is pinned rather than injected.
   *
   * There is no clock to inject: the SDK's `addMinimumAge` builds the bound
   * from `getPastDate`, which reads `new Date()` itself. Pinning the system
   * time is therefore the only way to assert the boundary at all, and asserting
   * it matters more than keeping the test pure — this is the one number in the
   * change that decides whether a real person is let through.
   */
  function on(date: string): void {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(date));
  }

  it('lets through a holder who turns the minimum age today', () => {
    on('2026-12-03T12:00:00');
    const statement = onlyStatement(ageClaims('testnet', 18, [0]));

    // Born exactly eighteen years ago today.
    expect(canProveAtomicStatement(statement, holderBornOn('20081203'))).toBe(true);
  });

  it('refuses a holder who turns the minimum age tomorrow', () => {
    on('2026-12-03T12:00:00');
    const statement = onlyStatement(ageClaims('testnet', 18, [0]));

    // One day short. This is the assertion the whole gate rests on, and the
    // reason it passes is subtle: the SDK's range is `[lower, upper[`, so the
    // `+1 day` inside `getPastDate(age, 1)` is what makes the holder above fall
    // inside the range and this one fall outside it.
    expect(canProveAtomicStatement(statement, holderBornOn('20081204'))).toBe(false);
  });

  /**
   * The bound a real wallet displayed, pinned as exclusive.
   *
   * On 2026-12-04 the extension showed the range's late end as **Dec 05 2008**
   * with the minimum age at 18. A date shown in a UI is ambiguous between "the
   * last date that qualifies" and "the first date that does not", and those
   * differ by one person on one day.
   *
   * The arithmetic is the same as the two cases above, so this proves nothing
   * new about the SDK. What it pins is **our reading of the wallet**: against
   * the displayed string rather than against the library's source.
   */
  it('treats the late end the wallet displayed as exclusive', () => {
    on('2026-12-04T12:00:00');
    const statement = onlyStatement(ageClaims('testnet', 18, [0]));

    // The last date of birth that still meets 18 on the day the wallet was
    // asked.
    expect(canProveAtomicStatement(statement, holderBornOn('20081204'))).toBe(true);
    // The date the extension printed. Exclusive, so this holder is refused.
    expect(canProveAtomicStatement(statement, holderBornOn('20081205'))).toBe(false);
  });

  it('lets through a holder well over the minimum age', () => {
    on('2026-12-03T12:00:00');
    const statement = onlyStatement(ageClaims('testnet', 18, [0]));

    expect(canProveAtomicStatement(statement, holderBornOn('19800101'))).toBe(true);
  });

  it('refuses a holder well under the minimum age', () => {
    on('2026-12-03T12:00:00');
    const statement = onlyStatement(ageClaims('testnet', 18, [0]));

    expect(canProveAtomicStatement(statement, holderBornOn('20150101'))).toBe(false);
  });

  it('moves the boundary with the day, not with the deployment', () => {
    on('2026-12-03T12:00:00');
    const today = onlyStatement(ageClaims('testnet', 18, [0]));
    on('2026-12-04T12:00:00');
    const tomorrow = onlyStatement(ageClaims('testnet', 18, [0]));

    // The holder refused above is let through a day later, because they have
    // had their birthday. A cutoff computed once at startup would not do this.
    expect(canProveAtomicStatement(today, holderBornOn('20081204'))).toBe(false);
    expect(canProveAtomicStatement(tomorrow, holderBornOn('20081204'))).toBe(true);
  });

  it('follows the configured minimum age rather than assuming eighteen', () => {
    on('2026-12-03T12:00:00');
    const twentyOne = onlyStatement(ageClaims('testnet', 21, [0]));

    expect(canProveAtomicStatement(twentyOne, holderBornOn('20081203'))).toBe(false);
    expect(canProveAtomicStatement(twentyOne, holderBornOn('20051203'))).toBe(true);
  });
});

describe('disclosureIn', () => {
  it('accepts what an age check actually builds', () => {
    expect(disclosureIn(ageClaims('testnet', 18, [0, 1, 2, 3]))).toBeNull();
  });

  /** Claims with one statement substituted, which `ageClaims` cannot produce. */
  function claimsStating(statement: AgeStatement): AgeClaims {
    return [{ ...onlySubject(ageClaims('testnet', 18, [0])), statements: [statement] }];
  }

  it('refuses a statement that would disclose an attribute', () => {
    const refusal = disclosureIn(
      claimsStating({
        type: StatementTypes.RevealAttribute,
        attributeTag: AttributeKeyString.nationalIdNo,
      }),
    );

    expect(refusal).toBe('a statement would disclose nationalIdNo');
  });

  it('refuses a disclosure even of the attribute it is allowed to ask about', () => {
    const refusal = disclosureIn(
      claimsStating({ type: StatementTypes.RevealAttribute, attributeTag: AttributeKeyString.dob }),
    );

    // The failing direction that matters most: `dob` is the one attribute an
    // age check may mention, and disclosing it is the one thing it exists not
    // to do. A check that allowed the tag it already allows would be exactly
    // backwards.
    expect(refusal).toBe('a statement would disclose dob');
  });

  it('refuses a statement about any other attribute, however harmless its type', () => {
    const refusal = disclosureIn(
      claimsStating({
        type: StatementTypes.AttributeInSet,
        attributeTag: AttributeKeyString.countryOfResidence,
        set: ['DK', 'SE'],
      }),
    );

    expect(refusal).toBe(
      'a statement asks about countryOfResidence, which an age check may not ask about',
    );
  });

  it('finds a disclosure hidden behind a well-formed statement', () => {
    const subject = onlySubject(ageClaims('testnet', 18, [0]));
    const smuggled: AgeClaims = [
      {
        ...subject,
        statements: [
          ...subject.statements,
          { type: StatementTypes.RevealAttribute, attributeTag: AttributeKeyString.firstName },
        ],
      },
    ];

    expect(disclosureIn(smuggled)).toBe('a statement would disclose firstName');
  });

  it('names the attribute and never a value', () => {
    const refusal = disclosureIn(
      claimsStating({
        type: StatementTypes.RevealAttribute,
        attributeTag: AttributeKeyString.dob,
      }),
    );

    // A refusal that quoted a value would be the leak it exists to prevent.
    expect(refusal).not.toMatch(/\d{8}/);
  });

  it('accepts claims that ask for nothing at all', () => {
    const subject = onlySubject(ageClaims('testnet', 18, [0]));

    // Vacuous, and that is the honest answer: there is no disclosure in an
    // empty statement list. Whether an empty ask may be *sent* is the caller's
    // question, not this one's.
    expect(disclosureIn([{ ...subject, statements: [] }])).toBeNull();
  });
});

describe('ageContext', () => {
  const nonce = new Uint8Array(32).fill(7);

  it('names the session as the connection the request belongs to', () => {
    const context = ageContext(SESSION, nonce, 18);
    const given = context.given.find((entry) => entry.label === 'ConnectionID');

    expect(given?.context).toBe(SESSION);
  });

  it('names the resource being unlocked', () => {
    const context = ageContext(SESSION, nonce, 18);
    const given = context.given.find((entry) => entry.label === 'ResourceID');

    expect(given?.context).toBe(AGE_RESOURCE_ID);
  });

  it('carries the nonce it was handed, and does not draw one itself', () => {
    const context = ageContext(SESSION, nonce, 18);
    const given = context.given.find((entry) => entry.label === 'Nonce');

    expect(given?.context).toBe(nonce);
  });

  it('asks the wallet to supply the block hash', () => {
    // Given by the holder rather than by us, which is what ties the proof to a
    // point on the chain.
    expect(ageContext(SESSION, nonce, 18).requested).toContain('BlockHash');
  });

  it('says what it is asking for, with the configured age', () => {
    const context = ageContext(SESSION, nonce, 21);
    const given = context.given.find((entry) => entry.label === 'ContextString');

    expect(given?.context).toBe(ageContextString(21));
    expect(given?.context).toContain('21');
  });

  it('carries no account address', () => {
    const asText = JSON.stringify(ageContext(SESSION, nonce, 18));

    // Base58 account addresses are fifty characters. Nothing here should look
    // like one, because nothing here is about a machine.
    expect(asText).not.toMatch(/[1-9A-HJ-NP-Za-km-z]{50}/);
  });
});

describe('createAgeNonces', () => {
  it('draws thirty-two bytes', () => {
    expect(createAgeNonces()()).toHaveLength(32);
  });

  it('draws a different nonce each time', () => {
    const nonces = createAgeNonces();
    const first = nonces();
    const second = nonces();

    // Freshness is the whole job: two requests for the same claims on the same
    // day must not hash identically, or two checks would be the same anchor.
    expect(Buffer.from(first).toString('hex')).not.toBe(Buffer.from(second).toString('hex'));
  });

  it('does not draw the same nonce from two separate sources', () => {
    const first = createAgeNonces()();
    const second = createAgeNonces()();

    expect(Buffer.from(first).toString('hex')).not.toBe(Buffer.from(second).toString('hex'));
  });

  it('draws something, not a run of zeroes', () => {
    // A randomness source that quietly failed would hand back a zero-filled
    // buffer, which the length assertion above would happily accept.
    expect(createAgeNonces()().some((byte) => byte !== 0)).toBe(true);
  });
});
