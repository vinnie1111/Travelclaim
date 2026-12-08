/** Required "I agree" tick box for new logins (join link and invite). */
export default function AgreeBox({ checked, onChange }: { checked?: boolean; onChange?: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-canvas/60 px-4 py-3 text-[14px] leading-snug">
      <input type="checkbox" name="agree" value="yes" required
        className="mt-0.5 size-5 shrink-0 cursor-pointer rounded accent-[#2d6cdf]"
        {...(onChange ? { checked: !!checked, onChange: e => onChange(e.target.checked) } : {})} />
      <span>
        I agree to the <a href="/terms" target="_blank" className="font-semibold text-accent underline-offset-2 hover:underline">Terms of Use</a> and{" "}
        <a href="/privacy" target="_blank" className="font-semibold text-accent underline-offset-2 hover:underline">Privacy Policy</a>, and that my signature
        is only used to sign my own claim forms.
      </span>
    </label>
  );
}
