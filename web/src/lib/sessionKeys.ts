/** Practice tabs must never overwrite the host's real game or phone/TV sessions. */
export function sessionKeys(practice: boolean) {
  const prefix=practice ? "trivia-practice" : "trivia";
  return {host:`${prefix}-host-session`,team:`${prefix}-team-session`,tv:`${prefix}-tv-room`,controllers:`${prefix}-test-controllers`};
}
