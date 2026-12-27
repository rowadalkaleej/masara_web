/** The one line above the board: the way back, and where the session is. What the student is waiting for comes right after it. */
export const SESSION_LINE = `
  .line {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-block: -8px 8px;
  }
  .where {
    flex: 1;
    min-inline-size: 0;
  }
  .line h2,
  .line p {
    margin: 0;
  }
  .line h2 {
    font-size: 17px;
    line-height: 24px;
    color: var(--color-primary-ink);
  }
  /* It fits beside the way back, so the board does not move down for it. */
  .line p {
    overflow: hidden;
    font-size: 12px;
    line-height: 18px;
    color: var(--color-text-secondary);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .back {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: 44px;
    block-size: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-primary);
    cursor: pointer;
  }
  .back mat-icon:dir(rtl) {
    transform: scaleX(-1);
  }
`;
