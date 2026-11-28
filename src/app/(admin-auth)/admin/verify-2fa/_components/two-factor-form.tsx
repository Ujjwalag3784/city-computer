"use client";

/**
 * The two-factor screen's interactive half — enrollment (QR + typeable key)
 * and the per-session code check, in one form, because to the person in
 * front of it they are the same action: type the six digits your phone is
 * showing.
 *
 * Same feedback contract as the sign-in form: a persistently mounted
 * `aria-live` region so a screen reader announces a rejected code, a pending
 * state on the button, and `verifyTwoFactorAction` returning a message for
 * every non-redirecting outcome.
 */
import Image from "next/image";
import { useActionState, useId, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signOutAction } from "@/app/[locale]/(auth)/auth/login/_actions";
import { verifyTwoFactorAction, type TwoFactorFormState } from "../_actions";

export interface TwoFactorFormProps {
  callbackUrl: string;
  /** How long "Remember this device" skips the code for. */
  trustedDeviceDays: number;
  /** Present only while enrolling — a data-URL PNG of the `otpauth://` QR code. */
  qrCodeDataUrl?: string;
  /** Present only while enrolling — the same secret in typeable form, for a phone that can't scan. */
  manualEntryKey?: string;
}

const INITIAL_STATE: TwoFactorFormState = {};

/** Matches the sign-in form — see its `FIELD_FOCUS_RING` comment. */
const FIELD_FOCUS_RING =
  "focus-visible:ring-2 focus-visible:ring-primary-container focus-visible:ring-offset-0";

export function TwoFactorForm({
  callbackUrl,
  trustedDeviceDays,
  qrCodeDataUrl,
  manualEntryKey,
}: TwoFactorFormProps) {
  const [state, formAction, isPending] = useActionState(verifyTwoFactorAction, INITIAL_STATE);
  const [useRecovery, setUseRecovery] = useState(false);
  const errorId = useId();
  const hintId = useId();
  const isEnrolling = Boolean(qrCodeDataUrl);
  const hasError = Boolean(state.error);

  if (state.recoveryCodes) {
    return <RecoveryCodesNotice codes={state.recoveryCodes} next={state.next ?? callbackUrl} />;
  }

  return (
    <div className="flex flex-col gap-6">
      {isEnrolling && qrCodeDataUrl ? (
        <div className="flex flex-col gap-5">
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-body-sm text-on-surface-variant marker:text-on-surface-variant">
            <li>
              Install an authenticator app on your phone — Google Authenticator, Microsoft
              Authenticator, Authy and 1Password all work.
            </li>
            <li>Open it, choose &ldquo;add account&rdquo;, and scan this square.</li>
            <li>Type the 6-digit code it shows you into the box below.</li>
          </ol>

          {/*
            White plate behind the QR: the page surface is near-black and a
            camera needs the code's own quiet zone to read it. `unoptimized`
            because the source is a data URL the optimiser cannot fetch;
            deliberately not `priority`, which would inline the entire
            base64 PNG a second time as a <link rel="preload"> in the head.
          */}
          <div className="self-center rounded-xl bg-white p-3">
            <Image
              src={qrCodeDataUrl}
              alt="QR code linking this account to your authenticator app."
              width={200}
              height={200}
              unoptimized
              className="size-[200px]"
            />
          </div>

          {manualEntryKey ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-body-sm text-on-surface-variant">
                Setting up on this same phone, or can&rsquo;t scan it? In the app choose
                &ldquo;enter a setup key&rdquo; and type this in (spaces don&rsquo;t matter):
              </p>
              <code className="rounded-md bg-surface-container-high px-3 py-2 font-mono text-body-md tracking-wider text-on-surface select-all">
                {manualEntryKey.match(/.{1,4}/g)?.join(" ") ?? manualEntryKey}
              </code>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-body-sm text-on-surface-variant">
          Open the authenticator app on your phone and type the 6-digit code it&rsquo;s showing for
          City Computer Systems.
        </p>
      )}

      <form action={formAction} className="flex flex-col gap-6">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />

        <div aria-live="polite" aria-atomic="true">
          {state.error ? (
            <Alert id={errorId} variant="destructive">
              <AlertDescription className="text-danger">{state.error}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        {useRecovery ? (
          <div className="flex flex-col gap-2">
            <input type="hidden" name="mode" value="recovery" />
            <Label htmlFor="two-factor-recovery">Backup code</Label>
            <Input
              id="two-factor-recovery"
              name="code"
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
              error={hasError}
              aria-invalid={hasError}
              aria-describedby={hasError ? `${errorId} ${hintId}` : hintId}
              className={`text-center font-mono tracking-widest ${FIELD_FOCUS_RING}`}
            />
            <p id={hintId} className="text-body-sm text-on-surface-variant">
              One of the codes you saved when you set up two-factor sign-in, like
              ABCD-EFGH-JKLM-NPQR. Each one works once.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Label htmlFor="two-factor-token">6-digit code</Label>
            <Input
              id="two-factor-token"
              name="token"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              error={hasError}
              aria-invalid={hasError}
              aria-describedby={hasError ? `${errorId} ${hintId}` : hintId}
              className={`text-center font-mono tracking-[0.4em] ${FIELD_FOCUS_RING}`}
            />
            <p id={hintId} className="text-body-sm text-on-surface-variant">
              Six digits, no spaces. The code changes every 30 seconds.
            </p>
          </div>
        )}

        <label className="flex items-start gap-3 text-body-sm text-on-surface">
          <input
            type="checkbox"
            name="trustDevice"
            defaultChecked
            className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
          />
          <span>
            Remember this device for {trustedDeviceDays} days
            <span className="block text-on-surface-variant">
              You&rsquo;ll only need your email and password here. Untick on a shared computer.
            </span>
          </span>
        </label>

        <Button type="submit" size="lg" className="w-full" disabled={isPending}>
          {isPending ? "Checking…" : isEnrolling ? "Finish setup and continue" : "Continue"}
        </Button>
      </form>

      {!isEnrolling ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-mt-2 self-center"
          onClick={() => setUseRecovery((value) => !value)}
        >
          {useRecovery
            ? "Use the code from my phone instead"
            : "Lost your phone? Use a backup code"}
        </Button>
      ) : null}

      <form action={signOutAction} className="border-t border-glass-stroke pt-4">
        <Button type="submit" variant="ghost" size="sm" className="w-full">
          Sign out instead
        </Button>
      </form>
    </div>
  );
}

/**
 * Shown exactly once, right after a 2FA step that issued a fresh set of
 * codes. Nothing can show them again: only their hashes are stored.
 */
function RecoveryCodesNotice({ codes, next }: { codes: string[]; next: string }) {
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Alert variant="warning" role="status">
        <AlertDescription className="text-warning">
          Save these backup codes somewhere safe, like a password manager or printed and kept with
          your shop papers. If you lose your phone, each code lets you sign in once. You won&rsquo;t
          see them again.
        </AlertDescription>
      </Alert>

      <ul className="grid grid-cols-2 gap-2 rounded-lg border border-glass-stroke bg-surface-container p-4 font-mono text-body-sm text-on-surface">
        {codes.map((code) => (
          <li key={code} className="text-center tracking-wider">
            {code}
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="button" variant="outline" className="flex-1" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy codes"}
        </Button>
        <Button type="button" variant="outline" className="flex-1" onClick={() => window.print()}>
          Print
        </Button>
      </div>

      <Button asChild size="lg" className="w-full">
        <a href={next}>I&rsquo;ve saved them — continue</a>
      </Button>
    </div>
  );
}
