/**
 * The age lock's texts and figures, against the brief.
 *
 * Every string here is quoted from `docs/visual-spec/11-age-lock.md` rather
 * than from the module, so a reworded message fails rather than silently
 * becoming the new truth.
 */

import { describe, expect, it } from 'vitest';

import { BLINK_MS as CARD_BLINK_MS, BUTTON_TRANSITION_MS } from './agent-card-maths';
import {
  ACCOUNT_HEAD,
  ACCOUNT_TAIL,
  AGE_LOCK_CSS_VARIABLES,
  AREA_TRANSITION_MS,
  BLINK_MS,
  INSTALL_LINK_LABEL,
  INSTALL_URL,
  MESSAGES,
  REDUCED_MOTION_MS,
  STEP_LINES,
  TEXTS,
  shortenAccount,
} from './age-lock-maths';
import { TRANSACTION_GAP } from './delivery-panel-maths';
import {
  CARD_TRANSITION_MS,
  REDUCED_MOTION_MS as WINDOW_REDUCED_MOTION_MS,
} from './service-window-maths';

describe("the card's own words, from the brief", () => {
  it('names the service as the catalogue does', () => {
    expect(TEXTS.name).toBe('Age-restricted shop');
  });

  it('says what the locked card says', () => {
    expect(TEXTS.lockedBody).toBe("Prove you're over 18 to open it.");
    expect(TEXTS.lockBadge).toBe('18+');
  });

  it("carries decision 3's explanation exactly", () => {
    expect(TEXTS.explanation).toBe(
      "This shop is for adults. Your Concordium wallet can prove you're over 18 without sharing your birthdate or any other detail: only a yes, checked by a zero-knowledge proof and recorded on chain.",
    );
  });

  it('says what the connecting state says', () => {
    expect(TEXTS.connectingBody).toBe('Approve the connection in your wallet…');
  });

  it("carries decision 6's unlocked look, with the approved words", () => {
    expect(TEXTS.unlockedPill).toBe('UNLOCKED · 18+ VERIFIED');
    expect(TEXTS.unlockedBody).toBe('Age proven · request recorded on chain');
    expect(TEXTS.viewRecordLabel).toBe('View record ↗');
    expect(TEXTS.comingSoon).toBe('Coming soon');
  });

  it('never calls the transaction the audit anchor, or a proof', () => {
    const everything = [...Object.values<string>(TEXTS), ...Object.values<string>(MESSAGES)]
      .join(' ')
      .toLowerCase();
    expect(everything).not.toContain('audit');
    // "View proof" was the brief's first wording and is wrong: what is on chain
    // is the record of the request, and the proof itself went only to the server.
    expect(everything).not.toContain('view proof');
  });

  it('labels the four controls as the States table does', () => {
    expect(TEXTS.proveLabel).toBe("Prove I'm 18+");
    expect(TEXTS.connectLabel).toBe('Connect wallet');
    expect(TEXTS.tryAgainLabel).toBe('Try again');
    expect(TEXTS.notNowLabel).toBe('Not now');
  });
});

describe("decision 5's messages", () => {
  it('reads each of the seven exactly as the brief words it', () => {
    expect(MESSAGES.absent).toBe('Install Concordium Wallet for Web, then try again.');
    expect(MESSAGES.tooOld).toBe('Update Concordium Wallet for Web, then try again.');
    expect(MESSAGES.promptOpen).toBe('Close the open wallet window, then try again.');
    expect(MESSAGES.notConnected).toBe("The wallet didn't connect. Nothing was shared.");
    expect(MESSAGES.noProof).toBe(
      "Your wallet didn't share a proof, so the shop stays locked. Nothing was shared.",
    );
    expect(MESSAGES.failed).toBe(
      "The proof your wallet shared didn't pass the 18+ check, so the shop stays locked. It held no birthdate or other detail.",
    );
    expect(MESSAGES.unavailable).toBe("We couldn't complete the check. Nothing was decided.");
  });

  it('has seven of them, so a row cannot quietly go missing', () => {
    expect(Object.keys(MESSAGES)).toHaveLength(7);
  });

  it('shows none of them as a failure, which decision 5 forbids', () => {
    for (const [name, text] of Object.entries(MESSAGES)) {
      expect(text.toLowerCase(), `${name} must not say failed`).not.toContain('fail');
      expect(text.toLowerCase(), `${name} must not say error`).not.toContain('error');
    }
  });

  it('says nothing about anybody being underage, whatever happened', () => {
    for (const [name, text] of Object.entries(MESSAGES)) {
      for (const lie of ['too young', 'under 18', 'not old enough', 'birthdate is']) {
        expect(text.toLowerCase(), `${name} must not claim "${lie}"`).not.toContain(lie);
      }
    }
  });
});

describe('the install link', () => {
  it("is Concordium's own page", () => {
    expect(INSTALL_URL).toBe('https://www.concordium.com/wallet');
  });

  it('is https and names no store id, which is the thing that rots', () => {
    expect(INSTALL_URL.startsWith('https://')).toBe(true);
    expect(INSTALL_URL).not.toContain('chromewebstore');
    expect(INSTALL_LINK_LABEL).toContain('Concordium Wallet for Web');
  });
});

describe('the real waiting steps', () => {
  it('has a line for each of the five the flow reports, and no others', () => {
    expect(Object.keys(STEP_LINES).sort()).toEqual([
      'checking',
      'connecting',
      'preparing',
      'recording',
      'wallet',
    ]);
  });

  it("says the chain's wait takes several seconds, which decision 4 requires", () => {
    expect(STEP_LINES.recording).toContain('on chain');
    expect(STEP_LINES.recording).toContain('several seconds');
  });

  it('gives every step a real sentence rather than a blank', () => {
    for (const [step, line] of Object.entries(STEP_LINES)) {
      expect(line.trim(), `${step} must say something`).not.toBe('');
      expect(line.length).toBeGreaterThan(10);
    }
  });
});

describe('the shortened account', () => {
  it('shows the first four and the last four', () => {
    expect(ACCOUNT_HEAD).toBe(4);
    expect(ACCOUNT_TAIL).toBe(4);
    // The player account from `docs/handoff/concordium.md`.
    expect(shortenAccount('4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG')).toBe('4JPY…rCsG');
  });

  it('uses the one gap character the repo already uses', () => {
    expect(shortenAccount('abcdefghijkl')).toBe(`abcd${TRANSACTION_GAP}ijkl`);
    expect(TRANSACTION_GAP).toBe('…');
  });

  it('answers nothing for nothing, rather than an empty badge', () => {
    expect(shortenAccount(null)).toBeNull();
    expect(shortenAccount(undefined)).toBeNull();
    expect(shortenAccount('')).toBeNull();
  });

  it('leaves an account too short to shorten alone', () => {
    expect(shortenAccount('12345678')).toBe('12345678');
  });
});

describe("the figures are the window's and the card's, not new ones", () => {
  it('takes every duration from a module that already had it', () => {
    expect(AREA_TRANSITION_MS).toBe(CARD_TRANSITION_MS);
    expect(BLINK_MS).toBe(CARD_BLINK_MS);
    expect(REDUCED_MOTION_MS).toBe(WINDOW_REDUCED_MOTION_MS);
    expect(BUTTON_TRANSITION_MS).toBeGreaterThan(0);
  });

  it('hands the stylesheet exactly the four it needs', () => {
    expect(Object.keys(AGE_LOCK_CSS_VARIABLES).sort()).toEqual([
      '--vg-al-area-ms',
      '--vg-al-blink-ms',
      '--vg-al-button-ms',
      '--vg-al-reduced-motion-ms',
    ]);
  });

  it('writes each one as the value its own constant holds', () => {
    expect(AGE_LOCK_CSS_VARIABLES['--vg-al-area-ms']).toBe(`${AREA_TRANSITION_MS}ms`);
    expect(AGE_LOCK_CSS_VARIABLES['--vg-al-blink-ms']).toBe(`${BLINK_MS}ms`);
    expect(AGE_LOCK_CSS_VARIABLES['--vg-al-button-ms']).toBe(`${BUTTON_TRANSITION_MS}ms`);
    expect(AGE_LOCK_CSS_VARIABLES['--vg-al-reduced-motion-ms']).toBe(`${REDUCED_MOTION_MS}ms`);
  });
});
