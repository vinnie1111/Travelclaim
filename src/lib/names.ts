/** File name for a claim PDF, with the full work date: Travel_Claim_04-12-2026.pdf */
export const claimFileName = (iso: string) => `Travel_Claim_${iso.split("-").reverse().join("-")}.pdf`;
