// The built-in Helvetica only encodes WinAnsi; anything else (CJK, macrons, the
// Unicode minus) makes pdf-lib throw, so map lookalikes and strip accents.
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

export function pdfSafe(s: string) {
  return Array.from(s.replace(/\u2212/g, "-"))
    .map((ch) => {
      const c = ch.codePointAt(0)!;
      if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.has(ch)) return ch;
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return base && base.codePointAt(0)! <= 0x7e ? base : "?";
    })
    .join("");
}
